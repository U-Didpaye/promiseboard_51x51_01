import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/auth/session";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { generateAccessPin, generateSecureToken, sha256Hex } from "@/lib/security/crypto";
import { isRetentionExpired } from "@/lib/domain/repair-rules";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getStaffContext();
  if (!ctx || ctx.role !== "owner") {
    return NextResponse.json(
      { error: "Only the shop Owner can regenerate tracking credentials." },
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
          "Cannot generate tracking credentials for a repair past its 15-day retention window.",
      },
      { status: 400 }
    );
  }

  const rawToken = generateSecureToken(24);
  const accessPin = generateAccessPin();

  const { error: rpcError } = await admin.rpc("rotate_tracking_credentials", {
    p_shop_id: ctx.shop.id,
    p_repair_job_id: job.id,
    p_token_hash: sha256Hex(rawToken),
    p_pin_hash: sha256Hex(accessPin),
    p_expires_at: job.retention_expires_at ?? null,
    p_actor_id: ctx.userId,
  });

  if (rpcError) {
    return NextResponse.json(
      { error: rpcError.message || "Failed to rotate tracking credentials." },
      { status: 500 }
    );
  }

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    request.headers.get("origin") ||
    "http://localhost:3000";

  return NextResponse.json(
    {
      ok: true,
      trackingUrl: `${appUrl}/track/${rawToken}`,
      accessPin,
    },
    { status: 201 }
  );
}
