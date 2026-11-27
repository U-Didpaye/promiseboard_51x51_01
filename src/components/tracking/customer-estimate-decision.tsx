"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, HelpCircle, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { EstimateStatusBadge } from "@/components/shared/status-badge";
import { formatINRFromPaise } from "@/lib/utils";
import type { Estimate, EstimateItem } from "@/types/database";

export function CustomerEstimateDecision({
  token,
  estimate,
  items,
}: {
  token: string;
  estimate: Estimate;
  items: EstimateItem[];
}) {
  const router = useRouter();
  const [note, setNote] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const canDecide = ["published", "awaiting_customer_decision"].includes(
    estimate.status
  );

  const submitDecision = async (
    decision: "approved" | "rejected" | "clarification_requested"
  ) => {
    setSubmitting(true);
    try {
      const res = await fetch(`/api/track/${token}/estimate-decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          estimateId: estimate.id,
          decision,
          customerNote: note,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data.error || "Could not record your response");
        return;
      }
      toast.success("Your quotation response has been recorded");
      setNote("");
      router.refresh();
    } catch {
      toast.error("Network error submitting decision");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="border-pb-primary/35">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <div>
          <CardTitle>Quotation v{estimate.version_number}</CardTitle>
        </div>
        <EstimateStatusBadge status={estimate.status} />
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1 text-sm">
          <p>
            <strong>Diagnosis:</strong> {estimate.diagnosis_notes}
          </p>
          <p className="text-pb-muted">
            <strong>Work Scope:</strong> {estimate.suggested_work}
          </p>
        </div>

        <div className="rounded-lg border border-pb-border divide-y divide-pb-border text-sm">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between px-3.5 py-2.5"
            >
              <div>
                <p className="font-medium">{item.description}</p>
                <p className="text-xs text-pb-muted capitalize">
                  {item.item_type} · Qty {item.quantity}
                </p>
              </div>
              <span className="font-medium tabular-nums">
                {formatINRFromPaise(item.total_paise)}
              </span>
            </div>
          ))}
          <div className="flex items-center justify-between bg-pb-light-green/50 px-3.5 py-3 font-semibold text-pb-dark">
            <span>Total Estimate</span>
            <span className="text-base tabular-nums">
              {formatINRFromPaise(estimate.total_paise)}
            </span>
          </div>
        </div>

        {estimate.notes ? (
          <p className="text-xs text-pb-muted">Note: {estimate.notes}</p>
        ) : null}

        {canDecide ? (
          <div className="space-y-3 pt-2 border-t border-pb-border">
            <Textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional note or question for the shop..."
            />
            <div className="grid gap-2 sm:grid-cols-3">
              <Button
                className="h-11"
                disabled={submitting}
                onClick={() => submitDecision("approved")}
              >
                <Check className="h-4 w-4" />
                Approve
              </Button>
              <Button
                variant="outline"
                className="h-11"
                disabled={submitting}
                onClick={() => submitDecision("clarification_requested")}
              >
                <HelpCircle className="h-4 w-4" />
                Ask Question
              </Button>
              <Button
                variant="destructive"
                className="h-11"
                disabled={submitting}
                onClick={() => submitDecision("rejected")}
              >
                <X className="h-4 w-4" />
                Reject
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
