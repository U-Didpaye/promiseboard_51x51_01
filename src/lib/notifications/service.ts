import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { sendEmailMessage, sendSmsMessage } from "@/lib/notifications/providers";

export interface DispatchNotificationInput {
  shopId: string;
  repairJobId?: string | null;
  recipientUserId?: string | null;
  recipientContact?: string | null;
  channel: "in_app" | "sms" | "email";
  eventType: string;
  title: string;
  body: string;
}

export async function dispatchNotification(input: DispatchNotificationInput) {
  if (!isAdminClientConfigured()) {
    return { ok: false, status: "unconfigured" as const };
  }

  const admin = createAdminClient();

  if (input.channel === "in_app") {
    const { error } = await admin.from("notifications").insert({
      shop_id: input.shopId,
      repair_job_id: input.repairJobId ?? null,
      recipient_user_id: input.recipientUserId ?? null,
      recipient_contact: null,
      channel: "in_app",
      event_type: input.eventType,
      title: input.title,
      body: input.body,
      status: "unread",
    });

    return { ok: !error, status: error ? ("failed" as const) : ("sent" as const) };
  }

  if (input.channel === "sms" && input.recipientContact) {
    const result = await sendSmsMessage(input.recipientContact, input.body);
    await admin.from("notifications").insert({
      shop_id: input.shopId,
      repair_job_id: input.repairJobId ?? null,
      recipient_user_id: input.recipientUserId ?? null,
      recipient_contact: input.recipientContact,
      channel: "sms",
      event_type: input.eventType,
      title: input.title,
      body: input.body,
      status: result.status,
      provider_ref: result.providerRef ?? null,
      error_message: result.error ?? null,
    });
    return result;
  }

  if (input.channel === "email" && input.recipientContact) {
    const result = await sendEmailMessage(
      input.recipientContact,
      input.title,
      `<p>${input.body.replace(/\n/g, "<br/>")}</p>`
    );
    await admin.from("notifications").insert({
      shop_id: input.shopId,
      repair_job_id: input.repairJobId ?? null,
      recipient_user_id: input.recipientUserId ?? null,
      recipient_contact: input.recipientContact,
      channel: "email",
      event_type: input.eventType,
      title: input.title,
      body: input.body,
      status: result.status,
      provider_ref: result.providerRef ?? null,
      error_message: result.error ?? null,
    });
    return result;
  }

  return { ok: false, status: "failed" as const };
}
