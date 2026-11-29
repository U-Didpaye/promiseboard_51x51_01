import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { customerAccessVerifySchema } from "@/lib/validations/schemas";
import {
  CUSTOMER_SESSION_COOKIE,
  resolveActiveTrackingToken,
} from "@/lib/tracking/customer-session";
import {
  evaluateCustomerPinVerification,
  GENERIC_CUSTOMER_AUTH_ERROR,
} from "@/lib/tracking/verify-pin";
import {
  generateSecureToken,
  sha256Hex,
  signCustomerSessionId,
} from "@/lib/security/crypto";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { CUSTOMER_SESSION_HOURS } from "@/lib/constants";
import { normalizePhone } from "@/lib/utils";

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const ip = request.headers.get("x-forwarded-for") || "local";

  const rate = checkRateLimit(`pin-verify:${ip}:${token}`, 10, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many verification attempts. Please try again later." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const parsed = customerAccessVerifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || GENERIC_CUSTOMER_AUTH_ERROR },
      { status: 400 }
    );
  }

  const tokenCheck = await resolveActiveTrackingToken(token);
  if (!tokenCheck.valid) {
    // Generic message so callers cannot distinguish non-existent/revoked/expired tokens
    return NextResponse.json(
      { error: GENERIC_CUSTOMER_AUTH_ERROR },
      { status: 401 }
    );
  }

  const admin = createAdminClient();
  const { data: tokenDetails } = await admin
    .from("tracking_tokens")
    .select(
      "id, shop_id, repair_job_id, access_pin_hash, pin_failed_attempts, pin_locked_until, repair_jobs(customers(phone))"
    )
    .eq("id", tokenCheck.tokenRow.id)
    .single();

  if (!tokenDetails) {
    return NextResponse.json(
      { error: GENERIC_CUSTOMER_AUTH_ERROR },
      { status: 401 }
    );
  }

  const registeredPhone = (
    tokenDetails.repair_jobs as unknown as {
      customers: { phone?: string } | null;
    } | null
  )?.customers?.phone;

  const outcome = evaluateCustomerPinVerification({
    registeredPhone,
    submittedPhone: parsed.data.phone,
    storedPinHash: tokenDetails.access_pin_hash,
    submittedPin: parsed.data.pin,
    failedAttempts: tokenDetails.pin_failed_attempts ?? 0,
    lockedUntil: tokenDetails.pin_locked_until,
  });

  if (!outcome.ok) {
    if (outcome.reason === "mismatch") {
      await admin
        .from("tracking_tokens")
        .update({
          pin_failed_attempts: outcome.nextFailedAttempts,
          pin_locked_until: outcome.nextLockedUntil,
        })
        .eq("id", tokenDetails.id);
    }

    return NextResponse.json(
      { error: outcome.message },
      { status: outcome.statusCode }
    );
  }

  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const sessionExpMs = now + CUSTOMER_SESSION_HOURS * 60 * 60 * 1000;
  const rawSessionToken = generateSecureToken(24);

  await admin
    .from("tracking_tokens")
    .update({
      pin_failed_attempts: 0,
      pin_locked_until: null,
      last_accessed_at: nowIso,
    })
    .eq("id", tokenDetails.id);

  const { data: session, error: sessError } = await admin
    .from("customer_verification_sessions")
    .insert({
      shop_id: tokenDetails.shop_id,
      repair_job_id: tokenDetails.repair_job_id,
      tracking_token_id: tokenDetails.id,
      phone: normalizePhone(parsed.data.phone),
      verified_at: nowIso,
      session_token_hash: sha256Hex(rawSessionToken),
      session_expires_at: new Date(sessionExpMs).toISOString(),
    })
    .select("id")
    .single();

  if (sessError || !session) {
    return NextResponse.json(
      { error: "Unable to establish verification session." },
      { status: 500 }
    );
  }

  const signedCookie = signCustomerSessionId(session.id, sessionExpMs);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(CUSTOMER_SESSION_COOKIE, signedCookie, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    expires: new Date(sessionExpMs),
    path: "/",
  });

  return response;
}
