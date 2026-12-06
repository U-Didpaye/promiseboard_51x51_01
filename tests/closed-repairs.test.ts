import { beforeEach, describe, expect, it, vi } from "vitest";

describe("closed & anonymized repair mutation protection", () => {
  const ownerCtx = {
    userId: "owner-1",
    role: "owner" as const,
    shop: { id: "shop-1", name: "Test Shop" },
    profile: { full_name: "Owner One" },
  };

  beforeEach(() => {
    vi.resetModules();
  });

  function mockClosedJobAdmin(jobState: {
    status: string;
    is_anonymized: boolean;
  }) {
    const insertSpy = vi.fn();
    const updateSpy = vi.fn();
    const storageUploadSpy = vi.fn();

    vi.doMock("@/lib/auth/session", () => ({
      getStaffContext: vi.fn().mockResolvedValue(ownerCtx),
    }));

    vi.doMock("@/lib/supabase/admin", () => ({
      createAdminClient: () => ({
        from: (table: string) => ({
          select: () => ({
            eq: () => ({
              eq: () => ({
                single: async () => {
                  if (table === "estimates") {
                    return {
                      data: {
                        id: "est-1",
                        shop_id: "shop-1",
                        repair_job_id: "job-1",
                        status: "pending_owner_review",
                        version_number: 1,
                        total_paise: 10000,
                      },
                    };
                  }
                  return {
                    data: {
                      id: "job-1",
                      shop_id: "shop-1",
                      job_code: "PB-26001",
                      assigned_technician_id: "tech-1",
                      ...jobState,
                    },
                  };
                },
              }),
            }),
          }),
          insert: insertSpy,
          update: updateSpy,
        }),
        storage: {
          from: () => ({ upload: storageUploadSpy }),
        },
      }),
    }));

    return { insertSpy, updateSpy, storageUploadSpy };
  }

  it("rejects publishing quotation for delivered, cancelled, or anonymized repairs before any DB writes", async () => {
    for (const state of [
      { status: "delivered", is_anonymized: false },
      { status: "cancelled", is_anonymized: false },
      { status: "received", is_anonymized: true },
    ]) {
      vi.resetModules();
      const { insertSpy, updateSpy } = mockClosedJobAdmin(state);
      const { POST } = await import("@/app/api/estimates/[id]/publish/route");
      const res = await POST(
        new Request("http://localhost:3000/api/estimates/est-1/publish", {
          method: "POST",
        }),
        { params: Promise.resolve({ id: "est-1" }) }
      );
      expect(res.status).toBe(400);
      expect(insertSpy).not.toHaveBeenCalled();
      expect(updateSpy).not.toHaveBeenCalled();
    }
  });

  it("rejects creating estimate for delivered, cancelled, or anonymized repairs", async () => {
    for (const state of [
      { status: "delivered", is_anonymized: false },
      { status: "cancelled", is_anonymized: false },
      { status: "under_inspection", is_anonymized: true },
    ]) {
      vi.resetModules();
      const { insertSpy } = mockClosedJobAdmin(state);
      const { POST } = await import("@/app/api/repairs/[id]/estimates/route");
      const res = await POST(
        new Request("http://localhost:3000/api/repairs/job-1/estimates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            diagnosisNotes: "Screen fault",
            suggestedWork: "Replace display",
            items: [
              {
                item_type: "part",
                description: "Panel",
                quantity: 1,
                unit_price_rupees: 5000,
              },
            ],
          }),
        }),
        { params: Promise.resolve({ id: "job-1" }) }
      );
      expect(res.status).toBe(400);
      expect(insertSpy).not.toHaveBeenCalled();
    }
  });

  it("rejects adding notes for delivered, cancelled, or anonymized repairs", async () => {
    for (const state of [
      { status: "delivered", is_anonymized: false },
      { status: "cancelled", is_anonymized: false },
      { status: "repair_in_progress", is_anonymized: true },
    ]) {
      vi.resetModules();
      const { insertSpy } = mockClosedJobAdmin(state);
      const { POST } = await import("@/app/api/repairs/[id]/notes/route");
      const res = await POST(
        new Request("http://localhost:3000/api/repairs/job-1/notes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            visibility: "internal",
            title: "Bench note",
            message: "Testing note",
          }),
        }),
        { params: Promise.resolve({ id: "job-1" }) }
      );
      expect(res.status).toBe(400);
      expect(insertSpy).not.toHaveBeenCalled();
    }
  });

  it("rejects uploading attachments for delivered, cancelled, or anonymized repairs before storage upload", async () => {
    for (const state of [
      { status: "delivered", is_anonymized: false },
      { status: "cancelled", is_anonymized: false },
      { status: "quality_testing", is_anonymized: true },
    ]) {
      vi.resetModules();
      const { insertSpy, storageUploadSpy } = mockClosedJobAdmin(state);
      const { POST } = await import("@/app/api/repairs/[id]/attachments/route");
      const formData = new FormData();
      formData.append(
        "file",
        new File(["test"], "photo.png", { type: "image/png" })
      );
      const res = await POST(
        new Request("http://localhost:3000/api/repairs/job-1/attachments", {
          method: "POST",
          body: formData,
        }),
        { params: Promise.resolve({ id: "job-1" }) }
      );
      expect(res.status).toBe(400);
      expect(storageUploadSpy).not.toHaveBeenCalled();
      expect(insertSpy).not.toHaveBeenCalled();
    }
  });

  it("rolls back repair_jobs and devices without dispatching technician notification if tracking_tokens insert fails", async () => {
    vi.resetModules();
    const deleteJobMock = vi.fn().mockResolvedValue({ error: null });
    const deleteDeviceMock = vi.fn().mockResolvedValue({ error: null });
    const dispatchNotificationMock = vi.fn();

    vi.doMock("@/lib/auth/session", () => ({
      getStaffContext: vi.fn().mockResolvedValue(ownerCtx),
    }));

    vi.doMock("@/lib/notifications/service", () => ({
      dispatchNotification: dispatchNotificationMock,
    }));

    vi.doMock("@/lib/supabase/admin", () => ({
      isAdminClientConfigured: () => true,
      createAdminClient: () => ({
        rpc: vi.fn().mockResolvedValue({ data: "PB-26099", error: null }),
        from: (table: string) => {
          if (table === "shop_members") {
            return {
              select: () => ({
                eq: () => ({
                  eq: () => ({
                    eq: () => ({
                      eq: () => ({
                        single: async () => ({
                          data: { user_id: "00000000-0000-4000-8000-000000000099" },
                        }),
                      }),
                    }),
                  }),
                }),
              }),
            };
          }
          if (table === "customers") {
            return {
              select: () => ({
                eq: () => ({
                  eq: () => ({
                    eq: () => ({
                      maybeSingle: async () => ({ data: { id: "cust-1" } }),
                    }),
                  }),
                }),
              }),
            };
          }
          if (table === "devices") {
            return {
              insert: () => ({
                select: () => ({
                  single: async () => ({ data: { id: "dev-1" }, error: null }),
                }),
              }),
              delete: () => ({ eq: deleteDeviceMock }),
            };
          }
          if (table === "repair_jobs") {
            return {
              insert: () => ({
                select: () => ({
                  single: async () => ({
                    data: { id: "job-rollback-1", job_code: "PB-26099" },
                    error: null,
                  }),
                }),
              }),
              delete: () => ({ eq: deleteJobMock }),
            };
          }
          if (table === "tracking_tokens") {
            return {
              insert: async () => ({ error: { message: "token insert failed" } }),
            };
          }
          return { insert: async () => ({ error: null }) };
        },
      }),
    }));

    const { POST } = await import("@/app/api/repairs/route");
    const res = await POST(
      new Request("http://localhost:3000/api/repairs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: "Aarav",
          customerPhone: "9876543210",
          deviceCategory: "laptop",
          deviceBrand: "Dell",
          deviceModel: "XPS 13",
          reportedProblem: "No display on internal panel",
          priority: "normal",
          assignedTechnicianId: "00000000-0000-4000-8000-000000000099",
        }),
      })
    );

    expect(res.status).toBe(500);
    expect(deleteJobMock).toHaveBeenCalledWith("id", "job-rollback-1");
    expect(deleteDeviceMock).toHaveBeenCalledWith("id", "dev-1");
    expect(dispatchNotificationMock).not.toHaveBeenCalled();
  });

  it("reports rollback failure safely when tracking_tokens and repair rollback both fail", async () => {
    vi.resetModules();
    vi.doMock("@/lib/auth/session", () => ({
      getStaffContext: vi.fn().mockResolvedValue(ownerCtx),
    }));

    vi.doMock("@/lib/supabase/admin", () => ({
      isAdminClientConfigured: () => true,
      createAdminClient: () => ({
        rpc: vi.fn().mockResolvedValue({ data: "PB-26100", error: null }),
        from: (table: string) => {
          if (table === "customers") {
            return {
              select: () => ({
                eq: () => ({
                  eq: () => ({
                    eq: () => ({
                      maybeSingle: async () => ({ data: { id: "cust-1" } }),
                    }),
                  }),
                }),
              }),
            };
          }
          if (table === "devices") {
            return {
              insert: () => ({
                select: () => ({
                  single: async () => ({ data: { id: "dev-2" }, error: null }),
                }),
              }),
            };
          }
          if (table === "repair_jobs") {
            return {
              insert: () => ({
                select: () => ({
                  single: async () => ({
                    data: { id: "job-rollback-2", job_code: "PB-26100" },
                    error: null,
                  }),
                }),
              }),
              delete: () => ({
                eq: async () => ({ error: { message: "secret constraint db error" } }),
              }),
            };
          }
          if (table === "tracking_tokens") {
            return {
              insert: async () => ({ error: { message: "token insert failed" } }),
            };
          }
          return { insert: async () => ({ error: null }) };
        },
      }),
    }));

    const { POST } = await import("@/app/api/repairs/route");
    const res = await POST(
      new Request("http://localhost:3000/api/repairs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: "Aarav",
          customerPhone: "9876543210",
          deviceCategory: "laptop",
          deviceBrand: "Dell",
          deviceModel: "XPS 13",
          reportedProblem: "No display on internal panel",
          priority: "normal",
        }),
      })
    );
    const data = (await res.json()) as { error: string };
    expect(res.status).toBe(500);
    expect(data.error).toContain("roll back intake record");
    expect(data.error).not.toContain("secret constraint");
  });
});
