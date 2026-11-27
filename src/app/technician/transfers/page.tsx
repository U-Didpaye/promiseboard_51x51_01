import { requireStaffRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  TransfersList,
  type TransferViewItem,
} from "@/components/repairs/transfers-list";
import type { TransferStatus } from "@/lib/constants";

export default async function TechnicianTransfersPage() {
  const ctx = await requireStaffRole("technician");
  const supabase = await createClient();

  const [{ data: rows }, { data: profiles }] = await Promise.all([
    supabase
      .from("job_transfer_requests")
      .select("*, repair_jobs(job_code)")
      .eq("shop_id", ctx.shop.id)
      .or(
        `from_technician_id.eq.${ctx.userId},to_technician_id.eq.${ctx.userId}`
      )
      .order("requested_at", { ascending: false }),
    supabase.from("profiles").select("id, full_name"),
  ]);

  const nameMap = new Map<string, string>(
    (profiles ?? []).map((p) => [p.id as string, p.full_name as string])
  );

  const transfers: TransferViewItem[] = (rows ?? []).map((r) => ({
    id: r.id,
    repairJobId: r.repair_job_id,
    jobCode:
      (r.repair_jobs as unknown as { job_code?: string } | null)?.job_code ||
      "Job",
    fromTechId: r.from_technician_id,
    fromTechName: nameMap.get(r.from_technician_id) || "Technician",
    toTechId: r.to_technician_id,
    toTechName: nameMap.get(r.to_technician_id) || "Technician",
    requestedBy: r.requested_by,
    reason: r.reason,
    status: r.status as TransferStatus,
    responseNote: r.response_note,
    isOwnerOverride: r.is_owner_override,
    requestedAt: r.requested_at,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Transfer Requests
        </h1>
        <p className="text-sm text-pb-muted">
          Accept or reject incoming handovers, or cancel your pending outgoing
          requests.
        </p>
      </div>
      <TransfersList
        transfers={transfers}
        currentUserId={ctx.userId}
        role="technician"
      />
    </div>
  );
}
