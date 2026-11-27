"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { formatDateTime } from "@/lib/utils";
import type { NotificationRecord } from "@/types/database";

export function NotificationsList({
  notifications,
}: {
  notifications: NotificationRecord[];
}) {
  const router = useRouter();
  const [loadingId, setLoadingId] = React.useState<string | null>(null);

  const markRead = async (id?: string) => {
    setLoadingId(id ?? "all");
    try {
      const res = await fetch("/api/notifications/read", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(id ? { id } : {}),
      });
      if (!res.ok) {
        toast.error("Could not update notifications");
        return;
      }
      toast.success(id ? "Marked as read" : "All notifications marked as read");
      router.refresh();
    } catch {
      toast.error("Network error");
    } finally {
      setLoadingId(null);
    }
  };

  if (notifications.length === 0) {
    return (
      <EmptyState
        icon={Bell}
        title="No notifications yet"
        description="Updates on repair assignments, quotation approvals, transfers, and retention reminders will appear here."
      />
    );
  }

  const hasUnread = notifications.some(
    (n) => n.channel === "in_app" && n.status === "unread"
  );

  return (
    <div className="space-y-4">
      {hasUnread ? (
        <div className="flex justify-end">
          <Button
            variant="outline"
            size="sm"
            onClick={() => markRead()}
            disabled={loadingId === "all"}
          >
            <CheckCheck className="h-4 w-4" />
            Mark all as read
          </Button>
        </div>
      ) : null}

      <div className="space-y-3">
        {notifications.map((n) => {
          const isUnread = n.channel === "in_app" && n.status === "unread";
          return (
            <Card
              key={n.id}
              className={isUnread ? "border-pb-primary/40 bg-pb-light-green/25" : ""}
            >
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-pb-text">
                      {n.title}
                    </p>
                    <Badge variant="muted" className="text-[11px] uppercase">
                      {n.channel.replace("_", " ")}
                    </Badge>
                    {n.status === "unconfigured" ? (
                      <Badge variant="warning" className="text-[11px]">
                        Provider unconfigured
                      </Badge>
                    ) : n.status === "failed" ? (
                      <Badge variant="destructive" className="text-[11px]">
                        Delivery failed
                      </Badge>
                    ) : isUnread ? (
                      <Badge variant="primary" className="text-[11px]">
                        Unread
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-sm text-pb-muted">{n.body}</p>
                  {n.error_message ? (
                    <p className="text-xs text-pb-error">{n.error_message}</p>
                  ) : null}
                  <p className="text-xs text-pb-muted tabular-nums">
                    {formatDateTime(n.created_at)}
                  </p>
                </div>

                {isUnread ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => markRead(n.id)}
                    disabled={loadingId === n.id}
                  >
                    Mark read
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
