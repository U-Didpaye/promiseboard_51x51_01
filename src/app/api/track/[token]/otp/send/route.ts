import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { otpSendSchema } from "@/lib/validations/schemas";
import { resolveActiveTrackingToken } from "@/lib/tracking/customer-session";
import { generateOtpCode, sha256Hex } from "@/lib/security/crypto";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  OTP_EXPIRY_MINUTES,
  OTP_RESEND_COOLDOWN_SECONDS,
} from "@/lib/constants";
import { dispatchNotification } from "@/lib/notifications/service";
import { normalizePhone } from "@/lib/utils";

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const ip = request.headers.get("x-forwarded-for") || "local";
  const rate = checkRateLimit(`otp-send:${ip}:${token}`, 5, 10 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Too many verification requests. Please wait ${rate.retryAfterSeconds}s before trying again.`,
      },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const parsed = otpSendSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Enter a valid mobile number" },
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
  const { data: job } = await admin
    .from("repair_jobs")
    .select("id, shop_id, job_code, customers(phone)")
    .eq("id", tokenCheck.job.id)
    .single();

  const registeredPhone = (job?.customers as unknown as { phone?: string } | null)?.phone;
  const submittedPhone = normalizePhone(parsed.data.phone);

  // Generic failure message to prevent phone enumeration
  if (!registeredPhone || normalizePhone(registeredPhone) !== submittedPhone) {
    return NextResponse.json(
      {
        error:
          "We could not verify that mobile number for this repair. Check the registered number and try again.",
      },
      { status: 400 }
    );
  }

  // Enforce resend cooldown
  const { data: latestSession } = await admin
    .from("customer_verification_sessions")
    .select("resend_after")
    .eq("tracking_token_id", tokenCheck.tokenRow.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (
    latestSession?.resend_after &&
    new Date(latestSession.resend_after).getTime() > Date.now()
  ) {
    const waitSec = Math.ceil(
      (new Date(latestSession.resend_after).getTime() - Date.now()) / 1000
    );
    return NextResponse.json(
      { error: `Please wait ${waitSec}s before requesting a new code.` },
      { status: 429 }
    );
  }

  const otp = generateOtpCode();
  const otpHash = sha256Hex(otp);
  const now = Date.now();

  await admin.from("customer_verification_sessions").insert({
    shop_id: tokenCheck.tokenRow.shop_id,
    repair_job_id: tokenCheck.job.id,
    tracking_token_id: tokenCheck.tokenRow.id,
    phone: submittedPhone,
    otp_hash: otpHash,
    otp_expires_at: new Date(now + OTP_EXPIRY_MINUTES * 60 * 1000).toISOString(),
    resend_after: new Date(now + OTP_RESEND_COOLDOWN_SECONDS * 1000).toISOString(),
  });

  const smsResult = await dispatchNotification({
    shopId: tokenCheck.tokenRow.shop_id,
    repairJobId: tokenCheck.job.id,
    recipientContact: submittedPhone,
    channel: "sms",
    eventType: "customer_otp",
    title: "PromiseBoard Verification Code",
    body: `Your PromiseBoard verification code for ${job?.job_code} is ${otp}. Valid for ${OTP_EXPIRY_MINUTES} minutes.`,
  });

  if (smsResult.status === "unconfigured") {
    return NextResponse.json(
      {
        ok: false,
        providerUnconfigured: true,
        error:
          "SMS provider is not configured on this server. Configure Twilio credentials in .env.local to send real OTP SMS messages.",
      },
      { status: 503 }
    );
  }

  if (!smsResult.ok) {
    return NextResponse.json(
      { error: "Unable to deliver verification code right now. Please try again." },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    message: "Verification code sent to your registered mobile number.",
  });
}
