import { beforeEach, describe, expect, it, vi } from "vitest";
import { sanitizeRedirectPath } from "@/lib/security/redirect";

describe("sanitizeRedirectPath", () => {
  it("allows safe internal relative paths", () => {
    expect(sanitizeRedirectPath("/login")).toBe("/login");
    expect(sanitizeRedirectPath("/owner/dashboard")).toBe("/owner/dashboard");
    expect(sanitizeRedirectPath("/technician/jobs?status=under_inspection")).toBe(
      "/technician/jobs?status=under_inspection"
    );
  });

  it("rejects external, protocol-relative, backslash, @, and encoded bypass URLs", () => {
    const malicious = [
      "https://evil.com",
      "http://evil.com/login",
      "//evil.com",
      "///evil.com",
      "/\\evil.com",
      "\\evil.com",
      "@evil.com",
      "/@evil.com",
      "/%2f/evil.com",
      "/%2Fevil.com",
      "/%5cevil.com",
      "/%5Cevil.com",
      "javascript:alert(1)",
      "/login\r\nSet-Cookie:evil=1",
      "/login%0d%0aSet-Cookie:evil=1",
      "   ",
      null,
      undefined,
    ];

    for (const input of malicious) {
      expect(sanitizeRedirectPath(input, "/login")).toBe("/login");
    }
  });
});

describe("GET /auth/callback open redirect protection", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("falls back to /login when next contains an open-redirect payload", async () => {
    vi.doMock("@/lib/supabase/server", () => ({
      isSupabaseServerConfigured: () => true,
      createClient: async () => ({
        auth: {
          exchangeCodeForSession: vi.fn().mockResolvedValue({ error: null }),
        },
      }),
    }));

    const { GET } = await import("@/app/auth/callback/route");
    const req = new Request(
      "https://promiseboard.example/auth/callback?code=abc&next=%40evil.com"
    );
    const res = await GET(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "https://promiseboard.example/login"
    );
  });
});
