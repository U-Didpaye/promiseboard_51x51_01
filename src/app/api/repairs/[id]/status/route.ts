import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { updateRepairStatusSchema } from "@/lib/validations/schemas";
import { canRoleTransitionStatus } from "@/lib/domain/repair-rules";
import { REPAIR_STATUS_LABELS, type RepairStatus } from "@/lib/constants";
import { dispatchNotification } from "@/lib/notifications/service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getStaffContext();
  if (!ctx) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const parsed = updateRepairStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: job } = await admin
    .from("repair_jobs")
    .select("*, customers(full_name, phone, email)")
    .eq("id", id)
    .eq("shop_id", ctx.shop.id)
    .single();

  if (!job) {
    return NextResponse.json({ error: "Repair job not found" }, { status: 404 });
  }

  if (
    ctx.role === "technician" &&
    job.assigned_technician_id !== ctx.userId
  ) {
    return NextResponse.json(
      { error: "You are not assigned to this repair job." },
      { status: 403 }
    );
  }

  const check = canRoleTransitionStatus(
    ctx.role,
    job.status as RepairStatus,
    parsed.data.toStatus
  );

  if (!check.allowed) {
    return NextResponse.json({ error: check.reason }, { status: 400 });
  }

  const updatePayload: Record<string, unknown> = {
    status: parsed.data.toStatus,
  };
  if (parsed.data.collectionInstructions !== undefined) {
    updatePayload.collection_instructions = parsed.data.collectionInstructions || null;
  }

  const { data: updatedJob, error: updateError } = await admin
    .from("repair_jobs")
    .update(updatePayload)
    .eq("id", job.id)
    .select("*")
    .single();

  if (updateError || !updatedJob) {
    return NextResponse.json(
      { error: "Failed to update repair status" },
      { status: 500 }
    );
  }

  await admin.from("repair_updates").insert({
    shop_id: ctx.shop.id,
    repair_job_id: job.id,
    actor_id: ctx.userId,
    actor_role: ctx.role,
    from_status: job.status,
    to_status: parsed.data.toStatus,
    visibility: parsed.data.visibility,
    title: `Status updated to ${REPAIR_STATUS_LABELS[parsed.data.toStatus]}`,
    message: parsed.data.note || null,
  });

  await admin.from("audit_logs").insert({
    shop_id: ctx.shop.id,
    repair_job_id: job.id,
    actor_id: ctx.userId,
    actor_role: ctx.role,
    action: "repair_status_updated",
    entity_type: "repair_job",
    entity_id: job.id,
    metadata: { from: job.status, to: parsed.data.toStatus },
  });

  if (parsed.data.toStatus === "ready_for_collection") {
    const customer = job.customers as { email?: string | null } | null;
    if (customer?.email) {
      await dispatchNotification({
        shopId: ctx.shop.id,
        repairJobId: job.id,
        recipientContact: customer.email,
        channel: "email",
        eventType: "ready_for_collection",
        title: `Repair ${job.job_code} is ready for collection`,
        body: `Good news from ${ctx.shop.name}: your repair (${job.job_code}) is ready for collection.`,
      });
    }
  }

  return NextResponse.json({ ok: true, job: updatedJob });
}
