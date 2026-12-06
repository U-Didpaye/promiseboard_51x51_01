import Link from "next/link";
import { ArrowRight, ArrowLeftRight, Wrench } from "lucide-react";
import { requireStaffRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  PriorityBadge,
  RepairStatusBadge,
} from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { formatDate } from "@/lib/utils";
import type { RepairPriority, RepairStatus } from "@/lib/constants";

export default async function TechnicianDashboardPage() {
  const ctx = await requireStaffRole("technician");
  const supabase = await createClient();

  const [{ data: jobs }, { count: incomingTransfers }] = await Promise.all([
    supabase
      .from("repair_jobs")
      .select(
        "id, job_code, status, priority, expected_completion_at, created_at, devices(brand, model, category)"
      )
      .eq("shop_id", ctx.shop.id)
      .eq("assigned_technician_id", ctx.userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("job_transfer_requests")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", ctx.shop.id)
      .eq("to_technician_id", ctx.userId)
      .eq("status", "pending"),
  ]);

  const myJobs = jobs ?? [];
  const countStatus = (s: RepairStatus) =>
    myJobs.filter((j) => j.status === s).length;

  const stats = [
    {
      label: "Assigned Active",
      value: myJobs.filter((j) => !["delivered", "cancelled"].includes(j.status))
        .length,
    },
    { label: "Pending Inspection", value: countStatus("under_inspection") },
    { label: "In Progress", value: countStatus("repair_in_progress") },
    { label: "Waiting for Parts", value: countStatus("waiting_for_parts") },
    { label: "Quality Testing", value: countStatus("quality_testing") },
    { label: "Incoming Transfers", value: incomingTransfers ?? 0 },
  ];

  const activeQueue = myJobs
    .filter((j) => !["delivered", "cancelled"].includes(j.status))
    .slice(0, 8);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Technician Bench
          </h1>
          <p className="text-sm text-pb-muted">
            Welcome back, {ctx.profile.full_name}. Here are your assigned
            repairs.
          </p>
        </div>
        {(incomingTransfers ?? 0) > 0 ? (
          <Link
            href="/technician/transfers"
            className={buttonVariants({ variant: "secondary" })}
          >
            <ArrowLeftRight className="h-4 w-4" />
            {incomingTransfers} Incoming Transfer
            {(incomingTransfers ?? 0) > 1 ? "s" : ""}
          </Link>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardContent className="p-4">
              <p className="text-xs font-medium text-pb-muted">{s.label}</p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-pb-text">
                {s.value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Active Assigned Queue</CardTitle>
            <CardDescription>
              Select a repair to record diagnosis, notes, estimates, or status
              updates.
            </CardDescription>
          </div>
          <Link
            href="/technician/jobs"
            className="inline-flex items-center gap-1 text-sm font-medium text-pb-primary hover:underline"
          >
            All Jobs
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>
        <CardContent>
          {activeQueue.length === 0 ? (
            <EmptyState
              icon={Wrench}
              title="No active assigned repairs"
              description="When the shop owner assigns a repair to you or you accept a transfer, it will appear here."
            />
          ) : (
            <div className="divide-y divide-pb-border">
              {activeQueue.map((job) => {
                const device = job.devices as unknown as {
                  brand?: string;
                  model?: string;
                } | null;
                return (
                  <Link
                    key={job.id}
                    href={`/technician/jobs/${job.id}`}
                    className="flex flex-col gap-2 py-3.5 px-2 rounded-lg hover:bg-pb-light-green/30 transition-colors sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-pb-dark">
                          {job.job_code}
                        </span>
                        <PriorityBadge
                          priority={job.priority as RepairPriority}
                        />
                      </div>
                      <p className="mt-0.5 text-sm text-pb-text">
                        {device?.brand} {device?.model}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <RepairStatusBadge status={job.status as RepairStatus} />
                      <span className="text-xs text-pb-muted tabular-nums">
                        Due {formatDate(job.expected_completion_at)}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
