import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { otpVerifySchema } from "@/lib/validations/schemas";
import {
  CUSTOMER_SESSION_COOKIE,
  resolveActiveTrackingToken,
} from "@/lib/tracking/customer-session";
import {
  generateSecureToken,
  safeCompareHex,
  sha256Hex,
  signCustomerSessionId,
} from "@/lib/security/crypto";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { CUSTOMER_SESSION_HOURS, OTP_MAX_ATTEMPTS } from "@/lib/constants";
import { normalizePhone } from "@/lib/utils";

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const ip = request.headers.get("x-forwarded-for") || "local";
  const rate = checkRateLimit(`otp-verify:${ip}:${token}`, 10, 10 * 60 * 1000);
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

  const parsed = otpVerifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid code format" },
      { status: 400 }
    );
  }

  const tokenCheck = await resolveActiveTrackingToken(token);
  if (!tokenCheck.valid) {
    return NextResponse.json(
      { error: "This tracking link is invalid or has expired." },
      { status: 404 }
    );
  }

  const admin = createAdminClient();
  const normalizedPhone = normalizePhone(parsed.data.phone);

  const { data: session } = await admin
    .from("customer_verification_sessions")
    .select("*")
    .eq("tracking_token_id", tokenCheck.tokenRow.id)
    .eq("phone", normalizedPhone)
    .is("verified_at", null)
    .is("revoked_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!session || !session.otp_hash || !session.otp_expires_at) {
    return NextResponse.json(
      { error: "Invalid or expired verification code." },
      { status: 400 }
    );
  }

  if (session.attempts >= OTP_MAX_ATTEMPTS) {
    return NextResponse.json(
      { error: "Maximum verification attempts exceeded. Request a new code." },
      { status: 429 }
    );
  }

  if (new Date(session.otp_expires_at).getTime() <= Date.now()) {
    return NextResponse.json(
      { error: "Verification code has expired. Request a new code." },
      { status: 400 }
    );
  }

  const submittedHash = sha256Hex(parsed.data.otp);
  if (!safeCompareHex(submittedHash, session.otp_hash)) {
    await admin
      .from("customer_verification_sessions")
      .update({ attempts: session.attempts + 1 })
      .eq("id", session.id);

    return NextResponse.json(
      { error: "Invalid or expired verification code." },
      { status: 400 }
    );
  }

  const sessionExpMs = Date.now() + CUSTOMER_SESSION_HOURS * 60 * 60 * 1000;
  const rawSessionToken = generateSecureToken(24);

  await admin
    .from("customer_verification_sessions")
    .update({
      verified_at: new Date().toISOString(),
      session_token_hash: sha256Hex(rawSessionToken),
      session_expires_at: new Date(sessionExpMs).toISOString(),
    })
    .eq("id", session.id);

  await admin
    .from("tracking_tokens")
    .update({ last_accessed_at: new Date().toISOString() })
    .eq("id", tokenCheck.tokenRow.id);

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
