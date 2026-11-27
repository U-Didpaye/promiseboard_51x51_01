export interface DeliveryResult {
  ok: boolean;
  status: "sent" | "failed" | "unconfigured";
  providerRef?: string;
  error?: string;
}

export function isSmsProviderConfigured(): boolean {
  return (
    process.env.SMS_PROVIDER === "twilio" &&
    Boolean(
      process.env.TWILIO_ACCOUNT_SID &&
        process.env.TWILIO_AUTH_TOKEN &&
        process.env.TWILIO_FROM_NUMBER
    )
  );
}

export function isEmailProviderConfigured(): boolean {
  return (
    process.env.EMAIL_PROVIDER === "resend" &&
    Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM_ADDRESS)
  );
}

export async function sendSmsMessage(
  toPhone: string,
  body: string
): Promise<DeliveryResult> {
  if (!isSmsProviderConfigured()) {
    return {
      ok: false,
      status: "unconfigured",
      error:
        "SMS provider is not configured. Set SMS_PROVIDER=twilio and Twilio credentials in .env.local.",
    };
  }

  try {
    const sid = process.env.TWILIO_ACCOUNT_SID!;
    const token = process.env.TWILIO_AUTH_TOKEN!;
    const from = process.env.TWILIO_FROM_NUMBER!;

    const params = new URLSearchParams({
      To: toPhone,
      From: from,
      Body: body,
    });

    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
      }
    );

    const data = (await response.json()) as { sid?: string; message?: string };
    if (!response.ok) {
      return {
        ok: false,
        status: "failed",
        error: data.message || `Twilio error (${response.status})`,
      };
    }

    return {
      ok: true,
      status: "sent",
      providerRef: data.sid,
    };
  } catch (err) {
    return {
      ok: false,
      status: "failed",
      error: err instanceof Error ? err.message : "SMS delivery failed",
    };
  }
}

export async function sendEmailMessage(
  toEmail: string,
  subject: string,
  html: string
): Promise<DeliveryResult> {
  if (!isEmailProviderConfigured()) {
    return {
      ok: false,
      status: "unconfigured",
      error:
        "Email provider is not configured. Set EMAIL_PROVIDER=resend and RESEND_API_KEY in .env.local.",
    };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY!}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM_ADDRESS!,
        to: [toEmail],
        subject,
        html,
      }),
    });

    const data = (await response.json()) as { id?: string; message?: string };
    if (!response.ok) {
      return {
        ok: false,
        status: "failed",
        error: data.message || `Resend error (${response.status})`,
      };
    }

    return {
      ok: true,
      status: "sent",
      providerRef: data.id,
    };
  } catch (err) {
    return {
      ok: false,
      status: "failed",
      error: err instanceof Error ? err.message : "Email delivery failed",
    };
  }
}

export function buildWhatsAppShareUrl(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, "");
  const formatted = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${formatted}?text=${encodeURIComponent(message)}`;
}
