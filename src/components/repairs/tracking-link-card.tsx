"use client";

import * as React from "react";
import { Copy, Link2, Loader2, MessageCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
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
  const [credentials, setCredentials] = React.useState<{
    trackingUrl: string;
    accessPin: string;
  } | null>(null);

  const handleRegenerate = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/repairs/${repairId}/tracking-link`, {
        method: "POST",
      });
      const data = (await res.json()) as {
        error?: string;
        trackingUrl?: string;
        accessPin?: string;
      };
      if (!res.ok || !data.trackingUrl || !data.accessPin) {
        toast.error(data.error || "Could not regenerate tracking credentials");
        return;
      }
      setCredentials({
        trackingUrl: data.trackingUrl,
        accessPin: data.accessPin,
      });
      setConfirmOpen(false);
      toast.success("New tracking link & access PIN generated. Previous access revoked.");
    } catch {
      toast.error("Network error regenerating credentials");
    } finally {
      setLoading(false);
    }
  };

  const digits = customerPhone.replace(/\D/g, "");
  const waPhone = digits.length === 10 ? `91${digits}` : digits;
  const waLinkUrl = credentials
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(
        `Hello from ${shopName}. Here is your updated PromiseBoard tracking link for ${jobCode}: ${credentials.trackingUrl}`
      )}`
    : null;
  const waPinUrl = credentials
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(
        `Hello from ${shopName}. Your new 6-digit PromiseBoard access PIN for ${jobCode} is: ${credentials.accessPin}`
      )}`
    : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Link2 className="h-4 w-4 text-pb-primary" />
          Customer Tracking Credentials
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-xs text-pb-muted leading-relaxed">
          Only one-way hashes of the tracking token and 6-digit access PIN are
          stored. Regenerate credentials below if the customer loses access.
        </p>

        {credentials ? (
          <div className="space-y-3 rounded-lg border border-pb-primary/30 bg-pb-light-green/40 p-3">
            <p className="text-xs font-semibold text-pb-dark">
              New Credentials (shown once — share link &amp; PIN separately)
            </p>
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-pb-muted">
                Tracking Link
              </span>
              <p className="font-mono text-[11px] break-all text-pb-text">
                {credentials.trackingUrl}
              </p>
            </div>
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-pb-muted">
                6-Digit Access PIN
              </span>
              <p className="font-mono text-base font-semibold tracking-[0.25em] text-pb-dark">
                {credentials.accessPin}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  await navigator.clipboard.writeText(credentials.trackingUrl);
                  toast.success("Tracking link copied");
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy Link
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  await navigator.clipboard.writeText(credentials.accessPin);
                  toast.success("Access PIN copied");
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy PIN
              </Button>
              {waLinkUrl ? (
                <a
                  href={waLinkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ size: "sm", variant: "secondary" })}
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp Link
                </a>
              ) : null}
              {waPinUrl ? (
                <a
                  href={waPinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ size: "sm", variant: "secondary" })}
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp PIN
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
          Regenerate Link &amp; PIN
        </Button>

        <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <DialogHeader>
            <DialogTitle>Regenerate Tracking Credentials?</DialogTitle>
            <DialogDescription>
              This will immediately revoke the previous tracking link, old
              access PIN, and any active customer sessions for {jobCode}. You
              will need to share the new link and PIN separately with the
              customer.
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
