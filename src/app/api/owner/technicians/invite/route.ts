import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/auth/session";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { inviteTechnicianSchema } from "@/lib/validations/schemas";
import { generateSecureToken, sha256Hex } from "@/lib/security/crypto";
import { dispatchNotification } from "@/lib/notifications/service";
import { normalizePhone } from "@/lib/utils";

export async function POST(request: Request) {
  const ctx = await getStaffContext();
  if (!ctx || ctx.role !== "owner") {
    return NextResponse.json({ error: "Owner authorization required" }, { status: 403 });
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

  const parsed = inviteTechnicianSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const rawToken = generateSecureToken(24);
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

  const { data: invite, error } = await admin
    .from("technician_invitations")
    .insert({
      shop_id: ctx.shop.id,
      invited_by: ctx.userId,
      name: parsed.data.name,
      email: parsed.data.email.toLowerCase(),
      phone: parsed.data.phone ? normalizePhone(parsed.data.phone) : null,
      specialization: parsed.data.specialization,
      token_hash: tokenHash,
      expires_at: expiresAt,
    })
    .select("*")
    .single();

  if (error || !invite) {
    return NextResponse.json(
      { error: "Failed to create technician invitation" },
      { status: 500 }
    );
  }

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    request.headers.get("origin") ||
    "http://localhost:3000";
  const inviteUrl = `${appUrl}/invite/${rawToken}`;

  const emailResult = await dispatchNotification({
    shopId: ctx.shop.id,
    recipientContact: parsed.data.email.toLowerCase(),
    channel: "email",
    eventType: "technician_invited",
    title: `You're invited to join ${ctx.shop.name} on PromiseBoard`,
    body: `Hello ${parsed.data.name},\n\nYou have been invited as a Technician (${parsed.data.specialization}) at ${ctx.shop.name}.\nActivate your account here: ${inviteUrl}\n\nThis link expires in 48 hours.`,
  });

  await admin.from("audit_logs").insert({
    shop_id: ctx.shop.id,
    actor_id: ctx.userId,
    actor_role: "owner",
    action: "technician_invited",
    entity_type: "technician_invitation",
    entity_id: invite.id,
    metadata: {
      email: parsed.data.email.toLowerCase(),
      specialization: parsed.data.specialization,
    },
  });

  const { token_hash: omittedTokenHash, ...safeInvite } = invite as Record<
    string,
    unknown
  >;
  void omittedTokenHash;

  return NextResponse.json(
    {
      ok: true,
      invitation: safeInvite,
      inviteUrl,
      emailStatus: emailResult.status,
    },
    { status: 201 }
  );
}
