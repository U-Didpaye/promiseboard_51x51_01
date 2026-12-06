import { beforeEach, describe, expect, it, vi } from "vitest";

describe("15-day retention cleanup & retry safety", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("does not mark attachments deleted or job anonymized when Storage deletion fails, then succeeds on retry", async () => {
    let storageAttempts = 0;
    const updatesLog: Array<{ table: string; payload: Record<string, unknown> }> = [];
    const insertsLog: Array<{ table: string; payload: Record<string, unknown> }> = [];

    let jobAnonymized = false;
    let attachmentDeleted = false;

    const makeBuilder = (table: string) => {
      const state: { action: "select" | "update" | "insert"; payload?: Record<string, unknown> } = {
        action: "select",
      };

      const builder: Record<string, unknown> = {
        select: () => builder,
        in: () => builder,
        eq: () => builder,
        neq: () => builder,
        is: () => builder,
        gt: () => builder,
        lte: () => builder,
        update: (payload: Record<string, unknown>) => {
          state.action = "update";
          state.payload = payload;
          updatesLog.push({ table, payload });
          if (table === "repair_jobs" && payload.is_anonymized === true) {
            jobAnonymized = true;
          }
          if (table === "attachments" && payload.is_deleted === true) {
            attachmentDeleted = true;
          }
          return builder;
        },
        insert: async (payload: Record<string, unknown>) => {
          insertsLog.push({ table, payload });
          return { error: null };
        },
        then: (resolve: (val: unknown) => void) => {
          if (state.action === "update") {
            return Promise.resolve({ error: null }).then(resolve);
          }
          if (table === "repair_jobs") {
            // 1st call is upcomingJobs (gt+lte), 2nd call is expiredJobs (lte)
            if (jobAnonymized) {
              return Promise.resolve({ data: [] }).then(resolve);
            }
            return Promise.resolve({
              data: [
                {
                  id: "job-exp-1",
                  shop_id: "shop-1",
                  job_code: "PB-26001",
                  customer_id: "cust-1",
                  device_id: "dev-1",
                  retention_expires_at: "2026-11-01T00:00:00Z",
                },
              ],
            }).then(resolve);
          }
          if (table === "attachments") {
            return Promise.resolve({
              data: attachmentDeleted
                ? []
                : [
                    {
                      id: "att-1",
                      storage_bucket: "repair-attachments",
                      storage_path: "shop-1/job-exp-1/photo.jpg",
                    },
                  ],
              error: null,
            }).then(resolve);
          }
          if (table === "shop_members") {
            return Promise.resolve({ data: [] }).then(resolve);
          }
          return Promise.resolve({ data: [], count: 0 }).then(resolve);
        },
      };
      return builder;
    };

    vi.doMock("@/lib/supabase/admin", () => ({
      isAdminClientConfigured: () => true,
      createAdminClient: () => ({
        from: (table: string) => makeBuilder(table),
        storage: {
          from: () => ({
            remove: async () => {
              storageAttempts += 1;
              if (storageAttempts === 1) {
                return { error: { message: "transient storage outage" } };
              }
              return { error: null };
            },
          }),
        },
      }),
    }));

    const { runRetentionCleanup } = await import("@/lib/retention/cleanup");

    // Attempt 1: Storage failure -> must NOT mark attachment deleted or job anonymized
    const firstRun = await runRetentionCleanup();
    expect(firstRun.purgedJobsCount).toBe(0);
    expect(firstRun.deletedStorageFilesCount).toBe(0);
    expect(firstRun.errors).toHaveLength(1);
    expect(attachmentDeleted).toBe(false);
    expect(jobAnonymized).toBe(false);

    updatesLog.length = 0;
    insertsLog.length = 0;

    // Attempt 2: Retry succeeds -> Storage deleted, PII redacted, audit log written
    const secondRun = await runRetentionCleanup();
    expect(secondRun.purgedJobsCount).toBe(1);
    expect(secondRun.deletedStorageFilesCount).toBe(1);
    expect(secondRun.errors).toHaveLength(0);
    expect(attachmentDeleted).toBe(true);
    expect(jobAnonymized).toBe(true);

    expect(updatesLog).toContainEqual({
      table: "notifications",
      payload: { recipient_contact: null },
    });
    expect(updatesLog).toContainEqual({
      table: "estimate_responses",
      payload: { customer_note: null },
    });
    expect(updatesLog).toContainEqual({
      table: "repair_jobs",
      payload: {
        is_anonymized: true,
        reported_problem: "[Redacted after 15-day retention]",
        diagnosis_summary: null,
        collection_instructions: null,
      },
    });
    expect(insertsLog).toContainEqual({
      table: "audit_logs",
      payload: expect.objectContaining({
        action: "retention_cleanup_completed",
        repair_job_id: "job-exp-1",
      }),
    });
  });

  it("never deletes active repairs", async () => {
    const expiredQueryStatuses: string[][] = [];

    vi.doMock("@/lib/supabase/admin", () => ({
      isAdminClientConfigured: () => true,
      createAdminClient: () => ({
        from: (table: string) => {
          const builder: Record<string, unknown> = {
            select: () => builder,
            in: (_col: string, values: string[]) => {
              if (table === "repair_jobs") {
                expiredQueryStatuses.push(values);
              }
              return builder;
            },
            eq: () => builder,
            is: () => builder,
            gt: () => builder,
            lte: () => builder,
            then: (resolve: (val: unknown) => void) =>
              Promise.resolve({ data: [] }).then(resolve),
          };
          return builder;
        },
      }),
    }));

    const { runRetentionCleanup } = await import("@/lib/retention/cleanup");
    const summary = await runRetentionCleanup();
    expect(summary.purgedJobsCount).toBe(0);
    // Both upcoming notification query and purge query restrict exclusively to delivered & cancelled
    expect(expiredQueryStatuses).toEqual([
      ["delivered", "cancelled"],
      ["delivered", "cancelled"],
    ]);
  });

  it("does not mark job anonymized or increment purgedJobsCount if a PII redaction update returns an error", async () => {
    let notifFails = true;
    let jobAnonymized = false;

    const makeBuilder = (table: string) => {
      const state: { action: "select" | "update" } = { action: "select" };
      const builder: Record<string, unknown> = {
        select: () => builder,
        in: () => builder,
        eq: () => builder,
        neq: () => builder,
        is: () => builder,
        gt: () => builder,
        lte: () => builder,
        update: (payload: Record<string, unknown>) => {
          state.action = "update";
          if (table === "repair_jobs" && payload.is_anonymized === true) {
            jobAnonymized = true;
          }
          return builder;
        },
        insert: async () => ({ error: null }),
        then: (resolve: (val: unknown) => void) => {
          if (state.action === "update") {
            if (table === "notifications" && notifFails) {
              return Promise.resolve({
                error: { message: "transient db timeout" },
              }).then(resolve);
            }
            return Promise.resolve({ error: null }).then(resolve);
          }
          if (table === "repair_jobs") {
            if (jobAnonymized) return Promise.resolve({ data: [] }).then(resolve);
            return Promise.resolve({
              data: [
                {
                  id: "job-exp-2",
                  shop_id: "shop-1",
                  job_code: "PB-26002",
                  customer_id: "cust-2",
                  device_id: "dev-2",
                  retention_expires_at: "2026-11-01T00:00:00Z",
                },
              ],
            }).then(resolve);
          }
          if (table === "attachments") {
            return Promise.resolve({ data: [], error: null }).then(resolve);
          }
          return Promise.resolve({ data: [], count: 0, error: null }).then(resolve);
        },
      };
      return builder;
    };

    vi.doMock("@/lib/supabase/admin", () => ({
      isAdminClientConfigured: () => true,
      createAdminClient: () => ({
        from: (table: string) => makeBuilder(table),
      }),
    }));

    const { runRetentionCleanup } = await import("@/lib/retention/cleanup");

    const first = await runRetentionCleanup();
    expect(first.purgedJobsCount).toBe(0);
    expect(first.errors).toEqual([
      "Notification contact redaction failed for PB-26002: transient db timeout",
    ]);
    expect(jobAnonymized).toBe(false);

    notifFails = false;
    const retry = await runRetentionCleanup();
    expect(retry.purgedJobsCount).toBe(1);
    expect(retry.errors).toHaveLength(0);
    expect(jobAnonymized).toBe(true);
  });
});
