import { BarChart3 } from "lucide-react";
import { requireStaffRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { ReportsCharts } from "@/components/owner/reports-charts";
import {
  DEVICE_CATEGORIES,
  DEVICE_CATEGORY_LABELS,
  REPAIR_STATUSES,
  REPAIR_STATUS_LABELS,
  type DeviceCategory,
  type RepairStatus,
} from "@/lib/constants";

export default async function OwnerReportsPage() {
  const ctx = await requireStaffRole("owner");
  const supabase = await createClient();

  const { data: jobs } = await supabase
    .from("repair_jobs")
    .select(
      "id, status, created_at, closed_at, expected_completion_at, devices(category)"
    )
    .eq("shop_id", ctx.shop.id);

  const allJobs = jobs ?? [];

  if (allJobs.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Reports</h1>
          <p className="text-sm text-pb-muted">
            Operational turnaround, status distribution, and category insights.
          </p>
        </div>
        <EmptyState
          icon={BarChart3}
          title="No repair data to report yet"
          description="Once repairs are logged and progressed, turnaround metrics and status charts will appear here."
        />
      </div>
    );
  }

  const completed = allJobs.filter((j) => j.status === "delivered");
  const avgTurnaroundDays =
    completed.length > 0
      ? Math.round(
          (completed.reduce((acc, j) => {
            if (!j.closed_at) return acc;
            const ms =
              new Date(j.closed_at).getTime() -
              new Date(j.created_at).getTime();
            return acc + ms / (1000 * 60 * 60 * 24);
          }, 0) /
            completed.length) *
            10
        ) / 10
      : 0;

  const statusData = REPAIR_STATUSES.map((s: RepairStatus) => ({
    name: REPAIR_STATUS_LABELS[s],
    count: allJobs.filter((j) => j.status === s).length,
  })).filter((d) => d.count > 0);

  const categoryData = DEVICE_CATEGORIES.map((c: DeviceCategory) => ({
    name: DEVICE_CATEGORY_LABELS[c],
    count: allJobs.filter(
      (j) =>
        (j.devices as unknown as { category?: string } | null)?.category === c
    ).length,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Reports &amp; Analytics
        </h1>
        <p className="text-sm text-pb-muted">
          Computed directly from live shop records in {ctx.shop.name}.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-pb-muted">Total Logged</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {allJobs.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-pb-muted">
              Completed (Delivered)
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {completed.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-pb-muted">
              Avg Turnaround (Days)
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {completed.length > 0 ? `${avgTurnaroundDays}d` : "—"}
            </p>
          </CardContent>
        </Card>
      </div>

      <ReportsCharts statusData={statusData} categoryData={categoryData} />
    </div>
  );
}
