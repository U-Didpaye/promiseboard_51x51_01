"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Check, ShieldAlert, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { TransferStatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { formatDateTime } from "@/lib/utils";
import type { TransferStatus } from "@/lib/constants";
import type { ShopRole } from "@/types/database";

export interface TransferViewItem {
  id: string;
  repairJobId: string;
  jobCode: string;
  fromTechId: string;
  fromTechName: string;
  toTechId: string;
  toTechName: string;
  requestedBy: string;
  reason: string;
  status: TransferStatus;
  responseNote: string | null;
  isOwnerOverride: boolean;
  requestedAt: string;
}

export function TransfersList({
  transfers,
  currentUserId,
  role,
}: {
  transfers: TransferViewItem[];
  currentUserId: string;
  role: ShopRole;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const handleResolve = async (
    id: string,
    action: "accept" | "reject" | "cancel" | "override_approve" | "override_reject"
  ) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/transfers/${id}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data.error || "Could not process transfer");
        return;
      }
      toast.success("Transfer request updated");
      router.refresh();
    } catch {
      toast.error("Network error");
    } finally {
      setBusyId(null);
    }
  };

  if (transfers.length === 0) {
    return (
      <EmptyState
        icon={ArrowLeftRight}
        title="No transfer requests"
        description="Technician-to-technician handover requests will appear here with full audit history."
      />
    );
  }

  return (
    <div className="space-y-3">
      {transfers.map((t) => {
        const isPending = t.status === "pending";
        const isRecipient = t.toTechId === currentUserId;
        const isRequester = t.requestedBy === currentUserId;
        const detailHref =
          role === "owner"
            ? `/owner/repairs/${t.repairJobId}`
            : `/technician/jobs/${t.repairJobId}`;

        return (
          <Card key={t.id}>
            <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={detailHref}
                    className="font-mono text-sm font-semibold text-pb-primary hover:underline"
                  >
                    {t.jobCode}
                  </Link>
                  <TransferStatusBadge status={t.status} />
                  {t.isOwnerOverride ? (
                    <span className="text-xs font-medium text-pb-warning">
                      Owner Override
                    </span>
                  ) : null}
                </div>
                <p className="text-sm text-pb-text">
                  <strong>{t.fromTechName}</strong> →{" "}
                  <strong>{t.toTechName}</strong>
                </p>
                <p className="text-sm text-pb-muted">Reason: {t.reason}</p>
                {t.responseNote ? (
                  <p className="text-xs text-pb-muted">
                    Note: {t.responseNote}
                  </p>
                ) : null}
                <p className="text-xs text-pb-muted tabular-nums">
                  Requested {formatDateTime(t.requestedAt)}
                </p>
              </div>

              {isPending ? (
                <div className="flex flex-wrap gap-2">
                  {isRecipient ? (
                    <>
                      <Button
                        size="sm"
                        disabled={busyId === t.id}
                        onClick={() => handleResolve(t.id, "accept")}
                      >
                        <Check className="h-3.5 w-3.5" />
                        Accept
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={busyId === t.id}
                        onClick={() => handleResolve(t.id, "reject")}
                      >
                        <X className="h-3.5 w-3.5" />
                        Reject
                      </Button>
                    </>
                  ) : null}

                  {isRequester ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === t.id}
                      onClick={() => handleResolve(t.id, "cancel")}
                    >
                      Cancel Request
                    </Button>
                  ) : null}

                  {role === "owner" ? (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busyId === t.id}
                        onClick={() => handleResolve(t.id, "override_approve")}
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Override Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyId === t.id}
                        onClick={() => handleResolve(t.id, "override_reject")}
                      >
                        Override Reject
                      </Button>
                    </>
                  ) : null}
                </div>
              ) : null}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
