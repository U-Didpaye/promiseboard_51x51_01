"use client";

import * as React from "react";
import { Copy, Link2, Loader2, MessageCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function TrackingLinkCard({
  repairId,
  jobCode,
  shopName,
  customerPhone,
  isDisabled,
}: {
  repairId: string;
  jobCode: string;
  shopName: string;
  customerPhone: string;
  isDisabled: boolean;
}) {
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [newUrl, setNewUrl] = React.useState<string | null>(null);

  const handleRegenerate = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/repairs/${repairId}/tracking-link`, {
        method: "POST",
      });
      const data = (await res.json()) as {
        error?: string;
        trackingUrl?: string;
      };
      if (!res.ok || !data.trackingUrl) {
        toast.error(data.error || "Could not regenerate tracking link");
        return;
      }
      setNewUrl(data.trackingUrl);
      setConfirmOpen(false);
      toast.success("New tracking link generated. Previous link revoked.");
    } catch {
      toast.error("Network error regenerating tracking link");
    } finally {
      setLoading(false);
    }
  };

  const digits = customerPhone.replace(/\D/g, "");
  const waPhone = digits.length === 10 ? `91${digits}` : digits;
  const waUrl = newUrl
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(
        `Hello from ${shopName}. Here is your updated PromiseBoard tracking link for ${jobCode}: ${newUrl}`
      )}`
    : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Link2 className="h-4 w-4 text-pb-primary" />
          Customer Tracking Link
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-xs text-pb-muted leading-relaxed">
          For security, only a one-way hash of the tracking token is stored. If
          a customer loses their link, regenerate a new one below.
        </p>

        {newUrl ? (
          <div className="space-y-3 rounded-lg border border-pb-primary/30 bg-pb-light-green/40 p-3">
            <p className="text-xs font-semibold text-pb-dark">
              New Tracking Link (shown once — not sent automatically)
            </p>
            <p className="font-mono text-[11px] break-all text-pb-text">
              {newUrl}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  await navigator.clipboard.writeText(newUrl);
                  toast.success("Tracking link copied");
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy Link
              </Button>
              {waUrl ? (
                <a href={waUrl} target="_blank" rel="noopener noreferrer">
                  <Button size="sm" variant="secondary">
                    <MessageCircle className="h-3.5 w-3.5" />
                    Share via WhatsApp
                  </Button>
                </a>
              ) : null}
            </div>
          </div>
        ) : null}

        <Button
          size="sm"
          variant="outline"
          disabled={isDisabled || loading}
          onClick={() => setConfirmOpen(true)}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Regenerate Tracking Link
        </Button>

        <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <DialogHeader>
            <DialogTitle>Regenerate Tracking Link?</DialogTitle>
            <DialogDescription>
              This will immediately revoke the previous tracking link and any
              active customer verification sessions for {jobCode}. You will need
              to share the new link with the customer manually.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirmOpen(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button onClick={handleRegenerate} disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Regenerating...
                </>
              ) : (
                "Revoke Old & Generate New"
              )}
            </Button>
          </DialogFooter>
        </Dialog>
      </CardContent>
    </Card>
  );
}
