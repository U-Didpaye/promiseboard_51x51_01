import { describe, expect, it } from "vitest";
import {
  buildWhatsAppShareUrl,
  isEmailProviderConfigured,
  sendEmailMessage,
} from "@/lib/notifications/providers";

describe("notification providers", () => {
  it("reports unconfigured honestly when Email credentials are absent", async () => {
    expect(isEmailProviderConfigured()).toBe(false);

    const email = await sendEmailMessage("tech@example.com", "Invite", "<p>Hi</p>");
    expect(email.ok).toBe(false);
    expect(email.status).toBe("unconfigured");
  });

  it("builds a valid WhatsApp share URL", () => {
    const url = buildWhatsAppShareUrl("9876543210", "Track PB-26001");
    expect(url).toBe("https://wa.me/919876543210?text=Track%20PB-26001");
  });
});
