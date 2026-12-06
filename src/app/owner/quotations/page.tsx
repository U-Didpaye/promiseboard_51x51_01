import Link from "next/link";
import { FileText } from "lucide-react";
import { requireStaffRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EstimateStatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { formatDateTime, formatINRFromPaise } from "@/lib/utils";
import type { EstimateStatus } from "@/lib/constants";

export default async function OwnerQuotationsPage() {
  const ctx = await requireStaffRole("owner");
  const supabase = await createClient();

  const { data: estimates } = await supabase
    .from("estimates")
    .select("*, repair_jobs(id, job_code, customers(full_name))")
    .eq("shop_id", ctx.shop.id)
    .order("created_at", { ascending: false });

  const list = estimates ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Quotations</h1>
        <p className="text-sm text-pb-muted">
          Review technician proposals, publish customer quotations in INR (₹),
          and track versioned approvals.
        </p>
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No quotations yet"
          description="Technicians or owners can propose estimates from any repair ticket."
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Job ID</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Version</TableHead>
                <TableHead>Total (INR)</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((est) => {
                const job = est.repair_jobs as unknown as {
                  id: string;
                  job_code: string;
                  customers: { full_name: string } | null;
                } | null;
                return (
                  <TableRow key={est.id}>
                    <TableCell className="font-mono font-semibold text-pb-dark">
                      {job?.job_code}
                    </TableCell>
                    <TableCell>{job?.customers?.full_name || "—"}</TableCell>
                    <TableCell className="font-mono">
                      v{est.version_number}
                    </TableCell>
                    <TableCell className="font-semibold tabular-nums">
                      {formatINRFromPaise(est.total_paise)}
                    </TableCell>
                    <TableCell>
                      <EstimateStatusBadge
                        status={est.status as EstimateStatus}
                      />
                    </TableCell>
                    <TableCell className="text-xs text-pb-muted tabular-nums">
                      {formatDateTime(est.created_at)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        href={`/owner/repairs/${est.repair_job_id}`}
                        className={buttonVariants({ size: "sm", variant: "outline" })}
                      >
                        Open Repair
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
