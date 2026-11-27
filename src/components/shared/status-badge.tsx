import { Badge } from "@/components/ui/badge";
import {
  ESTIMATE_STATUS_LABELS,
  REPAIR_STATUS_LABELS,
  type EstimateStatus,
  type RepairPriority,
  type RepairStatus,
  type TransferStatus,
} from "@/lib/constants";

export function RepairStatusBadge({ status }: { status: RepairStatus }) {
  const variantMap: Record<
    RepairStatus,
    "default" | "primary" | "secondary" | "success" | "warning" | "destructive" | "muted"
  > = {
    received: "secondary",
    under_inspection: "default",
    estimate_sent: "warning",
    awaiting_customer_approval: "warning",
    waiting_for_parts: "warning",
    repair_in_progress: "primary",
    quality_testing: "default",
    ready_for_collection: "success",
    delivered: "success",
    cancelled: "destructive",
  };

  return (
    <Badge variant={variantMap[status] ?? "default"}>
      <span
        className="h-1.5 w-1.5 rounded-full bg-current opacity-80"
        aria-hidden="true"
      />
      {REPAIR_STATUS_LABELS[status] ?? status}
    </Badge>
  );
}

export function PriorityBadge({ priority }: { priority: RepairPriority }) {
  if (priority === "urgent") {
    return <Badge variant="destructive">Urgent</Badge>;
  }
  return <Badge variant="muted">Normal</Badge>;
}

export function EstimateStatusBadge({ status }: { status: EstimateStatus }) {
  const variantMap: Record<
    EstimateStatus,
    "default" | "primary" | "secondary" | "success" | "warning" | "destructive" | "muted"
  > = {
    draft: "muted",
    pending_owner_review: "warning",
    published: "default",
    awaiting_customer_decision: "warning",
    approved: "success",
    rejected: "destructive",
    superseded: "muted",
  };

  return (
    <Badge variant={variantMap[status] ?? "default"}>
      {ESTIMATE_STATUS_LABELS[status] ?? status}
    </Badge>
  );
}

export function TransferStatusBadge({ status }: { status: TransferStatus }) {
  const variantMap: Record<
    TransferStatus,
    "success" | "warning" | "destructive" | "muted"
  > = {
    pending: "warning",
    accepted: "success",
    rejected: "destructive",
    cancelled: "muted",
  };

  const labelMap: Record<TransferStatus, string> = {
    pending: "Pending",
    accepted: "Accepted",
    rejected: "Rejected",
    cancelled: "Cancelled",
  };

  return <Badge variant={variantMap[status]}>{labelMap[status]}</Badge>;
}
