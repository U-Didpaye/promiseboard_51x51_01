import { z } from "zod";
import {
  DEVICE_CATEGORIES,
  REPAIR_PRIORITIES,
  REPAIR_STATUSES,
  SPECIALIZATIONS,
} from "@/lib/constants";

export const registerShopSchema = z.object({
  shopName: z.string().trim().min(2, "Shop name must be at least 2 characters").max(120),
  shopPhone: z.string().trim().min(8, "Enter a valid shop phone number").max(20),
  shopAddress: z.string().trim().max(300).optional().or(z.literal("")),
  ownerName: z.string().trim().min(2, "Owner name is required").max(120),
  email: z.string().trim().email("Enter a valid email address"),
  mobileNumber: z.string().trim().min(8, "Enter a valid mobile number").max(20),
  password: z.string().min(8, "Password must be at least 8 characters").max(72),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export const inviteTechnicianSchema = z.object({
  name: z.string().trim().min(2, "Technician name is required").max(120),
  email: z.string().trim().email("Enter a valid email address"),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
  specialization: z.enum(SPECIALIZATIONS),
});

export const acceptInvitationSchema = z.object({
  token: z.string().min(16, "Invalid invitation token"),
  password: z.string().min(8, "Password must be at least 8 characters").max(72),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
});

export const createRepairSchema = z.object({
  customerName: z.string().trim().min(2, "Customer name is required").max(120),
  customerPhone: z.string().trim().min(8, "Registered mobile number is required").max(20),
  customerEmail: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  deviceCategory: z.enum(DEVICE_CATEGORIES),
  deviceBrand: z.string().trim().min(1, "Brand is required").max(80),
  deviceModel: z.string().trim().min(1, "Model is required").max(120),
  serialOrImei: z.string().trim().max(80).optional().or(z.literal("")),
  conditionNotes: z.string().trim().max(500).optional().or(z.literal("")),
  accessoriesReceived: z.string().trim().max(300).optional().or(z.literal("")),
  reportedProblem: z.string().trim().min(5, "Describe the reported problem").max(1500),
  priority: z.enum(REPAIR_PRIORITIES),
  assignedTechnicianId: z.string().uuid().optional().or(z.literal("")),
  expectedCompletionAt: z.string().optional().or(z.literal("")),
});

export const updateRepairStatusSchema = z.object({
  toStatus: z.enum(REPAIR_STATUSES),
  note: z.string().trim().max(1000).optional().or(z.literal("")),
  visibility: z.enum(["customer", "internal"]).default("customer"),
  collectionInstructions: z.string().trim().max(500).optional().or(z.literal("")),
});

export const addRepairNoteSchema = z.object({
  visibility: z.enum(["customer", "internal"]),
  title: z.string().trim().min(2, "Title is required").max(140),
  message: z.string().trim().min(2, "Update message is required").max(1500),
});

export const estimateItemInputSchema = z.object({
  item_type: z.enum(["labour", "part", "additional"]),
  description: z.string().trim().min(2, "Item description is required").max(200),
  quantity: z.coerce.number().int().min(1).max(1000),
  unit_price_rupees: z.coerce.number().min(0).max(10000000),
});

export const createEstimateSchema = z.object({
  diagnosisNotes: z.string().trim().min(5, "Diagnosis notes are required").max(2000),
  suggestedWork: z.string().trim().min(5, "Suggested work is required").max(2000),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
  items: z.array(estimateItemInputSchema).min(1, "Add at least one estimate item"),
  submitForReview: z.boolean().default(true),
});

export const transferRequestSchema = z.object({
  toTechnicianId: z.string().uuid("Select a valid recipient technician"),
  reason: z.string().trim().min(5, "Provide a clear reason for transfer").max(500),
});

export const otpSendSchema = z.object({
  phone: z.string().trim().min(8, "Enter your registered mobile number").max(20),
});

export const otpVerifySchema = z.object({
  phone: z.string().trim().min(8).max(20),
  otp: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code"),
});

export const customerEstimateDecisionSchema = z.object({
  estimateId: z.string().uuid(),
  decision: z.enum(["approved", "rejected", "clarification_requested"]),
  customerNote: z.string().trim().max(1000).optional().or(z.literal("")),
});

export const shopSettingsSchema = z.object({
  name: z.string().trim().min(2).max(120),
  contactPhone: z.string().trim().min(8).max(20),
  contactEmail: z.string().trim().email().optional().or(z.literal("")),
  address: z.string().trim().max(300).optional().or(z.literal("")),
  jobPrefix: z.string().trim().regex(/^[A-Z0-9]{2,6}$/, "Prefix must be 2–6 uppercase letters/digits"),
});
