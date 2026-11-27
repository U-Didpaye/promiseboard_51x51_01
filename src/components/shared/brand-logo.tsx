import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

export function BrandLogo({
  href = "/",
  dark = false,
  compact = false,
  className,
}: {
  href?: string;
  dark?: boolean;
  compact?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn("inline-flex items-center gap-2.5 group", className)}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-pb-primary text-white shadow-xs transition-colors group-hover:bg-pb-secondary">
        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
      </span>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span
            className={cn(
              "text-base font-semibold tracking-tight",
              dark ? "text-white" : "text-pb-text"
            )}
          >
            PromiseBoard
          </span>
          <span
            className={cn(
              "text-[11px] font-medium",
              dark ? "text-pb-light-green/75" : "text-pb-muted"
            )}
          >
            Every repair. One clear update.
          </span>
        </span>
      )}
    </Link>
  );
}
