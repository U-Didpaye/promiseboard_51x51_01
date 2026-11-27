import { NextResponse } from "next/server";
import { z } from "zod";
import { getStaffContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { SPECIALIZATIONS } from "@/lib/constants";

const updateTechSchema = z.object({
  is_active: z.boolean().optional(),
  specialization: z.enum(SPECIALIZATIONS).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getStaffContext();
  if (!ctx || ctx.role !== "owner") {
    return NextResponse.json({ error: "Owner authorization required" }, { status: 403 });
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const parsed = updateTechSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update fields" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from("shop_members")
    .update(parsed.data)
    .eq("id", id)
    .eq("shop_id", ctx.shop.id)
    .eq("role", "technician")
    .select("*")
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: "Technician membership not found" },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true, member: updated });
}
