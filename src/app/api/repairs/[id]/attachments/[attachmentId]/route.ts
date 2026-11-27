import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; attachmentId: string }> }
) {
  const ctx = await getStaffContext();
  if (!ctx) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { id, attachmentId } = await context.params;
  const admin = createAdminClient();

  const { data: job } = await admin
    .from("repair_jobs")
    .select("id, shop_id, assigned_technician_id")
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
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data: attachment } = await admin
    .from("attachments")
    .select("*")
    .eq("id", attachmentId)
    .eq("repair_job_id", job.id)
    .eq("is_deleted", false)
    .single();

  if (!attachment) {
    return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
  }

  const { data: signed, error } = await admin.storage
    .from(attachment.storage_bucket)
    .createSignedUrl(attachment.storage_path, 120);

  if (error || !signed?.signedUrl) {
    return NextResponse.json(
      { error: "Could not generate download link" },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, url: signed.signedUrl });
}
