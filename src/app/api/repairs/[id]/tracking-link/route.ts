import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/auth/session";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { generateSecureToken, sha256Hex } from "@/lib/security/crypto";
import { isRetentionExpired } from "@/lib/domain/repair-rules";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getStaffContext();
  if (!ctx || ctx.role !== "owner") {
    return NextResponse.json(
      { error: "Only the shop Owner can regenerate tracking links." },
      { status: 403 }
    );
  }

  if (!isAdminClientConfigured()) {
    return NextResponse.json(
      { error: "Supabase service credentials are not configured." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  const admin = createAdminClient();

  const { data: job } = await admin
    .from("repair_jobs")
    .select("id, shop_id, job_code, is_anonymized, retention_expires_at")
    .eq("id", id)
    .eq("shop_id", ctx.shop.id)
    .single();

  if (!job) {
    return NextResponse.json({ error: "Repair job not found" }, { status: 404 });
  }

  if (job.is_anonymized || isRetentionExpired(job.retention_expires_at)) {
    return NextResponse.json(
      {
        error:
          "Cannot generate a tracking link for a repair past its 15-day retention window.",
      },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();

  // Revoke all previous tracking tokens and any active verification sessions immediately
  await admin
    .from("tracking_tokens")
    .update({ is_revoked: true, revoked_at: nowIso })
    .eq("repair_job_id", job.id)
    .eq("is_revoked", false);

  await admin
    .from("customer_verification_sessions")
    .update({ revoked_at: nowIso })
    .eq("repair_job_id", job.id)
    .is("revoked_at", null);

  const rawToken = generateSecureToken(24);
  const { error: insertError } = await admin.from("tracking_tokens").insert({
    shop_id: ctx.shop.id,
    repair_job_id: job.id,
    token_hash: sha256Hex(rawToken),
    expires_at: job.retention_expires_at ?? null,
  });

  if (insertError) {
    return NextResponse.json(
      { error: "Failed to generate new tracking token." },
      { status: 500 }
    );
  }

  await admin.from("audit_logs").insert({
    shop_id: ctx.shop.id,
    repair_job_id: job.id,
    actor_id: ctx.userId,
    actor_role: "owner",
    action: "tracking_link_regenerated",
    entity_type: "repair_job",
    entity_id: job.id,
    metadata: { job_code: job.job_code },
  });

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    request.headers.get("origin") ||
    "http://localhost:3000";

  return NextResponse.json(
    {
      ok: true,
      trackingUrl: `${appUrl}/track/${rawToken}`,
    },
    { status: 201 }
  );
}
