import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { dispatchNotification } from "@/lib/notifications/service";

export interface RetentionCleanupSummary {
  upcomingNotifiedCount: number;
  purgedJobsCount: number;
  deletedStorageFilesCount: number;
  errors: string[];
}

/**
 * Idempotent, retry-safe 15-day post-closure retention cleanup.
 * - Never touches active repairs (only `delivered` or `cancelled`).
 * - Notifies owners 3 days before expiry.
 * - Deletes Storage attachments BEFORE marking attachments deleted or jobs anonymized,
 *   and checks `{ error }` on every PII-redaction update before marking a repair
 *   anonymized or incrementing `purgedJobsCount`.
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
      // Step A: Delete associated attachments from Supabase Storage first.
      const { data: attachments, error: attFetchErr } = await admin
        .from("attachments")
        .select("id, storage_bucket, storage_path")
        .eq("repair_job_id", job.id)
        .eq("is_deleted", false);

      if (attFetchErr) {
        summary.errors.push(
          `Attachment lookup failed for ${job.job_code}: ${attFetchErr.message}`
        );
        continue;
      }

      if (attachments && attachments.length > 0) {
        const byBucket = new Map<string, Array<{ id: string; path: string }>>();
        for (const att of attachments) {
          const bucket = att.storage_bucket || "repair-attachments";
          const list = byBucket.get(bucket) ?? [];
          list.push({ id: att.id, path: att.storage_path });
          byBucket.set(bucket, list);
        }

        let attachmentStepFailed = false;
        for (const [bucket, items] of byBucket.entries()) {
          const paths = items.map((i) => i.path);
          const { error: storageErr } = await admin.storage
            .from(bucket)
            .remove(paths);

          if (storageErr) {
            summary.errors.push(
              `Storage cleanup failed for ${job.job_code}: ${storageErr.message}`
            );
            attachmentStepFailed = true;
            break;
          }

          summary.deletedStorageFilesCount += paths.length;
          const { error: attUpdateErr } = await admin
            .from("attachments")
            .update({ is_deleted: true, deleted_at: nowIso })
            .in(
              "id",
              items.map((i) => i.id)
            );

          if (attUpdateErr) {
            summary.errors.push(
              `Attachment metadata cleanup failed for ${job.job_code}: ${attUpdateErr.message}`
            );
            attachmentStepFailed = true;
            break;
          }
        }

        if (attachmentStepFailed) {
          continue;
        }
      }

      // Step B: Revoke tracking tokens & clear PIN hashes
      const { error: tokenErr } = await admin
        .from("tracking_tokens")
        .update({
          is_revoked: true,
          revoked_at: nowIso,
          access_pin_hash: null,
          pin_failed_attempts: 0,
          pin_locked_until: null,
        })
        .eq("repair_job_id", job.id);

      if (tokenErr) {
        summary.errors.push(
          `Tracking token cleanup failed for ${job.job_code}: ${tokenErr.message}`
        );
        continue;
      }

      // Step C: Revoke customer verification sessions & clear hashes/phone
      const { error: sessionErr } = await admin
        .from("customer_verification_sessions")
        .update({
          revoked_at: nowIso,
          otp_hash: null,
          session_token_hash: null,
          phone: "REDACTED",
        })
        .eq("repair_job_id", job.id);

      if (sessionErr) {
        summary.errors.push(
          `Verification session cleanup failed for ${job.job_code}: ${sessionErr.message}`
        );
        continue;
      }

      // Step D: Redact customer-identifiable notes & contact fields across related tables
      const { error: estRespErr } = await admin
        .from("estimate_responses")
        .update({ customer_note: null })
        .eq("repair_job_id", job.id);

      if (estRespErr) {
        summary.errors.push(
          `Estimate response redaction failed for ${job.job_code}: ${estRespErr.message}`
        );
        continue;
      }

      const { error: notifContactErr } = await admin
        .from("notifications")
        .update({ recipient_contact: null })
        .eq("repair_job_id", job.id);

      if (notifContactErr) {
        summary.errors.push(
          `Notification contact redaction failed for ${job.job_code}: ${notifContactErr.message}`
        );
        continue;
      }

      const { error: notifEmailErr } = await admin
        .from("notifications")
        .update({
          title: "[Redacted after 15-day retention]",
          body: "[Redacted after 15-day retention]",
        })
        .eq("repair_job_id", job.id)
        .eq("channel", "email");

      if (notifEmailErr) {
        summary.errors.push(
          `Email notification redaction failed for ${job.job_code}: ${notifEmailErr.message}`
        );
        continue;
      }

      const { error: updatesRedactionErr } = await admin
        .from("repair_updates")
        .update({ message: "[Redacted after 15-day retention]" })
        .eq("repair_job_id", job.id)
        .eq("actor_role", "customer");

      if (updatesRedactionErr) {
        summary.errors.push(
          `Customer update redaction failed for ${job.job_code}: ${updatesRedactionErr.message}`
        );
        continue;
      }

      const { error: deviceErr } = await admin
        .from("devices")
        .update({ serial_or_imei: null, condition_notes: null })
        .eq("id", job.device_id);

      if (deviceErr) {
        summary.errors.push(
          `Device redaction failed for ${job.job_code}: ${deviceErr.message}`
        );
        continue;
      }

      // Step E: Anonymize customer if no other non-anonymized jobs remain (excluding this job)
      const { count: remainingJobs, error: remErr } = await admin
        .from("repair_jobs")
        .select("id", { count: "exact", head: true })
        .eq("customer_id", job.customer_id)
        .eq("is_anonymized", false)
        .neq("id", job.id);

      if (remErr) {
        summary.errors.push(
          `Customer job check failed for ${job.job_code}: ${remErr.message}`
        );
        continue;
      }

      if ((remainingJobs ?? 0) === 0) {
        const { error: custErr } = await admin
          .from("customers")
          .update({
            full_name: "Redacted Customer",
            phone: `REDACTED-${job.customer_id.slice(0, 8)}`,
            email: null,
            is_anonymized: true,
            anonymized_at: nowIso,
          })
          .eq("id", job.customer_id);

        if (custErr) {
          summary.errors.push(
            `Customer redaction failed for ${job.job_code}: ${custErr.message}`
          );
          continue;
        }
      }

      // Step F: Mark repair job anonymized only after all child redactions succeed
      const { error: jobUpdateErr } = await admin
        .from("repair_jobs")
        .update({
          is_anonymized: true,
          reported_problem: "[Redacted after 15-day retention]",
          diagnosis_summary: null,
          collection_instructions: null,
        })
        .eq("id", job.id);

      if (jobUpdateErr) {
        summary.errors.push(
          `Repair job anonymization failed for ${job.job_code}: ${jobUpdateErr.message}`
        );
        continue;
      }

      // Preserve non-identifying operational audit record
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
