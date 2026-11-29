export interface DeliveryResult {
  ok: boolean;
  status: "sent" | "failed" | "unconfigured";
  providerRef?: string;
  error?: string;
}

export function isEmailProviderConfigured(): boolean {
  return (
    process.env.EMAIL_PROVIDER === "resend" &&
    Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM_ADDRESS)
  );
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
