import {
  RETENTION_DAYS,
  TECHNICIAN_ALLOWED_TARGET_STATUSES,
  TERMINAL_REPAIR_STATUSES,
  VALID_STATUS_TRANSITIONS,
  type DeviceCategory,
  type RepairStatus,
  type Specialization,
} from "@/lib/constants";
import type { ShopRole } from "@/types/database";

export function isValidStatusTransition(
  from: RepairStatus,
  to: RepairStatus
): boolean {
  if (from === to) return false;
  return VALID_STATUS_TRANSITIONS[from].includes(to);
}

export function canRoleTransitionStatus(
  role: ShopRole,
  from: RepairStatus,
  to: RepairStatus
): { allowed: boolean; reason?: string } {
  if (!isValidStatusTransition(from, to)) {
    return {
      allowed: false,
      reason: `Cannot transition repair from "${from}" to "${to}".`,
    };
  }

  if (role === "owner") {
    return { allowed: true };
  }

  if (!TECHNICIAN_ALLOWED_TARGET_STATUSES.includes(to)) {
    return {
      allowed: false,
      reason: `Technicians cannot set status to "${to}".`,
    };
  }

  return { allowed: true };
}

export function isTerminalStatus(status: RepairStatus): boolean {
  return TERMINAL_REPAIR_STATUSES.includes(status);
}

export function isRepairMutable(job: {
  status: string;
  is_anonymized?: boolean | null;
}): boolean {
  return (
    !TERMINAL_REPAIR_STATUSES.includes(job.status as RepairStatus) &&
    !job.is_anonymized
  );
}

export function isSpecializationCompatible(
  specialization: Specialization,
  deviceCategory: DeviceCategory
): boolean {
  return specialization === "multiple" || specialization === deviceCategory;
}

export function calculateRetentionExpiry(closedAt: Date): Date {
  const expiry = new Date(closedAt.getTime());
  expiry.setUTCDate(expiry.getUTCDate() + RETENTION_DAYS);
  return expiry;
}

export function isRetentionExpired(
  retentionExpiresAt: string | Date | null | undefined,
  now: Date = new Date()
): boolean {
  if (!retentionExpiresAt) return false;
  const expiry =
    typeof retentionExpiresAt === "string"
      ? new Date(retentionExpiresAt)
      : retentionExpiresAt;
  return now.getTime() >= expiry.getTime();
}

export function getRemainingRetentionDays(
  retentionExpiresAt: string | Date | null | undefined,
  now: Date = new Date()
): number | null {
  if (!retentionExpiresAt) return null;
  const expiry =
    typeof retentionExpiresAt === "string"
      ? new Date(retentionExpiresAt)
      : retentionExpiresAt;
  const diffMs = expiry.getTime() - now.getTime();
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

export function countOverdueRepairs(
  jobs: Array<{ status: string; expected_completion_at: string | null }>,
  nowMs: number = Date.now()
): number {
  return jobs.filter(
    (j) =>
      !["delivered", "cancelled"].includes(j.status) &&
      j.expected_completion_at !== null &&
      new Date(j.expected_completion_at).getTime() < nowMs
  ).length;
}

export function computeEstimateTotals(
  items: Array<{
    item_type: "labour" | "part" | "additional";
    quantity: number;
    unit_price_paise: number;
  }>
): {
  labour_paise: number;
  parts_paise: number;
  additional_paise: number;
  total_paise: number;
} {
  let labour_paise = 0;
  let parts_paise = 0;
  let additional_paise = 0;

  for (const item of items) {
    const lineTotal = Math.max(0, item.quantity) * Math.max(0, item.unit_price_paise);
    if (item.item_type === "labour") labour_paise += lineTotal;
    else if (item.item_type === "part") parts_paise += lineTotal;
    else additional_paise += lineTotal;
  }

  return {
    labour_paise,
    parts_paise,
    additional_paise,
    total_paise: labour_paise + parts_paise + additional_paise,
  };
}
