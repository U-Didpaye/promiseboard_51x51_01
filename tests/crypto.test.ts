import { describe, expect, it } from "vitest";
import {
  generateOtpCode,
  generateSecureToken,
  sha256Hex,
  signCustomerSessionId,
  verifySignedCustomerSession,
} from "@/lib/security/crypto";

describe("security & crypto helpers", () => {
  it("generates 6-digit numeric OTPs", () => {
    for (let i = 0; i < 20; i++) {
      const otp = generateOtpCode();
      expect(otp).toMatch(/^\d{6}$/);
    }
  });

  it("generates unique unpredictable tracking tokens", () => {
    const t1 = generateSecureToken(32);
    const t2 = generateSecureToken(32);
    expect(t1).not.toBe(t2);
    expect(t1.length).toBeGreaterThanOrEqual(32);
    expect(sha256Hex(t1)).not.toBe(t1);
  });

  it("signs and verifies customer verification session cookies", () => {
    const exp = Date.now() + 60_000;
    const cookie = signCustomerSessionId("sess-123", exp);
    const verified = verifySignedCustomerSession(cookie);
    expect(verified).toEqual({ sessionId: "sess-123", expMs: exp });

    expect(verifySignedCustomerSession(`${cookie}tampered`)).toBeNull();
    expect(
      verifySignedCustomerSession(signCustomerSessionId("sess-123", Date.now() - 1000))
    ).toBeNull();
  });
});
