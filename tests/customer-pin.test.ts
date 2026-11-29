import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  evaluateCustomerPinVerification,
  GENERIC_CUSTOMER_AUTH_ERROR,
} from "@/lib/tracking/verify-pin";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { sha256Hex } from "@/lib/security/crypto";
import { PIN_MAX_ATTEMPTS } from "@/lib/constants";

describe("customer access PIN verification", () => {
  const validPin = "482910";
  const validPinHash = sha256Hex(validPin);
  const registeredPhone = "+919876543210";

  it("succeeds with matching registered mobile (normalized) and correct PIN", () => {
    const res = evaluateCustomerPinVerification({
      registeredPhone,
      submittedPhone: "9876543210",
      storedPinHash: validPinHash,
      submittedPin: validPin,
      failedAttempts: 0,
      lockedUntil: null,
    });
    expect(res).toEqual({ ok: true });
  });

  it("returns generic failure for incorrect PIN and incorrect mobile", () => {
    const wrongPin = evaluateCustomerPinVerification({
      registeredPhone,
      submittedPhone: "9876543210",
      storedPinHash: validPinHash,
      submittedPin: "000000",
      failedAttempts: 0,
      lockedUntil: null,
    });

    const wrongPhone = evaluateCustomerPinVerification({
      registeredPhone,
      submittedPhone: "9111111111",
      storedPinHash: validPinHash,
      submittedPin: validPin,
      failedAttempts: 0,
      lockedUntil: null,
    });

    expect(wrongPin.ok).toBe(false);
    expect(wrongPhone.ok).toBe(false);
    if (!wrongPin.ok && !wrongPhone.ok) {
      expect(wrongPin.message).toBe(GENERIC_CUSTOMER_AUTH_ERROR);
      expect(wrongPhone.message).toBe(GENERIC_CUSTOMER_AUTH_ERROR);
      expect(wrongPin.statusCode).toBe(401);
      expect(wrongPhone.statusCode).toBe(401);
    }
  });

  it("locks token after maximum failed attempts and blocks valid PIN during lockout", () => {
    const now = Date.now();
    const fifthFailure = evaluateCustomerPinVerification({
      registeredPhone,
      submittedPhone: "9876543210",
      storedPinHash: validPinHash,
      submittedPin: "999999",
      failedAttempts: PIN_MAX_ATTEMPTS - 1,
      lockedUntil: null,
      nowMs: now,
    });

    expect(fifthFailure.ok).toBe(false);
    if (!fifthFailure.ok) {
      expect(fifthFailure.statusCode).toBe(429);
      expect(fifthFailure.nextLockedUntil).not.toBeNull();

      const duringLockout = evaluateCustomerPinVerification({
        registeredPhone,
        submittedPhone: "9876543210",
        storedPinHash: validPinHash,
        submittedPin: validPin,
        failedAttempts: fifthFailure.nextFailedAttempts,
        lockedUntil: fifthFailure.nextLockedUntil,
        nowMs: now + 1000,
      });

      expect(duringLockout.ok).toBe(false);
      if (!duringLockout.ok) {
        expect(duringLockout.reason).toBe("locked");
        expect(duringLockout.statusCode).toBe(429);
      }
    }
  });

  it("enforces sliding-window rate limiting", () => {
    const key = `test-rate-limit-${Date.now()}`;
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    const blocked = checkRateLimit(key, 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });
});

describe("tracking link verification & credential regeneration routes", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("returns generic 401 when tracking link is invalid, revoked, or expired", async () => {
    vi.doMock("@/lib/tracking/customer-session", () => ({
      CUSTOMER_SESSION_COOKIE: "pb_customer_session",
      resolveActiveTrackingToken: vi.fn().mockResolvedValue({
        valid: false,
        reason: "revoked",
      }),
    }));

    const { POST } = await import("@/app/api/track/[token]/verify/route");
    const req = new Request("http://localhost:3000/api/track/revoked-tok/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "9876543210", pin: "123456" }),
    });

    const res = await POST(req, { params: Promise.resolve({ token: "revoked-tok" }) });
    const data = (await res.json()) as { error: string };
    expect(res.status).toBe(401);
    expect(data.error).toBe(GENERIC_CUSTOMER_AUTH_ERROR);
  });

  it("rotates tracking credentials atomically and returns new URL + 6-digit PIN", async () => {
    const rpcMock = vi.fn().mockResolvedValue({ error: null });
    vi.doMock("@/lib/auth/session", () => ({
      getStaffContext: vi.fn().mockResolvedValue({
        userId: "owner-1",
        role: "owner",
        shop: { id: "shop-1", name: "Test Shop" },
      }),
    }));
    vi.doMock("@/lib/supabase/admin", () => ({
      isAdminClientConfigured: () => true,
      createAdminClient: () => ({
        from: () => ({
          select: () => ({
            eq: () => ({
              eq: () => ({
                single: async () => ({
                  data: {
                    id: "job-1",
                    shop_id: "shop-1",
                    job_code: "PB-26001",
                    is_anonymized: false,
                    retention_expires_at: null,
                  },
                }),
              }),
            }),
          }),
        }),
        rpc: rpcMock,
      }),
    }));

    const { POST } = await import("@/app/api/repairs/[id]/tracking-link/route");
    const req = new Request("http://localhost:3000/api/repairs/job-1/tracking-link", {
      method: "POST",
    });

    const res = await POST(req, { params: Promise.resolve({ id: "job-1" }) });
    const data = (await res.json()) as {
      ok: boolean;
      trackingUrl: string;
      accessPin: string;
    };

    expect(res.status).toBe(201);
    expect(data.ok).toBe(true);
    expect(data.trackingUrl).toContain("/track/");
    expect(data.accessPin).toMatch(/^\d{6}$/);
    expect(rpcMock).toHaveBeenCalledWith(
      "rotate_tracking_credentials",
      expect.objectContaining({
        p_shop_id: "shop-1",
        p_repair_job_id: "job-1",
        p_actor_id: "owner-1",
      })
    );
  });
});
