import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/auth/session";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { createRepairSchema } from "@/lib/validations/schemas";
import { generateAccessPin, generateSecureToken, sha256Hex } from "@/lib/security/crypto";
import { dispatchNotification } from "@/lib/notifications/service";
import { normalizePhone } from "@/lib/utils";

export async function POST(request: Request) {
  const ctx = await getStaffContext();
  if (!ctx || ctx.role !== "owner") {
    return NextResponse.json(
      { error: "Only the shop Owner can register repairs." },
      { status: 403 }
    );
  }

  if (!isAdminClientConfigured()) {
    return NextResponse.json(
      { error: "Supabase service credentials are not configured." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const parsed = createRepairSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const admin = createAdminClient();
  const normalizedPhone = normalizePhone(data.customerPhone);

  // Verify assigned technician belongs to this shop and is active
  let assignedTechId: string | null = null;
  if (data.assignedTechnicianId) {
    const { data: techMember } = await admin
      .from("shop_members")
      .select("user_id")
      .eq("shop_id", ctx.shop.id)
      .eq("user_id", data.assignedTechnicianId)
      .eq("role", "technician")
      .eq("is_active", true)
      .single();

    if (!techMember) {
      return NextResponse.json(
        { error: "Selected technician is not active in this shop." },
        { status: 400 }
      );
    }
    assignedTechId = techMember.user_id;
  }

  // Upsert / reuse active customer by (shop_id, phone)
  const { data: existingCustomer } = await admin
    .from("customers")
    .select("*")
    .eq("shop_id", ctx.shop.id)
    .eq("phone", normalizedPhone)
    .eq("is_anonymized", false)
    .maybeSingle();

  let customerId = existingCustomer?.id;
  if (!customerId) {
    const { data: newCustomer, error: custError } = await admin
      .from("customers")
      .insert({
        shop_id: ctx.shop.id,
        full_name: data.customerName,
        phone: normalizedPhone,
        email: data.customerEmail || null,
      })
      .select("id")
      .single();

    if (custError || !newCustomer) {
      return NextResponse.json(
        { error: "Failed to save customer record." },
        { status: 500 }
      );
    }
    customerId = newCustomer.id;
  }

  // Create device
  const { data: device, error: devError } = await admin
    .from("devices")
    .insert({
      shop_id: ctx.shop.id,
      customer_id: customerId,
      category: data.deviceCategory,
      brand: data.deviceBrand,
      model: data.deviceModel,
      serial_or_imei: data.serialOrImei || null,
      condition_notes: data.conditionNotes || null,
      accessories_received: data.accessoriesReceived || null,
    })
    .select("id")
    .single();

  if (devError || !device) {
    return NextResponse.json(
      { error: "Failed to save device details." },
      { status: 500 }
    );
  }

  // Generate collision-safe job code
  const { data: jobCode, error: codeError } = await admin.rpc(
    "generate_next_job_code",
    { p_shop_id: ctx.shop.id }
  );

  if (codeError || !jobCode) {
    return NextResponse.json(
      { error: "Failed to generate unique repair job ID." },
      { status: 500 }
    );
  }

  const { data: job, error: jobError } = await admin
    .from("repair_jobs")
    .insert({
      shop_id: ctx.shop.id,
      job_code: jobCode,
      customer_id: customerId,
      device_id: device.id,
      assigned_technician_id: assignedTechId,
      created_by: ctx.userId,
      priority: data.priority,
      status: "received",
      reported_problem: data.reportedProblem,
      expected_completion_at: data.expectedCompletionAt
        ? new Date(data.expectedCompletionAt).toISOString()
        : null,
    })
    .select("*")
    .single();

  if (jobError || !job) {
    return NextResponse.json(
      { error: "Failed to create repair job." },
      { status: 500 }
    );
  }

  // Generate unpredictable tracking token and 6-digit access PIN BEFORE side-effect notifications
  const rawToken = generateSecureToken(24);
  const accessPin = generateAccessPin();
  const { error: tokenError } = await admin.from("tracking_tokens").insert({
    shop_id: ctx.shop.id,
    repair_job_id: job.id,
    token_hash: sha256Hex(rawToken),
    access_pin_hash: sha256Hex(accessPin),
  });

  if (tokenError) {
    const { error: jobRollbackErr } = await admin
      .from("repair_jobs")
      .delete()
      .eq("id", job.id);
    const { error: devRollbackErr } = jobRollbackErr
      ? { error: null }
      : await admin.from("devices").delete().eq("id", device.id);

    return NextResponse.json(
      {
        error:
          jobRollbackErr || devRollbackErr
            ? "Failed to generate tracking credentials and roll back intake record."
            : "Failed to generate customer tracking credentials.",
      },
      { status: 500 }
    );
  }

  if (assignedTechId) {
    await admin.from("job_assignments").insert({
      shop_id: ctx.shop.id,
      repair_job_id: job.id,
      technician_id: assignedTechId,
      assigned_by: ctx.userId,
      assignment_type: "initial",
      is_current: true,
    });

    await dispatchNotification({
      shopId: ctx.shop.id,
      repairJobId: job.id,
      recipientUserId: assignedTechId,
      channel: "in_app",
      eventType: "technician_assigned",
      title: `New repair assigned: ${job.job_code}`,
      body: `${data.deviceBrand} ${data.deviceModel} (${data.priority}) has been assigned to you.`,
    });
  }

  // Initial customer-visible timeline entry
  await admin.from("repair_updates").insert({
    shop_id: ctx.shop.id,
    repair_job_id: job.id,
    actor_id: ctx.userId,
    actor_role: "owner",
    from_status: null,
    to_status: "received",
    visibility: "customer",
    title: "Device received at service desk",
    message: `Logged ${data.deviceBrand} ${data.deviceModel} for inspection.`,
  });

  await admin.from("audit_logs").insert({
    shop_id: ctx.shop.id,
    repair_job_id: job.id,
    actor_id: ctx.userId,
    actor_role: "owner",
    action: "repair_registered",
    entity_type: "repair_job",
    entity_id: job.id,
    metadata: { job_code: job.job_code, priority: job.priority },
  });

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    request.headers.get("origin") ||
    "http://localhost:3000";

  return NextResponse.json(
    {
      ok: true,
      job,
      trackingUrl: `${appUrl}/track/${rawToken}`,
      accessPin,
      rawTrackingToken: rawToken,
    },
    { status: 201 }
  );
}
