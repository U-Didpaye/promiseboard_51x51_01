import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getVerifiedCustomerSession } from "@/lib/tracking/customer-session";
import { customerEstimateDecisionSchema } from "@/lib/validations/schemas";
import { dispatchNotification } from "@/lib/notifications/service";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { isRepairMutable } from "@/lib/domain/repair-rules";

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const session = await getVerifiedCustomerSession(token);
  if (!session) {
    return NextResponse.json(
      { error: "Verification required before responding to a quotation." },
      { status: 401 }
    );
  }

  const ip = getClientIp(request);
  const rate = checkRateLimit(
    `estimate-decision:${ip}:${session.sessionId}`,
    10,
    15 * 60 * 1000
  );
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Too many quotation responses. Please wait ${rate.retryAfterSeconds}s before trying again.`,
      },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const parsed = customerEstimateDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid decision payload" },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: job } = await admin
    .from("repair_jobs")
    .select("id, job_code, status, is_anonymized, assigned_technician_id")
    .eq("id", session.repairJobId)
    .single();

  if (!job || !isRepairMutable(job)) {
    return NextResponse.json(
      { error: "This repair is closed and no longer accepts quotation responses." },
      { status: 400 }
    );
  }

  const { data: estimate } = await admin
    .from("estimates")
    .select("*")
    .eq("id", parsed.data.estimateId)
    .eq("repair_job_id", session.repairJobId)
    .eq("shop_id", session.shopId)
    .single();

  if (!estimate) {
    return NextResponse.json({ error: "Quotation not found" }, { status: 404 });
  }

  if (!["published", "awaiting_customer_decision"].includes(estimate.status)) {
    return NextResponse.json(
      { error: "This quotation version is no longer awaiting a decision." },
      { status: 400 }
    );
  }

  await admin.from("estimate_responses").insert({
    shop_id: session.shopId,
    estimate_id: estimate.id,
    repair_job_id: session.repairJobId,
    decision: parsed.data.decision,
    customer_note: parsed.data.customerNote || null,
    verification_session_id: session.sessionId,
  });

  const newEstStatus =
    parsed.data.decision === "approved"
      ? "approved"
      : parsed.data.decision === "rejected"
        ? "rejected"
        : "awaiting_customer_decision";

  await admin
    .from("estimates")
    .update({ status: newEstStatus })
    .eq("id", estimate.id);

  let nextJobStatus = job.status;
  if (
    parsed.data.decision === "approved" &&
    job.status === "awaiting_customer_approval"
  ) {
    nextJobStatus = "repair_in_progress";
    await admin
      .from("repair_jobs")
      .update({ status: nextJobStatus })
      .eq("id", job.id);
  }

  const decisionLabel =
    parsed.data.decision === "approved"
      ? "approved"
      : parsed.data.decision === "rejected"
        ? "rejected"
        : "requested clarification on";

  await admin.from("repair_updates").insert({
    shop_id: session.shopId,
    repair_job_id: job.id,
    actor_role: "customer",
    from_status: job.status,
    to_status: nextJobStatus,
    visibility: "customer",
    title: `Customer ${decisionLabel} Quotation v${estimate.version_number}`,
    message: parsed.data.customerNote || null,
  });

  const { data: owners } = await admin
    .from("shop_members")
    .select("user_id")
    .eq("shop_id", session.shopId)
    .eq("role", "owner")
    .eq("is_active", true);

  const recipients = new Set<string>(
    (owners ?? []).map((o) => o.user_id as string)
  );
  if (job.assigned_technician_id) {
    recipients.add(job.assigned_technician_id);
  }

  for (const userId of recipients) {
    await dispatchNotification({
      shopId: session.shopId,
      repairJobId: job.id,
      recipientUserId: userId,
      channel: "in_app",
      eventType: `quotation_${parsed.data.decision}`,
      title: `${job.job_code}: Customer ${decisionLabel} Quotation v${estimate.version_number}`,
      body: parsed.data.customerNote || `Customer ${decisionLabel} the quotation.`,
    });
  }

  await admin.from("audit_logs").insert({
    shop_id: session.shopId,
    repair_job_id: session.repairJobId,
    actor_role: "customer",
    action: `quotation_${parsed.data.decision}`,
    entity_type: "estimate",
    entity_id: estimate.id,
    metadata: { version: estimate.version_number },
  });

  return NextResponse.json({ ok: true, status: newEstStatus });
}
