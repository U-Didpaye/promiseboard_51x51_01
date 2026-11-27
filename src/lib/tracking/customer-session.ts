import { cookies } from "next/headers";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { sha256Hex, verifySignedCustomerSession } from "@/lib/security/crypto";
import { isRetentionExpired } from "@/lib/domain/repair-rules";

export const CUSTOMER_SESSION_COOKIE = "pb_customer_session";

export interface VerifiedTrackingContext {
  trackingTokenId: string;
  sessionId: string;
  repairJobId: string;
  shopId: string;
}

export async function resolveActiveTrackingToken(rawToken: string) {
  if (!isAdminClientConfigured()) {
    return { valid: false as const, reason: "unconfigured" as const };
  }

  const admin = createAdminClient();
  const tokenHash = sha256Hex(rawToken);

  const { data: tokenRow } = await admin
    .from("tracking_tokens")
    .select(
      "id, shop_id, repair_job_id, is_revoked, expires_at, repair_jobs(id, status, closed_at, retention_expires_at, is_anonymized), shops(name, contact_phone, contact_email, address)"
    )
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (!tokenRow) {
    return { valid: false as const, reason: "not_found" as const };
  }

  if (tokenRow.is_revoked) {
    return { valid: false as const, reason: "revoked" as const };
  }

  if (tokenRow.expires_at && new Date(tokenRow.expires_at).getTime() <= Date.now()) {
    return { valid: false as const, reason: "expired" as const };
  }

  const job = tokenRow.repair_jobs as unknown as {
    id: string;
    status: string;
    closed_at: string | null;
    retention_expires_at: string | null;
    is_anonymized: boolean;
  } | null;

  if (!job || job.is_anonymized || isRetentionExpired(job.retention_expires_at)) {
    return { valid: false as const, reason: "expired" as const };
  }

  const shop = tokenRow.shops as unknown as {
    name: string;
    contact_phone: string;
    contact_email: string | null;
    address: string | null;
  } | null;

  return {
    valid: true as const,
    tokenRow,
    job,
    shop,
  };
}

export async function getVerifiedCustomerSession(
  rawToken: string
): Promise<VerifiedTrackingContext | null> {
  const tokenCheck = await resolveActiveTrackingToken(rawToken);
  if (!tokenCheck.valid) return null;

  const cookieStore = await cookies();
  const rawCookie = cookieStore.get(CUSTOMER_SESSION_COOKIE)?.value;
  const verified = verifySignedCustomerSession(rawCookie);
  if (!verified) return null;

  const admin = createAdminClient();
  const { data: session } = await admin
    .from("customer_verification_sessions")
    .select("id, shop_id, repair_job_id, tracking_token_id, verified_at, session_expires_at, revoked_at")
    .eq("id", verified.sessionId)
    .eq("tracking_token_id", tokenCheck.tokenRow.id)
    .maybeSingle();

  if (!session || !session.verified_at || session.revoked_at) {
    return null;
  }

  if (
    !session.session_expires_at ||
    new Date(session.session_expires_at).getTime() <= Date.now()
  ) {
    return null;
  }

  return {
    trackingTokenId: session.tracking_token_id,
    sessionId: session.id,
    repairJobId: session.repair_job_id,
    shopId: session.shop_id,
  };
}
