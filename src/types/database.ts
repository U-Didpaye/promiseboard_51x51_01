import type {
  DeviceCategory,
  EstimateStatus,
  RepairPriority,
  RepairStatus,
  Specialization,
  TransferStatus,
} from "@/lib/constants";

export type ShopRole = "owner" | "technician";

export interface Shop {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  contact_phone: string;
  contact_email: string | null;
  address: string | null;
  currency: "INR";
  job_prefix: string;
  next_job_seq: number;
  notification_preferences: {
    in_app: boolean;
    email: boolean;
    sms: boolean;
  };
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  created_at: string;
  updated_at: string;
}

export interface ShopMember {
  id: string;
  shop_id: string;
  user_id: string;
  role: ShopRole;
  specialization: Specialization;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  profile?: Profile;
}

export interface TechnicianInvitation {
  id: string;
  shop_id: string;
  invited_by: string;
  name: string;
  email: string;
  phone: string | null;
  specialization: Specialization;
  expires_at: string;
  accepted_at: string | null;
  accepted_user_id: string | null;
  created_at: string;
}

export interface Customer {
  id: string;
  shop_id: string;
  full_name: string;
  phone: string;
  email: string | null;
  is_anonymized: boolean;
  anonymized_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Device {
  id: string;
  shop_id: string;
  customer_id: string;
  category: DeviceCategory;
  brand: string;
  model: string;
  serial_or_imei: string | null;
  condition_notes: string | null;
  accessories_received: string | null;
  created_at: string;
  updated_at: string;
}

export interface RepairJob {
  id: string;
  shop_id: string;
  job_code: string;
  customer_id: string;
  device_id: string;
  assigned_technician_id: string | null;
  created_by: string;
  priority: RepairPriority;
  status: RepairStatus;
  reported_problem: string;
  diagnosis_summary: string | null;
  collection_instructions: string | null;
  expected_completion_at: string | null;
  closed_at: string | null;
  retention_expires_at: string | null;
  retention_notified_at: string | null;
  is_anonymized: boolean;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface RepairUpdate {
  id: string;
  shop_id: string;
  repair_job_id: string;
  actor_id: string | null;
  actor_role: "owner" | "technician" | "customer" | "system";
  from_status: RepairStatus | null;
  to_status: RepairStatus | null;
  visibility: "customer" | "internal";
  title: string;
  message: string | null;
  created_at: string;
}

export interface EstimateItem {
  id: string;
  estimate_id: string;
  item_type: "labour" | "part" | "additional";
  description: string;
  quantity: number;
  unit_price_paise: number;
  total_paise: number;
  created_at: string;
}

export interface Estimate {
  id: string;
  shop_id: string;
  repair_job_id: string;
  version_number: number;
  status: EstimateStatus;
  diagnosis_notes: string;
  suggested_work: string;
  labour_paise: number;
  parts_paise: number;
  additional_paise: number;
  total_paise: number;
  currency: "INR";
  notes: string | null;
  created_by: string;
  reviewed_by: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  items?: EstimateItem[];
  responses?: EstimateResponse[];
}

export interface EstimateResponse {
  id: string;
  shop_id: string;
  estimate_id: string;
  repair_job_id: string;
  decision: "approved" | "rejected" | "clarification_requested";
  customer_note: string | null;
  verification_session_id: string | null;
  responded_at: string;
}

export interface Attachment {
  id: string;
  shop_id: string;
  repair_job_id: string;
  uploaded_by: string | null;
  category: "intake" | "progress" | "document" | "receipt";
  visibility: "customer" | "internal";
  storage_bucket: string;
  storage_path: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  is_deleted: boolean;
  deleted_at: string | null;
  created_at: string;
}

export interface JobTransferRequest {
  id: string;
  shop_id: string;
  repair_job_id: string;
  from_technician_id: string;
  to_technician_id: string;
  requested_by: string;
  reason: string;
  status: TransferStatus;
  response_note: string | null;
  responded_by: string | null;
  is_owner_override: boolean;
  requested_at: string;
  responded_at: string | null;
}

export interface NotificationRecord {
  id: string;
  shop_id: string;
  repair_job_id: string | null;
  recipient_user_id: string | null;
  recipient_contact: string | null;
  channel: "in_app" | "sms" | "email" | "whatsapp_link";
  event_type: string;
  title: string;
  body: string;
  status: "unread" | "read" | "queued" | "sent" | "failed" | "unconfigured";
  provider_ref: string | null;
  error_message: string | null;
  created_at: string;
  read_at: string | null;
}

export interface AuditLog {
  id: string;
  shop_id: string;
  repair_job_id: string | null;
  actor_id: string | null;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}
