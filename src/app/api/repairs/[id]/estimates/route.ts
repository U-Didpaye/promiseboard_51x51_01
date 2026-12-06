import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createEstimateSchema } from "@/lib/validations/schemas";
import { computeEstimateTotals, isRepairMutable } from "@/lib/domain/repair-rules";
import { dispatchNotification } from "@/lib/notifications/service";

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

  const parsed = createEstimateSchema.safeParse(body);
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

  if (
    ctx.role === "technician" &&
    job.assigned_technician_id !== ctx.userId
  ) {
    return NextResponse.json(
      { error: "You are not assigned to this repair job." },
      { status: 403 }
    );
  }

  if (!isRepairMutable(job)) {
    return NextResponse.json(
      { error: "Cannot create an estimate for a closed or anonymized repair." },
      { status: 400 }
    );
  }

  const { data: latestEst } = await admin
    .from("estimates")
    .select("version_number")
    .eq("repair_job_id", job.id)
    .order("version_number", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextVersion = (latestEst?.version_number ?? 0) + 1;

  const normalizedItems = parsed.data.items.map((item) => {
    const unitPricePaise = Math.round(item.unit_price_rupees * 100);
    return {
      item_type: item.item_type,
      description: item.description,
      quantity: item.quantity,
      unit_price_paise: unitPricePaise,
      total_paise: unitPricePaise * item.quantity,
    };
  });

  const totals = computeEstimateTotals(normalizedItems);
  const initialStatus = parsed.data.submitForReview
    ? "pending_owner_review"
    : "draft";

  const { data: estimate, error: estError } = await admin
    .from("estimates")
    .insert({
      shop_id: ctx.shop.id,
      repair_job_id: job.id,
      version_number: nextVersion,
      status: initialStatus,
      diagnosis_notes: parsed.data.diagnosisNotes,
      suggested_work: parsed.data.suggestedWork,
      labour_paise: totals.labour_paise,
      parts_paise: totals.parts_paise,
      additional_paise: totals.additional_paise,
      total_paise: totals.total_paise,
      currency: "INR",
      notes: parsed.data.notes || null,
      created_by: ctx.userId,
    })
    .select("*")
    .single();

  if (estError || !estimate) {
    return NextResponse.json(
      { error: "Failed to save estimate" },
      { status: 500 }
    );
  }

  await admin.from("estimate_items").insert(
    normalizedItems.map((item) => ({
      estimate_id: estimate.id,
      ...item,
    }))
  );

  await admin
    .from("repair_jobs")
    .update({ diagnosis_summary: parsed.data.diagnosisNotes })
    .eq("id", job.id);

  await admin.from("audit_logs").insert({
    shop_id: ctx.shop.id,
    repair_job_id: job.id,
    actor_id: ctx.userId,
    actor_role: ctx.role,
    action: "estimate_created",
    entity_type: "estimate",
    entity_id: estimate.id,
    metadata: { version: nextVersion, total_paise: totals.total_paise },
  });

  if (initialStatus === "pending_owner_review") {
    const { data: owners } = await admin
      .from("shop_members")
      .select("user_id")
      .eq("shop_id", ctx.shop.id)
      .eq("role", "owner")
      .eq("is_active", true);

    for (const owner of owners ?? []) {
      await dispatchNotification({
        shopId: ctx.shop.id,
        repairJobId: job.id,
        recipientUserId: owner.user_id,
        channel: "in_app",
        eventType: "estimate_submitted",
        title: `Estimate v${nextVersion} submitted for ${job.job_code}`,
        body: `${ctx.profile.full_name} submitted an estimate for review.`,
      });
    }
  }

  return NextResponse.json({ ok: true, estimate }, { status: 201 });
}
