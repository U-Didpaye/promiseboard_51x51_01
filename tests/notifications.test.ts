import { describe, expect, it } from "vitest";
import {
  buildWhatsAppShareUrl,
  isEmailProviderConfigured,
  isSmsProviderConfigured,
  sendEmailMessage,
  sendSmsMessage,
} from "@/lib/notifications/providers";

describe("notification providers", () => {
  it("reports unconfigured honestly when SMS/Email credentials are absent", async () => {
    expect(isSmsProviderConfigured()).toBe(false);
    expect(isEmailProviderConfigured()).toBe(false);

    const sms = await sendSmsMessage("+919876543210", "Test OTP");
    expect(sms.ok).toBe(false);
    expect(sms.status).toBe("unconfigured");

    const email = await sendEmailMessage("tech@example.com", "Invite", "<p>Hi</p>");
    expect(email.ok).toBe(false);
    expect(email.status).toBe("unconfigured");
  });

  it("builds a valid WhatsApp share URL", () => {
    const url = buildWhatsAppShareUrl("9876543210", "Track PB-26001");
    expect(url).toBe("https://wa.me/919876543210?text=Track%20PB-26001");
  });
});
