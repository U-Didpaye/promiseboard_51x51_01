import { Lock, MessageSquare } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/utils";
import type { RepairUpdate } from "@/types/database";

export function RepairTimeline({
  updates,
  showInternal = true,
}: {
  updates: RepairUpdate[];
  showInternal?: boolean;
}) {
  const visibleUpdates = showInternal
    ? updates
    : updates.filter((u) => u.visibility === "customer");

  if (visibleUpdates.length === 0) {
    return (
      <p className="text-sm text-pb-muted py-4">
        No updates recorded for this repair yet.
      </p>
    );
  }

  return (
    <ol className="relative space-y-5 border-l-2 border-pb-border pl-5 ml-2">
      {visibleUpdates.map((item) => {
        const isInternal = item.visibility === "internal";
        return (
          <li key={item.id} className="relative">
            <span
              className={`absolute -left-[27px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-white ${
                isInternal ? "bg-pb-warning" : "bg-pb-primary"
              }`}
              aria-hidden="true"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold text-pb-text">
                  {item.title}
                </p>
                {showInternal ? (
                  isInternal ? (
                    <Badge variant="warning" className="text-[11px]">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      Internal Note
                    </Badge>
                  ) : (
                    <Badge variant="default" className="text-[11px]">
                      <MessageSquare className="h-3 w-3" aria-hidden="true" />
                      Customer Visible
                    </Badge>
                  )
                ) : null}
              </div>
              <time className="text-xs text-pb-muted tabular-nums">
                {formatDateTime(item.created_at)}
              </time>
            </div>
            {item.message ? (
              <p className="mt-1 text-sm text-pb-muted leading-relaxed whitespace-pre-line">
                {item.message}
              </p>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
