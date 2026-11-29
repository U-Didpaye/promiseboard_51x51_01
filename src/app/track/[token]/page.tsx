import { Clock, MapPin, Phone, ShieldAlert, Smartphone } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getVerifiedCustomerSession,
  resolveActiveTrackingToken,
} from "@/lib/tracking/customer-session";
import { BrandLogo } from "@/components/shared/brand-logo";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RepairStatusBadge } from "@/components/shared/status-badge";
import { RepairTimeline } from "@/components/repairs/repair-timeline";
import { CustomerPinGate } from "@/components/tracking/customer-pin-gate";
import { CustomerEstimateDecision } from "@/components/tracking/customer-estimate-decision";
import {
  DEVICE_CATEGORY_LABELS,
  type DeviceCategory,
  type RepairStatus,
} from "@/lib/constants";
import { getRemainingRetentionDays } from "@/lib/domain/repair-rules";
import { formatDate } from "@/lib/utils";
import type { Estimate, EstimateItem, RepairUpdate } from "@/types/database";

export default async function CustomerTrackingPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const tokenCheck = await resolveActiveTrackingToken(token);

  if (!tokenCheck.valid) {
    return (
      <div className="min-h-screen flex flex-col bg-pb-bg">
        <header className="border-b border-pb-border bg-white">
          <div className="mx-auto flex h-16 max-w-2xl items-center px-4">
            <BrandLogo href="/" />
          </div>
        </header>
        <main className="flex flex-1 items-center justify-center px-4 py-12">
          <Card className="w-full max-w-md text-center">
            <CardContent className="p-8 space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#fdf0f0] text-pb-error">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <h1 className="text-lg font-semibold">
                {tokenCheck.reason === "expired"
                  ? "Tracking Link Expired"
                  : tokenCheck.reason === "unconfigured"
                    ? "Service Unavailable"
                    : "Tracking Link Unavailable"}
              </h1>
              <p className="text-sm text-pb-muted">
                {tokenCheck.reason === "expired"
                  ? "This repair's 15-day post-closure retention window has ended, and customer-identifiable records have been removed."
                  : tokenCheck.reason === "unconfigured"
                    ? "Supabase credentials are not configured on this environment."
                    : "This tracking link is invalid or has been revoked. Contact the repair shop for assistance."}
              </p>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  const session = await getVerifiedCustomerSession(token);
  const shop = tokenCheck.shop!;

  if (!session) {
    return (
      <div className="min-h-screen flex flex-col bg-pb-bg">
        <header className="border-b border-pb-border bg-white">
          <div className="mx-auto flex h-16 max-w-2xl items-center px-4">
            <BrandLogo href="/" />
          </div>
        </header>
        <main className="flex flex-1 items-center justify-center px-4 py-10">
          <CustomerPinGate
            token={token}
            shopName={shop.name}
            shopPhone={shop.contact_phone}
          />
        </main>
      </div>
    );
  }

  // Verified customer: fetch ONLY customer-visible data for this specific repair
  const admin = createAdminClient();
  const [{ data: job }, { data: updates }, { data: estimates }] =
    await Promise.all([
      admin
        .from("repair_jobs")
        .select(
          "id, job_code, status, reported_problem, collection_instructions, expected_completion_at, closed_at, retention_expires_at, devices(category, brand, model)"
        )
        .eq("id", session.repairJobId)
        .single(),
      admin
        .from("repair_updates")
        .select("*")
        .eq("repair_job_id", session.repairJobId)
        .eq("visibility", "customer")
        .order("created_at", { ascending: true }),
      admin
        .from("estimates")
        .select("*, estimate_items(*)")
        .eq("repair_job_id", session.repairJobId)
        .in("status", [
          "published",
          "awaiting_customer_decision",
          "approved",
          "rejected",
        ])
        .order("version_number", { ascending: false })
        .limit(1),
    ]);

  if (!job) return null;

  const device = job.devices as unknown as {
    category: DeviceCategory;
    brand: string;
    model: string;
  } | null;

  const activeEstimate = (estimates?.[0] ?? null) as
    | (Estimate & { estimate_items?: EstimateItem[] })
    | null;
  const remainingDays = getRemainingRetentionDays(job.retention_expires_at);

  return (
    <div className="min-h-screen flex flex-col bg-pb-bg">
      <header className="border-b border-pb-border bg-pb-deep text-white">
        <div className="mx-auto flex max-w-2xl flex-col gap-2 px-4 py-5">
          <div className="flex items-center justify-between">
            <BrandLogo href="/" dark />
            <span className="font-mono text-sm font-semibold text-pb-lime">
              {job.job_code}
            </span>
          </div>
          <div className="pt-2 border-t border-white/10 text-xs text-pb-light-green/80 flex flex-wrap gap-x-4 gap-y-1">
            <span className="font-semibold text-white">{shop.name}</span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Phone className="h-3 w-3" />
              {shop.contact_phone}
            </span>
            {shop.address ? (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3" />
                {shop.address}
              </span>
            ) : null}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 space-y-5 px-4 py-6">
        {/* Status Summary Card */}
        <Card>
          <CardContent className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-pb-primary" />
                <span className="font-semibold text-pb-text">
                  {device?.brand} {device?.model}
                </span>
              </div>
              <RepairStatusBadge status={job.status as RepairStatus} />
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs border-t border-pb-border pt-3">
              <div>
                <span className="text-pb-muted">Category</span>
                <p className="font-medium text-pb-text mt-0.5">
                  {device ? DEVICE_CATEGORY_LABELS[device.category] : "—"}
                </p>
              </div>
              <div>
                <span className="text-pb-muted">Expected Completion</span>
                <p className="font-medium text-pb-text mt-0.5 tabular-nums">
                  {formatDate(job.expected_completion_at)}
                </p>
              </div>
            </div>

            <div className="border-t border-pb-border pt-3 text-sm">
              <p className="text-xs uppercase tracking-wider text-pb-muted">
                Reported Issue
              </p>
              <p className="mt-1 text-pb-text">{job.reported_problem}</p>
            </div>

            {job.collection_instructions ? (
              <div className="rounded-lg bg-pb-light-green p-3.5 text-sm text-pb-dark">
                <strong>Collection Instructions:</strong>{" "}
                {job.collection_instructions}
              </div>
            ) : null}

            {remainingDays !== null ? (
              <div className="flex items-center gap-2 text-xs text-pb-muted pt-1">
                <Clock className="h-3.5 w-3.5 text-pb-warning" />
                <span>
                  This tracking page remains available for {remainingDays} more
                  day{remainingDays === 1 ? "" : "s"} under our 15-day
                  post-closure retention policy.
                </span>
              </div>
            ) : null}
          </CardContent>
        </Card>

        {/* Active Quotation */}
        {activeEstimate ? (
          <CustomerEstimateDecision
            token={token}
            estimate={activeEstimate}
            items={activeEstimate.estimate_items ?? []}
          />
        ) : null}

        {/* Customer-Visible Timeline */}
        <Card>
          <CardHeader>
            <CardTitle>Repair Timeline</CardTitle>
          </CardHeader>
          <CardContent>
            <RepairTimeline
              updates={(updates ?? []) as RepairUpdate[]}
              showInternal={false}
            />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
