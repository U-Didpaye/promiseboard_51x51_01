import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { dispatchNotification } from "@/lib/notifications/service";
import { isRepairMutable } from "@/lib/domain/repair-rules";
import { formatINRFromPaise } from "@/lib/utils";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getStaffContext();
  if (!ctx || ctx.role !== "owner") {
    return NextResponse.json(
      { error: "Only the Owner can publish quotations." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const admin = createAdminClient();

  const { data: estimate } = await admin
    .from("estimates")
    .select("*")
    .eq("id", id)
    .eq("shop_id", ctx.shop.id)
    .single();

  if (!estimate) {
    return NextResponse.json({ error: "Estimate not found" }, { status: 404 });
  }

  if (!["draft", "pending_owner_review"].includes(estimate.status)) {
    return NextResponse.json(
      { error: `Estimate in status "${estimate.status}" cannot be published.` },
      { status: 400 }
    );
  }

  const { data: job } = await admin
    .from("repair_jobs")
    .select(
      "id, status, is_anonymized, job_code, assigned_technician_id, customers(email, full_name)"
    )
    .eq("id", estimate.repair_job_id)
    .eq("shop_id", ctx.shop.id)
    .single();

  if (!job) {
    return NextResponse.json({ error: "Repair job not found" }, { status: 404 });
  }

  if (!isRepairMutable(job)) {
    return NextResponse.json(
      { error: "Cannot publish quotation for a closed or anonymized repair." },
      { status: 400 }
    );
  }

  // Supersede any prior active customer-facing estimates for this repair
  await admin
    .from("estimates")
    .update({ status: "superseded" })
    .eq("repair_job_id", estimate.repair_job_id)
    .in("status", [
      "published",
      "awaiting_customer_decision",
      "approved",
      "rejected",
    ])
    .neq("id", estimate.id);

  const nowIso = new Date().toISOString();
  const { data: published, error: pubError } = await admin
    .from("estimates")
    .update({
      status: "awaiting_customer_decision",
      reviewed_by: ctx.userId,
      published_at: nowIso,
    })
    .eq("id", estimate.id)
    .select("*")
    .single();

  if (pubError || !published) {
    return NextResponse.json(
      { error: "Failed to publish quotation" },
      { status: 500 }
    );
  }

  await admin
    .from("repair_jobs")
    .update({ status: "awaiting_customer_approval" })
    .eq("id", job.id);

  await admin.from("repair_updates").insert({
    shop_id: ctx.shop.id,
    repair_job_id: job.id,
    actor_id: ctx.userId,
    actor_role: "owner",
    from_status: job.status,
    to_status: "awaiting_customer_approval",
    visibility: "customer",
    title: `Quotation v${estimate.version_number} published (${formatINRFromPaise(estimate.total_paise)})`,
    message:
      "Please review and approve or reject the quotation on your tracking page.",
  });

  const customer = job.customers as unknown as { email?: string | null } | null;
  if (customer?.email) {
    await dispatchNotification({
      shopId: ctx.shop.id,
      repairJobId: job.id,
      recipientContact: customer.email,
      channel: "email",
      eventType: "quotation_published",
      title: `Quotation v${estimate.version_number} ready for ${job.job_code}`,
      body: `${ctx.shop.name}: Quotation v${estimate.version_number} (${formatINRFromPaise(estimate.total_paise)}) is ready for your review on PromiseBoard.`,
    });
  }

  await admin.from("audit_logs").insert({
    shop_id: ctx.shop.id,
    repair_job_id: estimate.repair_job_id,
    actor_id: ctx.userId,
    actor_role: "owner",
    action: "quotation_published",
    entity_type: "estimate",
    entity_id: estimate.id,
    metadata: {
      version: estimate.version_number,
      total_paise: estimate.total_paise,
    },
  });

  return NextResponse.json({ ok: true, estimate: published });
}
