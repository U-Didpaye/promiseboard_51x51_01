"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  Settings,
  UserCircle2,
  Users,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/shared/brand-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type NavIconKey =
  | "dashboard"
  | "repairs"
  | "new-repair"
  | "technicians"
  | "customers"
  | "quotations"
  | "transfers"
  | "reports"
  | "notifications"
  | "settings"
  | "profile";

const ICON_MAP: Record<NavIconKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  repairs: Wrench,
  "new-repair": PlusCircle,
  technicians: Users,
  customers: UserCircle2,
  quotations: FileText,
  transfers: ArrowLeftRight,
  reports: BarChart3,
  notifications: Bell,
  settings: Settings,
  profile: UserCircle2,
};

export interface NavItem {
  label: string;
  href: string;
  icon: NavIconKey;
  badgeCount?: number;
}

export function WorkspaceShell({
  shopName,
  userName,
  roleLabel,
  navItems,
  unreadNotifications,
  children,
}: {
  shopName: string;
  userName: string;
  roleLabel: "Owner" | "Technician";
  navItems: NavItem[];
  unreadNotifications: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      toast.success("Signed out");
      router.push("/login");
      router.refresh();
    } catch {
      toast.error("Failed to sign out");
      setSigningOut(false);
    }
  };

  const SidebarContent = (
    <div className="flex h-full flex-col bg-pb-deep text-white">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
        <BrandLogo
          href={roleLabel === "Owner" ? "/owner/dashboard" : "/technician/dashboard"}
          dark
        />
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="rounded-md p-1.5 text-pb-light-green/80 hover:bg-white/10 lg:hidden cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="border-b border-white/10 px-4 py-3.5">
        <p className="text-[11px] font-medium uppercase tracking-wider text-pb-light-green/60">
          Active Shop
        </p>
        <p className="mt-0.5 truncate text-sm font-semibold text-white">
          {shopName}
        </p>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Workspace navigation">
        {navItems.map((item) => {
          const Icon = ICON_MAP[item.icon];
          const isActive =
            pathname === item.href ||
            (item.href !== "/owner/dashboard" &&
              item.href !== "/technician/dashboard" &&
              !(item.href === "/owner/repairs" && pathname === "/owner/repairs/new") &&
              pathname.startsWith(`${item.href}/`));

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                isActive
                  ? "bg-pb-primary text-white"
                  : "text-pb-light-green/80 hover:bg-pb-dark hover:text-white"
              )}
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </span>
              {item.badgeCount && item.badgeCount > 0 ? (
                <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-pb-lime px-1.5 py-0.5 text-[11px] font-semibold text-pb-deep tabular-nums">
                  {item.badgeCount}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-white">
              {userName}
            </p>
            <Badge
              variant="primary"
              className="mt-1 bg-pb-dark text-pb-lime border border-white/10"
            >
              {roleLabel}
            </Badge>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={handleSignOut}
            disabled={signingOut}
            aria-label="Sign out"
            className="text-pb-light-green/80 hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-pb-bg text-pb-text">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:z-30 lg:flex lg:w-64 lg:flex-col">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-pb-deep/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw]">
            {SidebarContent}
          </aside>
        </div>
      ) : null}

      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-pb-border bg-white/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-pb-border p-2 text-pb-text hover:bg-pb-light-green lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-medium text-pb-muted hidden sm:inline">
              {shopName} · {roleLabel} Workspace
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href={
                roleLabel === "Owner"
                  ? "/owner/notifications"
                  : "/technician/notifications"
              }
              aria-label="Notifications"
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg border border-pb-border bg-white text-pb-text hover:bg-pb-light-green transition-colors"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifications > 0 ? (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-pb-primary px-1 text-[10px] font-semibold text-white tabular-nums">
                  {unreadNotifications > 99 ? "99+" : unreadNotifications}
                </span>
              ) : null}
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
