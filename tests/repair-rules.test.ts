import { describe, expect, it } from "vitest";
import {
  calculateRetentionExpiry,
  canRoleTransitionStatus,
  computeEstimateTotals,
  isRetentionExpired,
  isSpecializationCompatible,
  isValidStatusTransition,
} from "@/lib/domain/repair-rules";

describe("repair status transition rules", () => {
  it("allows valid forward transitions", () => {
    expect(isValidStatusTransition("received", "under_inspection")).toBe(true);
    expect(isValidStatusTransition("under_inspection", "estimate_sent")).toBe(true);
    expect(isValidStatusTransition("quality_testing", "ready_for_collection")).toBe(true);
    expect(isValidStatusTransition("ready_for_collection", "delivered")).toBe(true);
  });

  it("blocks invalid or terminal transitions", () => {
    expect(isValidStatusTransition("received", "delivered")).toBe(false);
    expect(isValidStatusTransition("delivered", "repair_in_progress")).toBe(false);
    expect(isValidStatusTransition("cancelled", "received")).toBe(false);
  });

  it("restricts technician from setting delivered or cancelled directly", () => {
    const resDelivered = canRoleTransitionStatus(
      "technician",
      "ready_for_collection",
      "delivered"
    );
    expect(resDelivered.allowed).toBe(false);

    const resOwnerDelivered = canRoleTransitionStatus(
      "owner",
      "ready_for_collection",
      "delivered"
    );
    expect(resOwnerDelivered.allowed).toBe(true);
  });
});

describe("specialization compatibility", () => {
  it("matches exact specialization or multiple", () => {
    expect(isSpecializationCompatible("laptop", "laptop")).toBe(true);
    expect(isSpecializationCompatible("laptop", "mobile")).toBe(false);
    expect(isSpecializationCompatible("multiple", "mobile")).toBe(true);
  });
});

describe("15-day retention calculation", () => {
  it("adds exactly 15 UTC days from closed_at", () => {
    const closedAt = new Date("2026-11-01T10:00:00.000Z");
    const expiry = calculateRetentionExpiry(closedAt);
    expect(expiry.toISOString()).toBe("2026-11-16T10:00:00.000Z");

    expect(isRetentionExpired(expiry, new Date("2026-11-15T23:59:59.000Z"))).toBe(false);
    expect(isRetentionExpired(expiry, new Date("2026-11-16T10:00:00.000Z"))).toBe(true);
  });
});

describe("estimate totals in integer paise", () => {
  it("sums labour, parts, and additional charges accurately", () => {
    const totals = computeEstimateTotals([
      { item_type: "part", quantity: 1, unit_price_paise: 450000 },
      { item_type: "labour", quantity: 1, unit_price_paise: 120000 },
      { item_type: "additional", quantity: 2, unit_price_paise: 25000 },
    ]);
    expect(totals.parts_paise).toBe(450000);
    expect(totals.labour_paise).toBe(120000);
    expect(totals.additional_paise).toBe(50000);
    expect(totals.total_paise).toBe(620000);
  });
});
