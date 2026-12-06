import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  FileText,
  PlusCircle,
  Wrench,
} from "lucide-react";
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
import { formatDate, formatINRFromPaise } from "@/lib/utils";
import { countOverdueRepairs } from "@/lib/domain/repair-rules";
import type { RepairPriority, RepairStatus } from "@/lib/constants";

export default async function OwnerDashboardPage() {
  const ctx = await requireStaffRole("owner");
  const supabase = await createClient();

  const [{ data: jobs }, { data: pendingQuotes }, { data: techMembers }] =
    await Promise.all([
      supabase
        .from("repair_jobs")
        .select(
          "id, job_code, status, priority, expected_completion_at, assigned_technician_id, created_at, customers(full_name), devices(brand, model, category)"
        )
        .eq("shop_id", ctx.shop.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("estimates")
        .select(
          "id, version_number, total_paise, repair_job_id, created_at, repair_jobs(job_code)"
        )
        .eq("shop_id", ctx.shop.id)
        .eq("status", "pending_owner_review")
        .order("created_at", { ascending: false })
        .limit(5),
      supabase
        .from("shop_members")
        .select("user_id, specialization, is_active, profiles(full_name)")
        .eq("shop_id", ctx.shop.id)
        .eq("role", "technician")
        .eq("is_active", true),
    ]);

  const allJobs = jobs ?? [];

  const countByStatus = (status: RepairStatus) =>
    allJobs.filter((j) => j.status === status).length;

  const activeCount = allJobs.filter(
    (j) => !["delivered", "cancelled"].includes(j.status)
  ).length;

  const overdueCount = countOverdueRepairs(allJobs);

  const metrics = [
    { label: "Total Repairs", value: allJobs.length },
    { label: "Active Repairs", value: activeCount },
    { label: "Under Inspection", value: countByStatus("under_inspection") },
    {
      label: "Awaiting Approval",
      value: countByStatus("awaiting_customer_approval"),
    },
    { label: "Waiting for Parts", value: countByStatus("waiting_for_parts") },
    { label: "In Progress", value: countByStatus("repair_in_progress") },
    { label: "Quality Testing", value: countByStatus("quality_testing") },
    {
      label: "Ready for Collection",
      value: countByStatus("ready_for_collection"),
    },
    { label: "Delivered", value: countByStatus("delivered") },
    { label: "Overdue / At Risk", value: overdueCount, alert: overdueCount > 0 },
  ];

  const recentJobs = allJobs.slice(0, 6);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-pb-text">
            Owner Overview
          </h1>
          <p className="text-sm text-pb-muted">
            Live repair queue, pending quotations, and technician workload for{" "}
            {ctx.shop.name}.
          </p>
        </div>
        <Link href="/owner/repairs/new" className={buttonVariants()}>
          <PlusCircle className="h-4 w-4" />
          New Repair
        </Link>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {metrics.map((m) => (
          <Card
            key={m.label}
            className={m.alert ? "border-pb-error/40 bg-[#fdf0f0]/40" : ""}
          >
            <CardContent className="p-4">
              <p className="text-xs font-medium text-pb-muted">{m.label}</p>
              <p
                className={`mt-1.5 text-2xl font-semibold tabular-nums ${
                  m.alert ? "text-pb-error" : "text-pb-text"
                }`}
              >
                {m.value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Recent Repairs */}
        <Card className="lg:col-span-8">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Repairs</CardTitle>
              <CardDescription>
                Latest intake tickets across all device categories.
              </CardDescription>
            </div>
            <Link
              href="/owner/repairs"
              className="inline-flex items-center gap-1 text-sm font-medium text-pb-primary hover:underline"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {recentJobs.length === 0 ? (
              <EmptyState
                icon={Wrench}
                title="No repairs logged yet"
                description="Register your first device repair to generate a job ID and customer tracking link."
                action={
                  <Link
                    href="/owner/repairs/new"
                    className={buttonVariants({ size: "sm" })}
                  >
                    Register First Repair
                  </Link>
                }
              />
            ) : (
              <div className="divide-y divide-pb-border">
                {recentJobs.map((job) => {
                  const customer = job.customers as unknown as {
                    full_name?: string;
                  } | null;
                  const device = job.devices as unknown as {
                    brand?: string;
                    model?: string;
                  } | null;
                  return (
                    <Link
                      key={job.id}
                      href={`/owner/repairs/${job.id}`}
                      className="flex flex-col gap-2 py-3.5 hover:bg-pb-light-green/30 rounded-lg px-2 transition-colors sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-pb-dark">
                            {job.job_code}
                          </span>
                          <PriorityBadge
                            priority={job.priority as RepairPriority}
                          />
                        </div>
                        <p className="mt-0.5 truncate text-sm text-pb-text">
                          {device?.brand} {device?.model} ·{" "}
                          <span className="text-pb-muted">
                            {customer?.full_name}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <RepairStatusBadge status={job.status as RepairStatus} />
                        <span className="text-xs text-pb-muted tabular-nums">
                          {formatDate(job.created_at)}
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right Column: Pending Quotes + Technician Workload */}
        <div className="space-y-6 lg:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-pb-primary" />
                Pending Quotations
              </CardTitle>
            </CardHeader>
            <CardContent>
              {!pendingQuotes || pendingQuotes.length === 0 ? (
                <p className="text-sm text-pb-muted">
                  No estimates awaiting owner review.
                </p>
              ) : (
                <div className="space-y-3">
                  {pendingQuotes.map((q) => {
                    const rj = q.repair_jobs as unknown as {
                      job_code?: string;
                    } | null;
                    return (
                      <Link
                        key={q.id}
                        href={`/owner/repairs/${q.repair_job_id}`}
                        className="flex items-center justify-between rounded-lg border border-pb-border p-3 hover:bg-pb-light-green/30 transition-colors"
                      >
                        <div>
                          <p className="font-mono text-sm font-semibold">
                            {rj?.job_code} · v{q.version_number}
                          </p>
                          <p className="text-xs text-pb-muted">
                            Needs owner review
                          </p>
                        </div>
                        <span className="text-sm font-semibold tabular-nums text-pb-dark">
                          {formatINRFromPaise(q.total_paise)}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-pb-primary" />
                Technician Workload
              </CardTitle>
            </CardHeader>
            <CardContent>
              {!techMembers || techMembers.length === 0 ? (
                <div className="space-y-2">
                  <p className="text-sm text-pb-muted">
                    No active technicians yet.
                  </p>
                  <Link
                    href="/owner/technicians"
                    className={buttonVariants({ size: "sm", variant: "outline" })}
                  >
                    Invite Technician
                  </Link>
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {techMembers.map((tm) => {
                    const profile = tm.profiles as unknown as {
                      full_name?: string;
                    } | null;
                    const assignedCount = allJobs.filter(
                      (j) =>
                        j.assigned_technician_id === tm.user_id &&
                        !["delivered", "cancelled"].includes(j.status)
                    ).length;
                    return (
                      <li
                        key={tm.user_id}
                        className="flex items-center justify-between text-sm"
                      >
                        <div>
                          <p className="font-medium text-pb-text">
                            {profile?.full_name || "Technician"}
                          </p>
                          <p className="text-xs capitalize text-pb-muted">
                            {tm.specialization}
                          </p>
                        </div>
                        <span className="rounded-full bg-pb-light-green px-2.5 py-0.5 text-xs font-semibold text-pb-dark tabular-nums">
                          {assignedCount} active
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          {overdueCount > 0 ? (
            <Card className="border-pb-warning/50 bg-[#fef7ea]/60">
              <CardContent className="flex items-start gap-3 p-4">
                <AlertTriangle className="h-5 w-5 shrink-0 text-pb-warning mt-0.5" />
                <div className="text-sm">
                  <p className="font-semibold text-pb-text">
                    {overdueCount} overdue repair{overdueCount > 1 ? "s" : ""}
                  </p>
                  <p className="text-xs text-pb-muted mt-0.5">
                    Expected completion date has passed. Review assignments or
                    update customers.
                  </p>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
