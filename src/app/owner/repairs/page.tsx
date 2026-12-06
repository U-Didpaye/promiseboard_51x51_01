import Link from "next/link";
import { PlusCircle, Wrench } from "lucide-react";
import { requireStaffRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
  DEVICE_CATEGORIES,
  DEVICE_CATEGORY_LABELS,
  REPAIR_STATUSES,
  REPAIR_STATUS_LABELS,
  type DeviceCategory,
  type RepairPriority,
  type RepairStatus,
} from "@/lib/constants";
import { formatDate } from "@/lib/utils";

export default async function OwnerRepairsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
    category?: string;
    priority?: string;
    page?: string;
  }>;
}) {
  const ctx = await requireStaffRole("owner");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase();
  const statusFilter = sp.status ?? "";
  const categoryFilter = sp.category ?? "";
  const priorityFilter = sp.priority ?? "";
  const page = Math.max(1, Number(sp.page ?? "1") || 1);
  const pageSize = 15;

  const supabase = await createClient();
  let query = supabase
    .from("repair_jobs")
    .select(
      "id, job_code, status, priority, expected_completion_at, created_at, assigned_technician_id, customers(full_name, phone), devices(category, brand, model)"
    )
    .eq("shop_id", ctx.shop.id)
    .order("created_at", { ascending: false });

  if (statusFilter) query = query.eq("status", statusFilter);
  if (priorityFilter) query = query.eq("priority", priorityFilter);

  const { data: rows } = await query;

  const filtered = (rows ?? []).filter((r) => {
    const customer = r.customers as unknown as {
      full_name?: string;
      phone?: string;
    } | null;
    const device = r.devices as unknown as {
      category?: string;
      brand?: string;
      model?: string;
    } | null;

    if (categoryFilter && device?.category !== categoryFilter) {
      return false;
    }
    if (q) {
      const haystack = [
        r.job_code,
        customer?.full_name,
        customer?.phone,
        device?.brand,
        device?.model,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">All Repairs</h1>
          <p className="text-sm text-pb-muted">
            Search, filter, and manage every repair ticket in {ctx.shop.name}.
          </p>
        </div>
        <Link
          href="/owner/repairs/new"
          className={buttonVariants()}
        >
          <PlusCircle className="h-4 w-4" />
          New Repair
        </Link>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Input
              name="q"
              aria-label="Search repairs by job ID, customer, or device"
              defaultValue={sp.q ?? ""}
              placeholder="Search job ID, customer, device..."
            />
            <Select
              name="status"
              aria-label="Filter by repair status"
              defaultValue={statusFilter}
            >
              <option value="">All Statuses</option>
              {REPAIR_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {REPAIR_STATUS_LABELS[s]}
                </option>
              ))}
            </Select>
            <Select
              name="category"
              aria-label="Filter by device category"
              defaultValue={categoryFilter}
            >
              <option value="">All Categories</option>
              {DEVICE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {DEVICE_CATEGORY_LABELS[c]}
                </option>
              ))}
            </Select>
            <Select
              name="priority"
              aria-label="Filter by priority"
              defaultValue={priorityFilter}
            >
              <option value="">All Priorities</option>
              <option value="normal">Normal</option>
              <option value="urgent">Urgent</option>
            </Select>
            <div className="flex gap-2">
              <Button type="submit" className="flex-1">
                Filter
              </Button>
              <Link
                href="/owner/repairs"
                className={buttonVariants({ variant: "outline" })}
              >
                Reset
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>

      {paged.length === 0 ? (
        <EmptyState
          icon={Wrench}
          title="No matching repairs"
          description="Try adjusting your search or status filters, or log a new repair."
          action={
            <Link
              href="/owner/repairs/new"
              className={buttonVariants({ size: "sm" })}
            >
              Register Repair
            </Link>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Job ID</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Device</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Expected</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.map((job) => {
                const customer = job.customers as unknown as {
                  full_name?: string;
                  phone?: string;
                } | null;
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
                      <p className="font-medium">{customer?.full_name}</p>
                      <p className="text-xs text-pb-muted tabular-nums">
                        {customer?.phone}
                      </p>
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
                      <PriorityBadge priority={job.priority as RepairPriority} />
                    </TableCell>
                    <TableCell>
                      <RepairStatusBadge status={job.status as RepairStatus} />
                    </TableCell>
                    <TableCell className="text-xs text-pb-muted tabular-nums">
                      {formatDate(job.expected_completion_at)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        href={`/owner/repairs/${job.id}`}
                        className={buttonVariants({ size: "sm", variant: "outline" })}
                      >
                        Manage
                      </Link>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          {totalPages > 1 ? (
            <div className="flex items-center justify-between border-t border-pb-border px-4 py-3 text-xs text-pb-muted">
              <span>
                Page {page} of {totalPages} ({filtered.length} repairs)
              </span>
              <div className="flex gap-2">
                {page > 1 ? (
                  <Link
                    href={`/owner/repairs?page=${page - 1}&q=${encodeURIComponent(sp.q ?? "")}&status=${statusFilter}&category=${categoryFilter}&priority=${priorityFilter}`}
                    className={buttonVariants({ size: "sm", variant: "outline" })}
                  >
                    Previous
                  </Link>
                ) : null}
                {page < totalPages ? (
                  <Link
                    href={`/owner/repairs?page=${page + 1}&q=${encodeURIComponent(sp.q ?? "")}&status=${statusFilter}&category=${categoryFilter}&priority=${priorityFilter}`}
                    className={buttonVariants({ size: "sm", variant: "outline" })}
                  >
                    Next
                  </Link>
                ) : null}
              </div>
            </div>
          ) : null}
        </Card>
      )}
    </div>
  );
}
