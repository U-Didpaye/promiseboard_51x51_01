import { NextResponse } from "next/server";
import { z } from "zod";
import { getStaffContext } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { dispatchNotification } from "@/lib/notifications/service";

const resolveSchema = z.object({
  action: z.enum([
    "accept",
    "reject",
    "cancel",
    "override_approve",
    "override_reject",
  ]),
  responseNote: z.string().trim().max(500).optional().or(z.literal("")),
});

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

  const parsed = resolveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid transfer action" }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: reqRow } = await admin
    .from("job_transfer_requests")
    .select("*")
    .eq("id", id)
    .eq("shop_id", ctx.shop.id)
    .single();

  if (!reqRow) {
    return NextResponse.json(
      { error: "Transfer request not found" },
      { status: 404 }
    );
  }

  const { data: result, error: rpcError } = await admin.rpc(
    "resolve_job_transfer",
    {
      p_transfer_id: id,
      p_actor_id: ctx.userId,
      p_action: parsed.data.action,
      p_response_note: parsed.data.responseNote || null,
    }
  );

  if (rpcError) {
    return NextResponse.json(
      { error: rpcError.message || "Could not resolve transfer request" },
      { status: 400 }
    );
  }

  await dispatchNotification({
    shopId: ctx.shop.id,
    repairJobId: reqRow.repair_job_id,
    recipientUserId: reqRow.from_technician_id,
    channel: "in_app",
    eventType: `transfer_${parsed.data.action}`,
    title: `Transfer update (${parsed.data.action.replace("_", " ")})`,
    body: parsed.data.responseNote || `Transfer request was ${parsed.data.action.replace("_", " ")}.`,
  });

  return NextResponse.json({ ok: true, result });
}
