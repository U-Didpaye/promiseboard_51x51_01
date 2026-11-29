import { describe, expect, it } from "vitest";
import {
  createEstimateSchema,
  createRepairSchema,
  customerAccessVerifySchema,
  registerShopSchema,
  transferRequestSchema,
} from "@/lib/validations/schemas";

describe("Zod validation schemas", () => {
  it("validates shop registration", () => {
    const ok = registerShopSchema.safeParse({
      shopName: "Apex Care",
      shopPhone: "+919876543210",
      ownerName: "Ujwal Didpaye",
      email: "owner@example.com",
      mobileNumber: "+919876543210",
      password: "strongpassword1",
    });
    expect(ok.success).toBe(true);

    const shortPass = registerShopSchema.safeParse({
      shopName: "Apex Care",
      shopPhone: "+919876543210",
      ownerName: "Ujwal Didpaye",
      email: "owner@example.com",
      mobileNumber: "+919876543210",
      password: "123",
    });
    expect(shortPass.success).toBe(false);
  });

  it("validates repair creation payload", () => {
    const res = createRepairSchema.safeParse({
      customerName: "Aarav",
      customerPhone: "9876543210",
      deviceCategory: "laptop",
      deviceBrand: "Dell",
      deviceModel: "XPS 13",
      reportedProblem: "Battery drains within 15 minutes",
      priority: "urgent",
    });
    expect(res.success).toBe(true);
  });

  it("validates estimate items and customer access PIN format", () => {
    const est = createEstimateSchema.safeParse({
      diagnosisNotes: "Faulty battery cell",
      suggestedWork: "Replace 52Wh battery",
      items: [
        {
          item_type: "part",
          description: "Dell 52Wh OEM Battery",
          quantity: 1,
          unit_price_rupees: 4200,
        },
      ],
    });
    expect(est.success).toBe(true);

    expect(
      customerAccessVerifySchema.safeParse({ phone: "9876543210", pin: "123456" }).success
    ).toBe(true);
    expect(
      customerAccessVerifySchema.safeParse({ phone: "9876543210", pin: "12ab" }).success
    ).toBe(false);

    expect(
      transferRequestSchema.safeParse({
        toTechnicianId: "00000000-0000-4000-8000-000000000001",
        reason: "Needs BGA rework station",
      }).success
    ).toBe(true);
  });
});
