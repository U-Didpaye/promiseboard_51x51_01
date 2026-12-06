import { NextResponse } from "next/server";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { acceptInvitationSchema } from "@/lib/validations/schemas";
import { sha256Hex } from "@/lib/security/crypto";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { normalizePhone } from "@/lib/utils";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rate = checkRateLimit(`invite-accept:${ip}`, 10, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Too many invitation attempts. Please wait ${rate.retryAfterSeconds}s and try again.`,
      },
      { status: 429 }
    );
  }

  if (!isAdminClientConfigured()) {
    return NextResponse.json(
      { error: "Supabase service credentials are not configured." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const parsed = acceptInvitationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const tokenHash = sha256Hex(parsed.data.token);

  const { data: invite, error: inviteError } = await admin
    .from("technician_invitations")
    .select("*")
    .eq("token_hash", tokenHash)
    .single();

  if (inviteError || !invite) {
    return NextResponse.json(
      { error: "Invitation link is invalid." },
      { status: 404 }
    );
  }

  if (invite.accepted_at) {
    return NextResponse.json(
      { error: "This invitation has already been used." },
      { status: 410 }
    );
  }

  if (new Date(invite.expires_at).getTime() <= Date.now()) {
    return NextResponse.json(
      {
        error:
          "This invitation link has expired. Ask your shop owner for a new invite.",
      },
      { status: 410 }
    );
  }

  // Atomically claim the invitation before creating the Auth user to prevent concurrent races
  const claimTimestamp = new Date().toISOString();
  const { data: claimed, error: claimError } = await admin
    .from("technician_invitations")
    .update({ accepted_at: claimTimestamp })
    .eq("id", invite.id)
    .is("accepted_at", null)
    .select("id")
    .maybeSingle();

  if (claimError || !claimed) {
    return NextResponse.json(
      { error: "This invitation has already been used." },
      { status: 410 }
    );
  }

  const releaseClaim = async () => {
    await admin
      .from("technician_invitations")
      .update({ accepted_at: null, accepted_user_id: null })
      .eq("id", invite.id);
  };

  const rollbackAuthAndClaim = async (userId: string): Promise<boolean> => {
    const { error: deleteErr } = await admin.auth.admin.deleteUser(userId);
    if (deleteErr) {
      // Preserve the invitation claim so a retry cannot collide with the orphaned Auth user
      return false;
    }
    await releaseClaim();
    return true;
  };

  const { data: userData, error: userError } = await admin.auth.admin.createUser({
    email: invite.email.toLowerCase(),
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: {
      full_name: invite.name,
    },
  });

  if (userError || !userData.user) {
    await releaseClaim();
    return NextResponse.json(
      { error: userError?.message || "Failed to create technician account" },
      { status: 400 }
    );
  }

  const userId = userData.user.id;
  const phone = parsed.data.phone
    ? normalizePhone(parsed.data.phone)
    : invite.phone;

  const { error: profileError } = await admin.from("profiles").insert({
    id: userId,
    full_name: invite.name,
    email: invite.email.toLowerCase(),
    phone,
  });

  if (profileError) {
    const rolledBack = await rollbackAuthAndClaim(userId);
    return NextResponse.json(
      {
        error: rolledBack
          ? "Failed to initialize technician profile"
          : "Failed to initialize technician account cleanly. Ask your shop owner for a new invitation.",
      },
      { status: 500 }
    );
  }

  const { error: memberError } = await admin.from("shop_members").insert({
    shop_id: invite.shop_id,
    user_id: userId,
    role: "technician",
    specialization: invite.specialization,
    is_active: true,
  });

  if (memberError) {
    const rolledBack = await rollbackAuthAndClaim(userId);
    return NextResponse.json(
      {
        error: rolledBack
          ? "Failed to assign technician membership"
          : "Failed to finalize technician membership cleanly. Ask your shop owner for a new invitation.",
      },
      { status: 500 }
    );
  }

  await admin
    .from("technician_invitations")
    .update({ accepted_user_id: userId })
    .eq("id", invite.id);

  await admin.from("audit_logs").insert({
    shop_id: invite.shop_id,
    actor_id: userId,
    actor_role: "technician",
    action: "technician_invitation_accepted",
    entity_type: "technician_invitation",
    entity_id: invite.id,
    metadata: { email: invite.email, specialization: invite.specialization },
  });

  return NextResponse.json({
    ok: true,
    message: "Technician account created. You can now sign in.",
  });
}
