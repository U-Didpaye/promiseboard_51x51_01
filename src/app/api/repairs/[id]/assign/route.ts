import { NextResponse } from "next/server";
import { z } from "zod";
import { getStaffContext } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { dispatchNotification } from "@/lib/notifications/service";

const assignSchema = z.object({
  technicianId: z.string().uuid("Select a valid technician"),
  note: z.string().trim().max(300).optional().or(z.literal("")),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getStaffContext();
  if (!ctx || ctx.role !== "owner") {
    return NextResponse.json(
      { error: "Only the Owner can assign technicians." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const parsed = assignSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: job } = await admin
    .from("repair_jobs")
    .select("*")
    .eq("id", id)
    .eq("shop_id", ctx.shop.id)
    .single();

  if (!job) {
    return NextResponse.json({ error: "Repair job not found" }, { status: 404 });
  }

  if (job.status === "delivered" || job.status === "cancelled") {
    return NextResponse.json(
      { error: "Closed repairs cannot be reassigned." },
      { status: 400 }
    );
  }

  const { data: tech } = await admin
    .from("shop_members")
    .select("user_id")
    .eq("shop_id", ctx.shop.id)
    .eq("user_id", parsed.data.technicianId)
    .eq("role", "technician")
    .eq("is_active", true)
    .single();

  if (!tech) {
    return NextResponse.json(
      { error: "Technician is inactive or does not belong to this shop." },
      { status: 400 }
    );
  }

  await admin
    .from("job_assignments")
    .update({ is_current: false, unassigned_at: new Date().toISOString() })
    .eq("repair_job_id", job.id)
    .eq("is_current", true);

  await admin.from("job_assignments").insert({
    shop_id: ctx.shop.id,
    repair_job_id: job.id,
    technician_id: parsed.data.technicianId,
    assigned_by: ctx.userId,
    assignment_type: job.assigned_technician_id ? "reassignment" : "initial",
    note: parsed.data.note || null,
    is_current: true,
  });

  await admin
    .from("repair_jobs")
    .update({ assigned_technician_id: parsed.data.technicianId })
    .eq("id", job.id);

  await admin.from("repair_updates").insert({
    shop_id: ctx.shop.id,
    repair_job_id: job.id,
    actor_id: ctx.userId,
    actor_role: "owner",
    visibility: "internal",
    title: "Technician assignment updated",
    message: parsed.data.note || "Owner updated the assigned technician.",
  });

  await admin.from("audit_logs").insert({
    shop_id: ctx.shop.id,
    repair_job_id: job.id,
    actor_id: ctx.userId,
    actor_role: "owner",
    action: "technician_assigned",
    entity_type: "repair_job",
    entity_id: job.id,
    metadata: { technician_id: parsed.data.technicianId },
  });

  await dispatchNotification({
    shopId: ctx.shop.id,
    repairJobId: job.id,
    recipientUserId: parsed.data.technicianId,
    channel: "in_app",
    eventType: "technician_assigned",
    title: `Assigned to ${job.job_code}`,
    body: `You have been assigned to repair job ${job.job_code}.`,
  });

  return NextResponse.json({ ok: true });
}
