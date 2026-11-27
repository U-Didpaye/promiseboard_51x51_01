import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { transferRequestSchema } from "@/lib/validations/schemas";
import { isSpecializationCompatible, isTerminalStatus } from "@/lib/domain/repair-rules";
import { dispatchNotification } from "@/lib/notifications/service";
import type { DeviceCategory, RepairStatus, Specialization } from "@/lib/constants";

export async function POST(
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

  const parsed = transferRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: job } = await admin
    .from("repair_jobs")
    .select("*, devices(category)")
    .eq("id", id)
    .eq("shop_id", ctx.shop.id)
    .single();

  if (!job) {
    return NextResponse.json({ error: "Repair job not found" }, { status: 404 });
  }

  if (isTerminalStatus(job.status as RepairStatus)) {
    return NextResponse.json(
      { error: "Delivered or cancelled jobs cannot be transferred." },
      { status: 400 }
    );
  }

  if (!job.assigned_technician_id) {
    return NextResponse.json(
      { error: "Job has no assigned technician to transfer from." },
      { status: 400 }
    );
  }

  if (
    ctx.role === "technician" &&
    job.assigned_technician_id !== ctx.userId
  ) {
    return NextResponse.json(
      { error: "You can only request a transfer for your own assigned job." },
      { status: 403 }
    );
  }

  if (parsed.data.toTechnicianId === job.assigned_technician_id) {
    return NextResponse.json(
      { error: "Recipient technician is already assigned to this job." },
      { status: 400 }
    );
  }

  const { data: recipient } = await admin
    .from("shop_members")
    .select("user_id, specialization, is_active, role")
    .eq("shop_id", ctx.shop.id)
    .eq("user_id", parsed.data.toTechnicianId)
    .eq("role", "technician")
    .single();

  if (!recipient || !recipient.is_active) {
    return NextResponse.json(
      { error: "Recipient technician is inactive or not in this shop." },
      { status: 400 }
    );
  }

  const deviceCategory = (job.devices as { category: DeviceCategory } | null)?.category;
  if (
    deviceCategory &&
    ctx.role !== "owner" &&
    !isSpecializationCompatible(recipient.specialization as Specialization, deviceCategory)
  ) {
    return NextResponse.json(
      {
        error: `Recipient specialization (${recipient.specialization}) is not compatible with ${deviceCategory}. Ask the Owner to override if needed.`,
      },
      { status: 400 }
    );
  }

  const { data: existingPending } = await admin
    .from("job_transfer_requests")
    .select("id")
    .eq("repair_job_id", job.id)
    .eq("status", "pending")
    .maybeSingle();

  if (existingPending) {
    return NextResponse.json(
      { error: "A pending transfer request already exists for this job." },
      { status: 409 }
    );
  }

  // Insert transfer request WITHOUT changing repair_jobs.assigned_technician_id
  const { data: transferReq, error: insertError } = await admin
    .from("job_transfer_requests")
    .insert({
      shop_id: ctx.shop.id,
      repair_job_id: job.id,
      from_technician_id: job.assigned_technician_id,
      to_technician_id: parsed.data.toTechnicianId,
      requested_by: ctx.userId,
      reason: parsed.data.reason,
      status: "pending",
    })
    .select("*")
    .single();

  if (insertError || !transferReq) {
    return NextResponse.json(
      { error: "Failed to create transfer request." },
      { status: 500 }
    );
  }

  await dispatchNotification({
    shopId: ctx.shop.id,
    repairJobId: job.id,
    recipientUserId: parsed.data.toTechnicianId,
    channel: "in_app",
    eventType: "transfer_requested",
    title: `Transfer request for ${job.job_code}`,
    body: `${ctx.profile.full_name} requested to transfer ${job.job_code} to you. Reason: ${parsed.data.reason}`,
  });

  await admin.from("audit_logs").insert({
    shop_id: ctx.shop.id,
    repair_job_id: job.id,
    actor_id: ctx.userId,
    actor_role: ctx.role,
    action: "transfer_requested",
    entity_type: "job_transfer_request",
    entity_id: transferReq.id,
    metadata: {
      to_technician_id: parsed.data.toTechnicianId,
      reason: parsed.data.reason,
    },
  });

  return NextResponse.json({ ok: true, transfer: transferReq }, { status: 201 });
}
