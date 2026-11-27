import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { dispatchNotification } from "@/lib/notifications/service";

export interface RetentionCleanupSummary {
  upcomingNotifiedCount: number;
  purgedJobsCount: number;
  deletedStorageFilesCount: number;
  errors: string[];
}

/**
 * Idempotent, retryable 15-day post-closure retention cleanup.
 * - Never touches active repairs (only `delivered` or `cancelled`).
 * - Notifies owners 3 days before expiry.
 * - Revokes tracking tokens & verification sessions, removes Storage attachments,
 *   and anonymizes customer-identifiable records once `retention_expires_at <= now()`.
 */
export async function runRetentionCleanup(): Promise<RetentionCleanupSummary> {
  if (!isAdminClientConfigured()) {
    throw new Error("Supabase service role credentials are not configured.");
  }

  const admin = createAdminClient();
  const now = new Date();
  const nowIso = now.toISOString();
  const threeDaysFromNowIso = new Date(
    now.getTime() + 3 * 24 * 60 * 60 * 1000
  ).toISOString();

  const summary: RetentionCleanupSummary = {
    upcomingNotifiedCount: 0,
    purgedJobsCount: 0,
    deletedStorageFilesCount: 0,
    errors: [],
  };

  // 1. Notify owners of upcoming retention expiry (within 3 days)
  const { data: upcomingJobs } = await admin
    .from("repair_jobs")
    .select("id, shop_id, job_code, retention_expires_at")
    .in("status", ["delivered", "cancelled"])
    .eq("is_anonymized", false)
    .is("retention_notified_at", null)
    .gt("retention_expires_at", nowIso)
    .lte("retention_expires_at", threeDaysFromNowIso);

  for (const job of upcomingJobs ?? []) {
    const { data: owners } = await admin
      .from("shop_members")
      .select("user_id")
      .eq("shop_id", job.shop_id)
      .eq("role", "owner")
      .eq("is_active", true);

    for (const owner of owners ?? []) {
      await dispatchNotification({
        shopId: job.shop_id,
        repairJobId: job.id,
        recipientUserId: owner.user_id,
        channel: "in_app",
        eventType: "retention_upcoming",
        title: `Retention expiry approaching: ${job.job_code}`,
        body: `Customer-identifiable data and attachments for ${job.job_code} will be purged on ${new Date(job.retention_expires_at!).toUTCString()}.`,
      });
    }

    await admin
      .from("repair_jobs")
      .update({ retention_notified_at: nowIso })
      .eq("id", job.id);

    summary.upcomingNotifiedCount += 1;
  }

  // 2. Purge expired closed jobs (ONLY delivered or cancelled)
  const { data: expiredJobs } = await admin
    .from("repair_jobs")
    .select("id, shop_id, job_code, customer_id, device_id")
    .in("status", ["delivered", "cancelled"])
    .eq("is_anonymized", false)
    .lte("retention_expires_at", nowIso);

  for (const job of expiredJobs ?? []) {
    try {
      // Revoke tracking tokens
      await admin
        .from("tracking_tokens")
        .update({ is_revoked: true, revoked_at: nowIso })
        .eq("repair_job_id", job.id)
        .eq("is_revoked", false);

      // Revoke customer verification sessions and clear OTP hashes
      await admin
        .from("customer_verification_sessions")
        .update({
          revoked_at: nowIso,
          otp_hash: null,
          phone: "REDACTED",
        })
        .eq("repair_job_id", job.id);

      // Remove associated attachments from Supabase Storage
      const { data: attachments } = await admin
        .from("attachments")
        .select("id, storage_bucket, storage_path")
        .eq("repair_job_id", job.id)
        .eq("is_deleted", false);

      if (attachments && attachments.length > 0) {
        const paths = attachments.map((a) => a.storage_path);
        const { error: storageErr } = await admin.storage
          .from("repair-attachments")
          .remove(paths);

        if (storageErr) {
          summary.errors.push(
            `Storage cleanup failed for ${job.job_code}: ${storageErr.message}`
          );
        } else {
          summary.deletedStorageFilesCount += paths.length;
        }

        await admin
          .from("attachments")
          .update({ is_deleted: true, deleted_at: nowIso })
          .in(
            "id",
            attachments.map((a) => a.id)
          );
      }

      // Redact device serial/IMEI
      await admin
        .from("devices")
        .update({ serial_or_imei: null })
        .eq("id", job.device_id);

      // Mark repair job anonymized
      await admin
        .from("repair_jobs")
        .update({
          is_anonymized: true,
          reported_problem: "[Redacted after 15-day retention]",
          collection_instructions: null,
        })
        .eq("id", job.id);

      // Anonymize customer if no other non-anonymized jobs remain
      const { count: remainingJobs } = await admin
        .from("repair_jobs")
        .select("id", { count: "exact", head: true })
        .eq("customer_id", job.customer_id)
        .eq("is_anonymized", false);

      if ((remainingJobs ?? 0) === 0) {
        await admin
          .from("customers")
          .update({
            full_name: "Redacted Customer",
            phone: `REDACTED-${job.customer_id.slice(0, 8)}`,
            email: null,
            is_anonymized: true,
            anonymized_at: nowIso,
          })
          .eq("id", job.customer_id);
      }

      await admin.from("audit_logs").insert({
        shop_id: job.shop_id,
        repair_job_id: job.id,
        actor_role: "system",
        action: "retention_cleanup_completed",
        entity_type: "repair_job",
        entity_id: job.id,
        metadata: { job_code: job.job_code },
      });

      summary.purgedJobsCount += 1;
    } catch (err) {
      summary.errors.push(
        `Cleanup error for ${job.job_code}: ${err instanceof Error ? err.message : "unknown"}`
      );
    }
  }

  return summary;
}
