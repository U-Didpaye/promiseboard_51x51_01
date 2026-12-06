import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  MAX_ATTACHMENT_SIZE_BYTES,
} from "@/lib/constants";
import { generateSecureToken } from "@/lib/security/crypto";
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
      { error: "Cannot upload attachments to a closed or anonymized repair." },
      { status: 400 }
    );
  }

  const formData = await request.formData();
  const file = formData.get("file");
  const category = (formData.get("category") as string) || "progress";
  const visibility = (formData.get("visibility") as string) || "internal";

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "File is required" }, { status: 400 });
  }

  if (
    !ALLOWED_ATTACHMENT_MIME_TYPES.includes(
      file.type as (typeof ALLOWED_ATTACHMENT_MIME_TYPES)[number]
    )
  ) {
    return NextResponse.json(
      { error: "Only JPEG, PNG, WebP, or PDF files are allowed." },
      { status: 400 }
    );
  }

  if (file.size <= 0 || file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    return NextResponse.json(
      { error: "File size must be between 1 byte and 5 MB." },
      { status: 400 }
    );
  }

  const safeExt = file.name.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "") || "bin";
  const storagePath = `${ctx.shop.id}/${job.id}/${generateSecureToken(12)}.${safeExt}`;

  const buffer = Buffer.from(await file.arrayBuffer());
  const { error: uploadError } = await admin.storage
    .from("repair-attachments")
    .upload(storagePath, buffer, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    return NextResponse.json(
      { error: "Failed to upload file to storage." },
      { status: 500 }
    );
  }

  const { data: attachment, error: dbError } = await admin
    .from("attachments")
    .insert({
      shop_id: ctx.shop.id,
      repair_job_id: job.id,
      uploaded_by: ctx.userId,
      category: ["intake", "progress", "document", "receipt"].includes(category)
        ? category
        : "progress",
      visibility: visibility === "customer" ? "customer" : "internal",
      storage_bucket: "repair-attachments",
      storage_path: storagePath,
      file_name: file.name.slice(0, 180),
      mime_type: file.type,
      size_bytes: file.size,
    })
    .select("*")
    .single();

  if (dbError || !attachment) {
    await admin.storage.from("repair-attachments").remove([storagePath]);
    return NextResponse.json(
      { error: "Failed to save attachment metadata." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, attachment }, { status: 201 });
}
