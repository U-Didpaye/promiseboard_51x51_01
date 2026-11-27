import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { shopSettingsSchema } from "@/lib/validations/schemas";
import { normalizePhone } from "@/lib/utils";

export async function PATCH(request: Request) {
  const ctx = await getStaffContext();
  if (!ctx || ctx.role !== "owner") {
    return NextResponse.json({ error: "Owner authorization required" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const parsed = shopSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data: shop, error } = await supabase
    .from("shops")
    .update({
      name: parsed.data.name,
      contact_phone: normalizePhone(parsed.data.contactPhone),
      contact_email: parsed.data.contactEmail || null,
      address: parsed.data.address || null,
      job_prefix: parsed.data.jobPrefix,
    })
    .eq("id", ctx.shop.id)
    .select("*")
    .single();

  if (error || !shop) {
    return NextResponse.json(
      { error: "Failed to update shop settings" },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, shop });
}
