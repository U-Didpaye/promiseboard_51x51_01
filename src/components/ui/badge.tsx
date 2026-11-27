import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-pb-light-green text-pb-dark",
        primary: "border-transparent bg-pb-primary text-white",
        secondary: "border-pb-border bg-white text-pb-text",
        success: "border-[#b7e2c8] bg-[#eaf5ee] text-[#103d30]",
        warning: "border-[#f4d7a4] bg-[#fef7ea] text-[#945a0c]",
        destructive: "border-[#f3c2c2] bg-[#fdf0f0] text-[#a32b2b]",
        muted: "border-pb-border bg-[#f2f5f3] text-pb-muted",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
