export const REPAIR_STATUSES = [
  "received",
  "under_inspection",
  "estimate_sent",
  "awaiting_customer_approval",
  "waiting_for_parts",
  "repair_in_progress",
  "quality_testing",
  "ready_for_collection",
  "delivered",
  "cancelled",
] as const;

export type RepairStatus = (typeof REPAIR_STATUSES)[number];

export const REPAIR_STATUS_LABELS: Record<RepairStatus, string> = {
  received: "Received",
  under_inspection: "Under Inspection",
  estimate_sent: "Estimate Sent",
  awaiting_customer_approval: "Awaiting Customer Approval",
  waiting_for_parts: "Waiting for Parts",
  repair_in_progress: "Repair In Progress",
  quality_testing: "Quality Testing",
  ready_for_collection: "Ready for Collection",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export const TERMINAL_REPAIR_STATUSES: readonly RepairStatus[] = [
  "delivered",
  "cancelled",
];

export const VALID_STATUS_TRANSITIONS: Record<RepairStatus, readonly RepairStatus[]> = {
  received: ["under_inspection", "cancelled"],
  under_inspection: [
    "estimate_sent",
    "waiting_for_parts",
    "repair_in_progress",
    "cancelled",
  ],
  estimate_sent: ["awaiting_customer_approval", "cancelled"],
  awaiting_customer_approval: [
    "waiting_for_parts",
    "repair_in_progress",
    "under_inspection",
    "cancelled",
  ],
  waiting_for_parts: ["repair_in_progress", "cancelled"],
  repair_in_progress: ["waiting_for_parts", "quality_testing", "cancelled"],
  quality_testing: [
    "repair_in_progress",
    "ready_for_collection",
    "cancelled",
  ],
  ready_for_collection: ["delivered", "cancelled"],
  delivered: [],
  cancelled: [],
};

export const TECHNICIAN_ALLOWED_TARGET_STATUSES: readonly RepairStatus[] = [
  "under_inspection",
  "waiting_for_parts",
  "repair_in_progress",
  "quality_testing",
  "ready_for_collection",
];

export const DEVICE_CATEGORIES = ["laptop", "desktop", "mobile"] as const;
export type DeviceCategory = (typeof DEVICE_CATEGORIES)[number];

export const DEVICE_CATEGORY_LABELS: Record<DeviceCategory, string> = {
  laptop: "Laptop",
  desktop: "Desktop / Computer",
  mobile: "Mobile Phone",
};

export const SPECIALIZATIONS = [
  "laptop",
  "desktop",
  "mobile",
  "multiple",
] as const;
export type Specialization = (typeof SPECIALIZATIONS)[number];

export const SPECIALIZATION_LABELS: Record<Specialization, string> = {
  laptop: "Laptop",
  desktop: "Desktop / Computer",
  mobile: "Mobile Phone",
  multiple: "Multiple Categories",
};

export const REPAIR_PRIORITIES = ["normal", "urgent"] as const;
export type RepairPriority = (typeof REPAIR_PRIORITIES)[number];

export const ESTIMATE_STATUSES = [
  "draft",
  "pending_owner_review",
  "published",
  "awaiting_customer_decision",
  "approved",
  "rejected",
  "superseded",
] as const;
export type EstimateStatus = (typeof ESTIMATE_STATUSES)[number];

export const ESTIMATE_STATUS_LABELS: Record<EstimateStatus, string> = {
  draft: "Draft",
  pending_owner_review: "Pending Owner Review",
  published: "Published",
  awaiting_customer_decision: "Awaiting Customer Decision",
  approved: "Approved",
  rejected: "Rejected",
  superseded: "Superseded",
};

export const TRANSFER_STATUSES = [
  "pending",
  "accepted",
  "rejected",
  "cancelled",
] as const;
export type TransferStatus = (typeof TRANSFER_STATUSES)[number];

export const RETENTION_DAYS = 15;
export const OTP_EXPIRY_MINUTES = 10;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
export const OTP_MAX_ATTEMPTS = 5;
export const CUSTOMER_SESSION_HOURS = 12;
export const MAX_ATTACHMENT_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;
