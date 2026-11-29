import fs from "fs";
import path from "path";
import { beforeEach, describe, expect, it, vi } from "vitest";

describe("registration and login form GET-prevention & URL cleanup", () => {
  it("enforces method='post', hydration-gated submit, and URL query cleanup on register-shop", () => {
    const file = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/register-shop/page.tsx"),
      "utf8"
    );
    expect(file).toContain('method="post"');
    expect(file).not.toContain('method="get"');
    expect(file).toContain('type={isHydrated ? "submit" : "button"}');
    expect(file).toContain("disabled={!isHydrated || isSubmitting}");
    expect(file).toContain("window.history.replaceState");
  });

  it("enforces method='post', hydration-gated submit, and URL query cleanup on login", () => {
    const file = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/login/page.tsx"),
      "utf8"
    );
    expect(file).toContain('method="post"');
    expect(file).not.toContain('method="get"');
    expect(file).toContain('type={isHydrated ? "submit" : "button"}');
    expect(file).toContain("disabled={!isHydrated || isSubmitting}");
    expect(file).toContain("window.history.replaceState");
  });
});

describe("POST /api/auth/register-shop security & rollback", () => {
  const syntheticPassword = "Synthetic-Test-Only-Password-99!";

  beforeEach(() => {
    vi.resetModules();
  });

  it("creates shop and owner without leaking password in response", async () => {
    const deleteUserMock = vi.fn().mockResolvedValue({ error: null });
    const insertShopMock = vi.fn().mockReturnValue({
      select: () => ({
        single: async () => ({
          data: { id: "shop-1", name: "Demo Repair" },
          error: null,
        }),
      }),
    });

    vi.doMock("@/lib/supabase/admin", () => ({
      isAdminClientConfigured: () => true,
      createAdminClient: () => ({
        auth: {
          admin: {
            createUser: vi.fn().mockResolvedValue({
              data: {
                user: { id: "user-1", email_confirmed_at: "2026-11-29T00:00:00Z" },
              },
              error: null,
            }),
            deleteUser: deleteUserMock,
          },
        },
        from: (table: string) => {
          if (table === "profiles") {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              }),
              insert: async () => ({ error: null }),
            };
          }
          if (table === "shops") {
            return { insert: insertShopMock };
          }
          return { insert: async () => ({ error: null }) };
        },
      }),
    }));

    const { POST } = await import("@/app/api/auth/register-shop/route");
    const req = new Request("http://localhost:3000/api/auth/register-shop", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "10.0.0.1",
      },
      body: JSON.stringify({
        shopName: "Demo Repair",
        shopPhone: "9876543210",
        ownerName: "Test Owner",
        email: "new-owner@example.com",
        mobileNumber: "9876543210",
        password: syntheticPassword,
      }),
    });

    const res = await POST(req);
    const text = await res.text();
    expect(res.status).toBe(201);
    expect(text).not.toContain(syntheticPassword);
    const json = JSON.parse(text) as {
      ok: boolean;
      requiresEmailConfirmation: boolean;
    };
    expect(json.ok).toBe(true);
    expect(json.requiresEmailConfirmation).toBe(false);
    expect(deleteUserMock).not.toHaveBeenCalled();
  });

  it("returns generic error on duplicate email without account enumeration", async () => {
    vi.doMock("@/lib/supabase/admin", () => ({
      isAdminClientConfigured: () => true,
      createAdminClient: () => ({
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: "existing-user" },
                error: null,
              }),
            }),
          }),
        }),
      }),
    }));

    const { POST } = await import("@/app/api/auth/register-shop/route");
    const req = new Request("http://localhost:3000/api/auth/register-shop", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "10.0.0.2",
      },
      body: JSON.stringify({
        shopName: "Demo Repair",
        shopPhone: "9876543210",
        ownerName: "Test Owner",
        email: "existing@example.com",
        mobileNumber: "9876543210",
        password: syntheticPassword,
      }),
    });

    const res = await POST(req);
    const data = (await res.json()) as { error: string };
    expect(res.status).toBe(400);
    expect(data.error).not.toMatch(/already exists|already registered/i);
    expect(JSON.stringify(data)).not.toContain(syntheticPassword);
  });

  it("rolls back Auth user if shop creation fails", async () => {
    const deleteUserMock = vi.fn().mockResolvedValue({ error: null });

    vi.doMock("@/lib/supabase/admin", () => ({
      isAdminClientConfigured: () => true,
      createAdminClient: () => ({
        auth: {
          admin: {
            createUser: vi.fn().mockResolvedValue({
              data: { user: { id: "user-rollback" } },
              error: null,
            }),
            deleteUser: deleteUserMock,
          },
        },
        from: (table: string) => {
          if (table === "profiles") {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              }),
              insert: async () => ({ error: null }),
            };
          }
          if (table === "shops") {
            return {
              insert: () => ({
                select: () => ({
                  single: async () => ({
                    data: null,
                    error: { message: "db error" },
                  }),
                }),
              }),
            };
          }
          return { insert: async () => ({ error: null }) };
        },
      }),
    }));

    const { POST } = await import("@/app/api/auth/register-shop/route");
    const req = new Request("http://localhost:3000/api/auth/register-shop", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "10.0.0.3",
      },
      body: JSON.stringify({
        shopName: "Rollback Shop",
        shopPhone: "9876543210",
        ownerName: "Test Owner",
        email: "rollback@example.com",
        mobileNumber: "9876543210",
        password: syntheticPassword,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(500);
    expect(deleteUserMock).toHaveBeenCalledWith("user-rollback");
  });

  it("fails before creating an Auth user when profiles permission check errors", async () => {
    const createUserMock = vi.fn();

    vi.doMock("@/lib/supabase/admin", () => ({
      isAdminClientConfigured: () => true,
      createAdminClient: () => ({
        auth: {
          admin: {
            createUser: createUserMock,
          },
        },
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: null,
                error: { code: "42501", message: "permission denied for table profiles" },
              }),
            }),
          }),
        }),
      }),
    }));

    const { POST } = await import("@/app/api/auth/register-shop/route");
    const req = new Request("http://localhost:3000/api/auth/register-shop", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "10.0.0.4",
      },
      body: JSON.stringify({
        shopName: "Permission Check Shop",
        shopPhone: "9876543210",
        ownerName: "Test Owner",
        email: "perm-check@example.com",
        mobileNumber: "9876543210",
        password: syntheticPassword,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(500);
    expect(createUserMock).not.toHaveBeenCalled();
  });

  it("enforces rate limiting on repeated registration attempts", async () => {
    vi.doMock("@/lib/supabase/admin", () => ({
      isAdminClientConfigured: () => false,
      createAdminClient: () => ({}),
    }));

    const { POST } = await import("@/app/api/auth/register-shop/route");
    const ip = "10.0.0.99";
    for (let i = 0; i < 5; i++) {
      await POST(
        new Request("http://localhost:3000/api/auth/register-shop", {
          method: "POST",
          headers: { "x-forwarded-for": ip },
          body: "{}",
        })
      );
    }

    const blocked = await POST(
      new Request("http://localhost:3000/api/auth/register-shop", {
        method: "POST",
        headers: { "x-forwarded-for": ip },
        body: "{}",
      })
    );
    expect(blocked.status).toBe(429);
  });
});
