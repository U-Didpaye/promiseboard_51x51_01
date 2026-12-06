import { beforeEach, describe, expect, it, vi } from "vitest";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

describe("rate limiter & client IP parsing", () => {
  it("extracts first IP from x-forwarded-for safely", () => {
    const req = new Request("http://localhost:3000", {
      headers: { "x-forwarded-for": "203.0.113.10, 10.0.0.1" },
    });
    expect(getClientIp(req)).toBe("203.0.113.10");
  });

  it("prunes expired buckets when map grows", () => {
    vi.useFakeTimers();
    try {
      for (let i = 0; i < 510; i++) {
        checkRateLimit(`prune-key-${i}`, 5, 1000);
      }
      vi.advanceTimersByTime(2000);
      const res = checkRateLimit("fresh-key", 5, 1000);
      expect(res.allowed).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("invitation security & customer decision rate limits", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("omits token_hash from POST /api/owner/technicians/invite response", async () => {
    vi.doMock("@/lib/auth/session", () => ({
      getStaffContext: vi.fn().mockResolvedValue({
        userId: "owner-1",
        role: "owner",
        shop: { id: "shop-1", name: "Test Shop" },
      }),
    }));

    vi.doMock("@/lib/notifications/service", () => ({
      dispatchNotification: vi.fn().mockResolvedValue({ status: "unconfigured" }),
    }));

    vi.doMock("@/lib/supabase/admin", () => ({
      isAdminClientConfigured: () => true,
      createAdminClient: () => ({
        from: (table: string) => {
          if (table === "technician_invitations") {
            return {
              insert: () => ({
                select: () => ({
                  single: async () => ({
                    data: {
                      id: "inv-1",
                      name: "Rohan",
                      email: "rohan@example.com",
                      specialization: "laptop",
                      token_hash: "secret-hash-must-not-leak",
                    },
                    error: null,
                  }),
                }),
              }),
            };
          }
          return { insert: async () => ({ error: null }) };
        },
      }),
    }));

    const { POST } = await import("@/app/api/owner/technicians/invite/route");
    const res = await POST(
      new Request("http://localhost:3000/api/owner/technicians/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Rohan",
          email: "rohan@example.com",
          specialization: "laptop",
        }),
      })
    );
    const data = (await res.json()) as {
      ok: boolean;
      invitation: Record<string, unknown>;
    };
    expect(res.status).toBe(201);
    expect(data.invitation.token_hash).toBeUndefined();
  });

  it("handles atomic invitation claim conflict and rollback on shop_members failure", async () => {
    const deleteUserMock = vi.fn().mockResolvedValue({ error: null });
    let claimUpdateCount = 0;
    let releasedClaim = false;

    vi.doMock("@/lib/supabase/admin", () => ({
      isAdminClientConfigured: () => true,
      createAdminClient: () => ({
        auth: {
          admin: {
            createUser: vi.fn().mockResolvedValue({
              data: { user: { id: "tech-user-1" } },
              error: null,
            }),
            deleteUser: deleteUserMock,
          },
        },
        from: (table: string) => {
          if (table === "technician_invitations") {
            return {
              select: () => ({
                eq: () => ({
                  single: async () => ({
                    data: {
                      id: "inv-1",
                      shop_id: "shop-1",
                      name: "Rohan",
                      email: "rohan@example.com",
                      phone: null,
                      specialization: "laptop",
                      accepted_at: null,
                      expires_at: new Date(Date.now() + 60_000).toISOString(),
                    },
                    error: null,
                  }),
                }),
              }),
              update: (payload: Record<string, unknown>) => {
                if (payload.accepted_at === null) {
                  releasedClaim = true;
                  return { eq: async () => ({ error: null }) };
                }
                return {
                  eq: () => ({
                    is: () => ({
                      select: () => ({
                        maybeSingle: async () => {
                          claimUpdateCount += 1;
                          // 1st attempt wins claim; 2nd concurrent attempt loses
                          return claimUpdateCount === 1
                            ? { data: { id: "inv-1" }, error: null }
                            : { data: null, error: null };
                        },
                      }),
                    }),
                  }),
                };
              },
            };
          }
          if (table === "profiles") {
            return { insert: async () => ({ error: null }) };
          }
          if (table === "shop_members") {
            return {
              insert: async () => ({ error: { message: "membership failure" } }),
            };
          }
          return { insert: async () => ({ error: null }) };
        },
      }),
    }));

    const { POST } = await import("@/app/api/invitations/accept/route");
    const makeReq = () =>
      new Request("http://localhost:3000/api/invitations/accept", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.5",
        },
        body: JSON.stringify({
          token: "valid-token-at-least-16-chars",
          password: "Synthetic-Tech-Password-99!",
        }),
      });

    // Attempt 1 fails at shop_members -> deletes Auth user and releases claim
    const res1 = await POST(makeReq());
    expect(res1.status).toBe(500);
    expect(deleteUserMock).toHaveBeenCalledWith("tech-user-1");
    expect(releasedClaim).toBe(true);

    // Attempt 2 loses atomic claim -> returns 410
    const res2 = await POST(makeReq());
    expect(res2.status).toBe(410);
  });

  it("preserves invitation claim when deleteUser fails during rollback", async () => {
    let releasedClaim = false;

    vi.doMock("@/lib/supabase/admin", () => ({
      isAdminClientConfigured: () => true,
      createAdminClient: () => ({
        auth: {
          admin: {
            createUser: vi.fn().mockResolvedValue({
              data: { user: { id: "tech-user-orphaned" } },
              error: null,
            }),
            deleteUser: vi.fn().mockResolvedValue({
              error: { message: "internal auth service secret detail" },
            }),
          },
        },
        from: (table: string) => {
          if (table === "technician_invitations") {
            return {
              select: () => ({
                eq: () => ({
                  single: async () => ({
                    data: {
                      id: "inv-2",
                      shop_id: "shop-1",
                      name: "Rohan",
                      email: "rohan2@example.com",
                      phone: null,
                      specialization: "laptop",
                      accepted_at: null,
                      expires_at: new Date(Date.now() + 60_000).toISOString(),
                    },
                    error: null,
                  }),
                }),
              }),
              update: (payload: Record<string, unknown>) => {
                if (payload.accepted_at === null) {
                  releasedClaim = true;
                  return { eq: async () => ({ error: null }) };
                }
                return {
                  eq: () => ({
                    is: () => ({
                      select: () => ({
                        maybeSingle: async () => ({
                          data: { id: "inv-2" },
                          error: null,
                        }),
                      }),
                    }),
                  }),
                };
              },
            };
          }
          if (table === "profiles") {
            return {
              insert: async () => ({ error: { message: "profile insert error" } }),
            };
          }
          return { insert: async () => ({ error: null }) };
        },
      }),
    }));

    const { POST } = await import("@/app/api/invitations/accept/route");
    const res = await POST(
      new Request("http://localhost:3000/api/invitations/accept", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.6",
        },
        body: JSON.stringify({
          token: "valid-token-at-least-16-chars",
          password: "Synthetic-Tech-Password-99!",
        }),
      })
    );
    const data = (await res.json()) as { error: string };
    expect(res.status).toBe(500);
    expect(releasedClaim).toBe(false);
    expect(data.error).not.toContain("secret detail");
  });

  it("rate-limits repeated customer estimate clarification requests", async () => {
    vi.doMock("@/lib/tracking/customer-session", () => ({
      getVerifiedCustomerSession: vi.fn().mockResolvedValue({
        trackingTokenId: "tok-1",
        sessionId: "sess-clarify-1",
        repairJobId: "job-1",
        shopId: "shop-1",
      }),
    }));

    vi.doMock("@/lib/notifications/service", () => ({
      dispatchNotification: vi.fn().mockResolvedValue({ ok: true }),
    }));

    vi.doMock("@/lib/supabase/admin", () => ({
      createAdminClient: () => ({
        from: (table: string) => {
          if (table === "repair_jobs") {
            return {
              select: () => ({
                eq: () => ({
                  single: async () => ({
                    data: {
                      id: "job-1",
                      job_code: "PB-26001",
                      status: "awaiting_customer_approval",
                      is_anonymized: false,
                      assigned_technician_id: null,
                    },
                  }),
                }),
              }),
            };
          }
          if (table === "estimates") {
            return {
              select: () => ({
                eq: () => ({
                  eq: () => ({
                    eq: () => ({
                      single: async () => ({
                        data: {
                          id: "00000000-0000-4000-8000-000000000010",
                          version_number: 1,
                          status: "awaiting_customer_decision",
                        },
                      }),
                    }),
                  }),
                }),
              }),
              update: () => ({ eq: async () => ({ error: null }) }),
            };
          }
          if (table === "shop_members") {
            return {
              select: () => ({
                eq: () => ({
                  eq: () => ({
                    eq: async () => ({ data: [] }),
                  }),
                }),
              }),
            };
          }
          return { insert: async () => ({ error: null }) };
        },
      }),
    }));

    const { POST } = await import(
      "@/app/api/track/[token]/estimate-decision/route"
    );

    const makeReq = () =>
      new Request("http://localhost:3000/api/track/tok/estimate-decision", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.77",
        },
        body: JSON.stringify({
          estimateId: "00000000-0000-4000-8000-000000000010",
          decision: "clarification_requested",
          customerNote: "Is warranty included?",
        }),
      });

    for (let i = 0; i < 10; i++) {
      const r = await POST(makeReq(), { params: Promise.resolve({ token: "tok" }) });
      expect(r.status).toBe(200);
    }

    const blocked = await POST(makeReq(), {
      params: Promise.resolve({ token: "tok" }),
    });
    expect(blocked.status).toBe(429);
  });
});
