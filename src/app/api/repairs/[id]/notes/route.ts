import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { addRepairNoteSchema } from "@/lib/validations/schemas";
import { isRepairMutable } from "@/lib/domain/repair-rules";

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

  const parsed = addRepairNoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: job } = await admin
    .from("repair_jobs")
    .select("id, shop_id, assigned_technician_id, status, is_anonymized")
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
      { error: "Cannot add notes to a closed or anonymized repair." },
      { status: 400 }
    );
  }

  const { data: update, error } = await admin
    .from("repair_updates")
    .insert({
      shop_id: ctx.shop.id,
      repair_job_id: job.id,
      actor_id: ctx.userId,
      actor_role: ctx.role,
      visibility: parsed.data.visibility,
      title: parsed.data.title,
      message: parsed.data.message,
    })
    .select("*")
    .single();

  if (error || !update) {
    return NextResponse.json({ error: "Failed to save note" }, { status: 500 });
  }

  return NextResponse.json({ ok: true, update }, { status: 201 });
}
