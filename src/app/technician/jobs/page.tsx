import Link from "next/link";
import { Wrench } from "lucide-react";
import { requireStaffRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  PriorityBadge,
  RepairStatusBadge,
} from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import {
  DEVICE_CATEGORY_LABELS,
  REPAIR_STATUSES,
  REPAIR_STATUS_LABELS,
  type DeviceCategory,
  type RepairPriority,
  type RepairStatus,
} from "@/lib/constants";
import { formatDate } from "@/lib/utils";

export default async function TechnicianJobsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const ctx = await requireStaffRole("technician");
  const sp = await searchParams;
  const statusFilter = sp.status ?? "";

  const supabase = await createClient();
  let query = supabase
    .from("repair_jobs")
    .select(
      "id, job_code, status, priority, expected_completion_at, created_at, devices(category, brand, model)"
    )
    .eq("shop_id", ctx.shop.id)
    .eq("assigned_technician_id", ctx.userId)
    .order("created_at", { ascending: false });

  if (statusFilter) query = query.eq("status", statusFilter);

  const { data: jobs } = await query;
  const list = jobs ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            My Assigned Jobs
          </h1>
          <p className="text-sm text-pb-muted">
            Repairs currently assigned to you. Unauthorized jobs in the shop
            are hidden.
          </p>
        </div>

        <form className="flex items-center gap-2">
          <Select
            name="status"
            aria-label="Filter by repair status"
            defaultValue={statusFilter}
            className="w-52"
          >
            <option value="">All Assigned Statuses</option>
            {REPAIR_STATUSES.map((s) => (
              <option key={s} value={s}>
                {REPAIR_STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="outline">
            Filter
          </Button>
        </form>
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon={Wrench}
          title="No jobs match this filter"
          description="Try clearing the status filter or check your incoming transfer requests."
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Job ID</TableHead>
                  <TableHead>Device</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Expected</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((job) => {
                  const device = job.devices as unknown as {
                    category?: DeviceCategory;
                    brand?: string;
                    model?: string;
                  } | null;
                  return (
                    <TableRow key={job.id}>
                      <TableCell className="font-mono font-semibold text-pb-dark">
                        {job.job_code}
                      </TableCell>
                      <TableCell>
                        <p className="font-medium">
                          {device?.brand} {device?.model}
                        </p>
                        <p className="text-xs text-pb-muted">
                          {device?.category
                            ? DEVICE_CATEGORY_LABELS[device.category]
                            : ""}
                        </p>
                      </TableCell>
                      <TableCell>
                        <PriorityBadge
                          priority={job.priority as RepairPriority}
                        />
                      </TableCell>
                      <TableCell>
                        <RepairStatusBadge
                          status={job.status as RepairStatus}
                        />
                      </TableCell>
                      <TableCell className="text-xs text-pb-muted tabular-nums">
                        {formatDate(job.expected_completion_at)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Link
                          href={`/technician/jobs/${job.id}`}
                          className={buttonVariants({ size: "sm", variant: "outline" })}
                        >
                          Open Bench
                        </Link>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
        </Card>
      )}
    </div>
  );
}
