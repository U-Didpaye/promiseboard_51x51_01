import { UserCircle2 } from "lucide-react";
import { requireStaffRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";
import { formatDate } from "@/lib/utils";

export default async function OwnerCustomersPage() {
  const ctx = await requireStaffRole("owner");
  const supabase = await createClient();

  const [{ data: customers }, { data: jobs }] = await Promise.all([
    supabase
      .from("customers")
      .select("*")
      .eq("shop_id", ctx.shop.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("repair_jobs")
      .select("customer_id, status")
      .eq("shop_id", ctx.shop.id),
  ]);

  const list = customers ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Customers</h1>
        <p className="text-sm text-pb-muted">
          Customer directory scoped to {ctx.shop.name}. Records are anonymized
          automatically 15 days after all repairs are closed.
        </p>
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon={UserCircle2}
          title="No customers yet"
          description="Customers are automatically added when you register a repair."
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Mobile</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Repairs</TableHead>
                <TableHead>Privacy State</TableHead>
                <TableHead>Added</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((c) => {
                const jobCount = (jobs ?? []).filter(
                  (j) => j.customer_id === c.id
                ).length;
                return (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.full_name}</TableCell>
                    <TableCell className="tabular-nums text-pb-muted">
                      {c.phone}
                    </TableCell>
                    <TableCell className="text-pb-muted">
                      {c.email || "—"}
                    </TableCell>
                    <TableCell className="tabular-nums">{jobCount}</TableCell>
                    <TableCell>
                      {c.is_anonymized ? (
                        <Badge variant="muted">Anonymized</Badge>
                      ) : (
                        <Badge variant="success">Active</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-pb-muted tabular-nums">
                      {formatDate(c.created_at)}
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
