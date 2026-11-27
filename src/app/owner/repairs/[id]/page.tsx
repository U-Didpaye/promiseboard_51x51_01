import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock, Phone, Smartphone } from "lucide-react";
import { requireStaffRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  PriorityBadge,
  RepairStatusBadge,
} from "@/components/shared/status-badge";
import { RepairTimeline } from "@/components/repairs/repair-timeline";
import { RepairActionsPanel } from "@/components/repairs/repair-actions-panel";
import { TrackingLinkCard } from "@/components/repairs/tracking-link-card";
import { getRemainingRetentionDays, isRetentionExpired } from "@/lib/domain/repair-rules";
import { DEVICE_CATEGORY_LABELS, type DeviceCategory, type RepairPriority, type RepairStatus } from "@/lib/constants";
import { formatDate, formatDateTime } from "@/lib/utils";
import type { Attachment, Estimate, RepairUpdate } from "@/types/database";

export default async function OwnerRepairDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireStaffRole("owner");
  const { id } = await params;
  const supabase = await createClient();

  const { data: job } = await supabase
    .from("repair_jobs")
    .select("*, customers(*), devices(*)")
    .eq("id", id)
    .eq("shop_id", ctx.shop.id)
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

  const customer = job.customers as unknown as {
    full_name: string;
    phone: string;
    email: string | null;
  } | null;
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

  const assignedTech = technicians.find(
    (t) => t.userId === job.assigned_technician_id
  );
  const remainingRetentionDays = getRemainingRetentionDays(
    job.retention_expires_at
  );
  const trackingDisabled =
    job.is_anonymized || isRetentionExpired(job.retention_expires_at);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            href="/owner/repairs"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-pb-primary hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            All Repairs
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-mono text-2xl font-semibold text-pb-text">
              {job.job_code}
            </h1>
            <RepairStatusBadge status={job.status as RepairStatus} />
            <PriorityBadge priority={job.priority as RepairPriority} />
            {remainingRetentionDays !== null ? (
              <Badge variant="warning">
                <Clock className="h-3 w-3" />
                {remainingRetentionDays}d retention left
              </Badge>
            ) : null}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Info & Timeline */}
        <div className="space-y-6 lg:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-pb-primary" />
                Device &amp; Customer
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div>
                <p className="text-xs uppercase tracking-wider text-pb-muted">
                  Customer
                </p>
                <p className="mt-0.5 font-semibold">{customer?.full_name}</p>
                <p className="inline-flex items-center gap-1.5 text-pb-muted tabular-nums">
                  <Phone className="h-3.5 w-3.5" />
                  {customer?.phone}
                </p>
              </div>

              <div className="border-t border-pb-border pt-3 space-y-1.5">
                <p className="text-xs uppercase tracking-wider text-pb-muted">
                  Device
                </p>
                <p className="font-semibold">
                  {device?.brand} {device?.model} (
                  {device ? DEVICE_CATEGORY_LABELS[device.category] : ""})
                </p>
                {device?.serial_or_imei ? (
                  <p className="text-xs text-pb-muted font-mono">
                    Serial/IMEI: {device.serial_or_imei}
                  </p>
                ) : null}
                {device?.accessories_received ? (
                  <p className="text-xs text-pb-muted">
                    Accessories: {device.accessories_received}
                  </p>
                ) : null}
              </div>

              <div className="border-t border-pb-border pt-3 space-y-1.5">
                <p className="text-xs uppercase tracking-wider text-pb-muted">
                  Reported Problem
                </p>
                <p className="text-pb-text leading-relaxed">
                  {job.reported_problem}
                </p>
              </div>

              <div className="border-t border-pb-border pt-3 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-pb-muted">Assigned To</span>
                  <p className="font-semibold text-pb-text mt-0.5">
                    {assignedTech ? assignedTech.name : "Unassigned"}
                  </p>
                </div>
                <div>
                  <span className="text-pb-muted">Expected Completion</span>
                  <p className="font-semibold text-pb-text mt-0.5 tabular-nums">
                    {formatDate(job.expected_completion_at)}
                  </p>
                </div>
                <div>
                  <span className="text-pb-muted">Created</span>
                  <p className="font-medium text-pb-text mt-0.5 tabular-nums">
                    {formatDateTime(job.created_at)}
                  </p>
                </div>
                {job.closed_at ? (
                  <div>
                    <span className="text-pb-muted">Closed</span>
                    <p className="font-medium text-pb-text mt-0.5 tabular-nums">
                      {formatDateTime(job.closed_at)}
                    </p>
                  </div>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <TrackingLinkCard
            repairId={job.id}
            jobCode={job.job_code}
            shopName={ctx.shop.name}
            customerPhone={customer?.phone ?? ""}
            isDisabled={trackingDisabled}
          />

          <Card>
            <CardHeader>
              <CardTitle>Chronological Repair History</CardTitle>
            </CardHeader>
            <CardContent>
              <RepairTimeline
                updates={(updates ?? []) as RepairUpdate[]}
                showInternal
              />
            </CardContent>
          </Card>
        </div>

        {/* Right: Actions */}
        <div className="lg:col-span-7">
          <RepairActionsPanel
            repairId={job.id}
            currentStatus={job.status as RepairStatus}
            assignedTechnicianId={job.assigned_technician_id}
            role="owner"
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
