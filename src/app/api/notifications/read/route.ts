import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function PATCH(request: Request) {
  const ctx = await getStaffContext();
  if (!ctx) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  let notificationId: string | undefined;
  try {
    const body = (await request.json()) as { id?: string };
    notificationId = body.id;
  } catch {
    // Mark all read if no body
  }

  const supabase = await createClient();
  const nowIso = new Date().toISOString();

  let query = supabase
    .from("notifications")
    .update({ status: "read", read_at: nowIso })
    .eq("shop_id", ctx.shop.id)
    .eq("channel", "in_app")
    .eq("status", "unread");

  if (notificationId) {
    query = query.eq("id", notificationId);
  } else if (ctx.role === "technician") {
    query = query.eq("recipient_user_id", ctx.userId);
  }

  await query;
  return NextResponse.json({ ok: true });
}
