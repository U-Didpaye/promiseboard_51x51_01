"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Shop } from "@/types/database";

export function SettingsForm({
  shop,
  smsConfigured,
  emailConfigured,
}: {
  shop: Shop;
  smsConfigured: boolean;
  emailConfigured: boolean;
}) {
  const router = useRouter();
  const [name, setName] = React.useState(shop.name);
  const [contactPhone, setContactPhone] = React.useState(shop.contact_phone);
  const [contactEmail, setContactEmail] = React.useState(
    shop.contact_email ?? ""
  );
  const [address, setAddress] = React.useState(shop.address ?? "");
  const [jobPrefix, setJobPrefix] = React.useState(shop.job_prefix);
  const [saving, setSaving] = React.useState(false);
  const [runningCleanup, setRunningCleanup] = React.useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/owner/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          contactPhone,
          contactEmail,
          address,
          jobPrefix: jobPrefix.toUpperCase(),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data.error || "Failed to update settings");
        return;
      }
      toast.success("Shop settings saved");
      router.refresh();
    } catch {
      toast.error("Network error saving settings");
    } finally {
      setSaving(false);
    }
  };

  const handleRunRetention = async () => {
    setRunningCleanup(true);
    try {
      const res = await fetch("/api/cron/retention", { method: "POST" });
      const data = (await res.json()) as {
        error?: string;
        summary?: { purgedJobsCount: number; upcomingNotifiedCount: number };
      };
      if (!res.ok) {
        toast.error(data.error || "Retention cleanup failed");
        return;
      }
      toast.success(
        `Retention check complete: ${data.summary?.purgedJobsCount ?? 0} purged, ${data.summary?.upcomingNotifiedCount ?? 0} upcoming notified.`
      );
      router.refresh();
    } catch {
      toast.error("Network error running retention check");
    } finally {
      setRunningCleanup(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <Card>
        <CardHeader>
          <CardTitle>Shop Profile &amp; Job Prefix</CardTitle>
          <CardDescription>
            Currency is locked to INR (₹) to preserve financial integrity across
            historical quotations.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="shopName">Shop Name</Label>
                <Input
                  id="shopName"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="contactPhone">Contact Phone</Label>
                <Input
                  id="contactPhone"
                  required
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="contactEmail">Contact Email</Label>
                <Input
                  id="contactEmail"
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="jobPrefix">Job ID Prefix (2–6 chars)</Label>
                <Input
                  id="jobPrefix"
                  required
                  maxLength={6}
                  value={jobPrefix}
                  onChange={(e) => setJobPrefix(e.target.value.toUpperCase())}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="address">Address</Label>
              <Textarea
                id="address"
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>

            <Button type="submit" disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save Settings"
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-pb-primary" />
            External Integrations Status
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">SMS / OTP Provider (Twilio)</p>
              <p className="text-xs text-pb-muted">
                Required for live customer OTP SMS delivery.
              </p>
            </div>
            <Badge variant={smsConfigured ? "success" : "warning"}>
              {smsConfigured ? "Configured" : "Unconfigured"}
            </Badge>
          </div>
          <div className="flex items-center justify-between border-t border-pb-border pt-3">
            <div>
              <p className="font-medium">Email Provider (Resend)</p>
              <p className="text-xs text-pb-muted">
                Optional for automated technician invitation emails.
              </p>
            </div>
            <Badge variant={emailConfigured ? "success" : "warning"}>
              {emailConfigured ? "Configured" : "Unconfigured"}
            </Badge>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Trash2 className="h-4 w-4 text-pb-primary" />
            15-Day Post-Closure Retention Cleanup
          </CardTitle>
          <CardDescription>
            Scheduled cleanup runs via <code>/api/cron/retention</code>. Active
            repairs are never deleted. Only Delivered or Cancelled repairs past
            their 15-day retention window are purged.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            variant="outline"
            onClick={handleRunRetention}
            disabled={runningCleanup}
          >
            {runningCleanup ? "Running..." : "Run Retention Check Now"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
