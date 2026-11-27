import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Smartphone } from "lucide-react";
import { requireStaffRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  PriorityBadge,
  RepairStatusBadge,
} from "@/components/shared/status-badge";
import { RepairTimeline } from "@/components/repairs/repair-timeline";
import { RepairActionsPanel } from "@/components/repairs/repair-actions-panel";
import {
  DEVICE_CATEGORY_LABELS,
  type DeviceCategory,
  type RepairPriority,
  type RepairStatus,
} from "@/lib/constants";
import { formatDate } from "@/lib/utils";
import type { Attachment, Estimate, RepairUpdate } from "@/types/database";

export default async function TechnicianJobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireStaffRole("technician");
  const { id } = await params;
  const supabase = await createClient();

  // Enforce strict assigned_technician_id check in addition to RLS
  const { data: job } = await supabase
    .from("repair_jobs")
    .select("*, devices(*)")
    .eq("id", id)
    .eq("shop_id", ctx.shop.id)
    .eq("assigned_technician_id", ctx.userId)
    .single();

  if (!job) notFound();

  const [
    { data: updates },
    { data: estimates },
    { data: attachments },
    { data: techRows },
    { data: pendingTransfer },
  ] = await Promise.all([
    supabase
      .from("repair_updates")
      .select("*")
      .eq("repair_job_id", job.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("estimates")
      .select("*")
      .eq("repair_job_id", job.id)
      .order("version_number", { ascending: false }),
    supabase
      .from("attachments")
      .select("*")
      .eq("repair_job_id", job.id)
      .eq("is_deleted", false)
      .order("created_at", { ascending: false }),
    supabase
      .from("shop_members")
      .select("user_id, specialization, profiles(full_name)")
      .eq("shop_id", ctx.shop.id)
      .eq("role", "technician")
      .eq("is_active", true),
    supabase
      .from("job_transfer_requests")
      .select("id")
      .eq("repair_job_id", job.id)
      .eq("status", "pending")
      .maybeSingle(),
  ]);

  const device = job.devices as unknown as {
    category: DeviceCategory;
    brand: string;
    model: string;
    serial_or_imei: string | null;
    condition_notes: string | null;
    accessories_received: string | null;
  } | null;

  const technicians = (techRows ?? []).map((t) => ({
    userId: t.user_id,
    name:
      (t.profiles as unknown as { full_name?: string } | null)?.full_name ||
      "Technician",
    specialization: t.specialization,
  }));

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link
          href="/technician/jobs"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-pb-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          My Assigned Jobs
        </Link>
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-mono text-2xl font-semibold text-pb-text">
            {job.job_code}
          </h1>
          <RepairStatusBadge status={job.status as RepairStatus} />
          <PriorityBadge priority={job.priority as RepairPriority} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-pb-primary" />
                Device &amp; Intake Notes
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <p className="font-semibold">
                  {device?.brand} {device?.model} (
                  {device ? DEVICE_CATEGORY_LABELS[device.category] : ""})
                </p>
                {device?.serial_or_imei ? (
                  <p className="text-xs font-mono text-pb-muted">
                    Serial/IMEI: {device.serial_or_imei}
                  </p>
                ) : null}
                {device?.accessories_received ? (
                  <p className="text-xs text-pb-muted mt-1">
                    Accessories: {device.accessories_received}
                  </p>
                ) : null}
                {device?.condition_notes ? (
                  <p className="text-xs text-pb-muted mt-1">
                    Condition: {device.condition_notes}
                  </p>
                ) : null}
              </div>

              <div className="border-t border-pb-border pt-3">
                <p className="text-xs uppercase tracking-wider text-pb-muted">
                  Reported Problem
                </p>
                <p className="mt-1 text-pb-text leading-relaxed">
                  {job.reported_problem}
                </p>
              </div>

              <div className="border-t border-pb-border pt-3 text-xs text-pb-muted">
                Expected Completion:{" "}
                <strong className="text-pb-text tabular-nums">
                  {formatDate(job.expected_completion_at)}
                </strong>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Repair History</CardTitle>
            </CardHeader>
            <CardContent>
              <RepairTimeline
                updates={(updates ?? []) as RepairUpdate[]}
                showInternal
              />
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-7">
          <RepairActionsPanel
            repairId={job.id}
            currentStatus={job.status as RepairStatus}
            assignedTechnicianId={job.assigned_technician_id}
            role="technician"
            technicians={technicians}
            estimates={(estimates ?? []) as Estimate[]}
            attachments={(attachments ?? []) as Attachment[]}
            hasPendingTransfer={Boolean(pendingTransfer)}
          />
        </div>
      </div>
    </div>
  );
}
