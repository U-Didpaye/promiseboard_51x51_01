import { requireStaffRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  WorkspaceShell,
  type NavItem,
} from "@/components/layout/workspace-shell";

export default async function OwnerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await requireStaffRole("owner");
  const supabase = await createClient();

  const [{ count: unreadCount }, { count: pendingTransfers }, { count: pendingQuotes }] =
    await Promise.all([
      supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("shop_id", ctx.shop.id)
        .eq("channel", "in_app")
        .eq("status", "unread"),
      supabase
        .from("job_transfer_requests")
        .select("id", { count: "exact", head: true })
        .eq("shop_id", ctx.shop.id)
        .eq("status", "pending"),
      supabase
        .from("estimates")
        .select("id", { count: "exact", head: true })
        .eq("shop_id", ctx.shop.id)
        .eq("status", "pending_owner_review"),
    ]);

  const navItems: NavItem[] = [
    { label: "Overview", href: "/owner/dashboard", icon: "dashboard" },
    { label: "All Repairs", href: "/owner/repairs", icon: "repairs" },
    { label: "New Repair", href: "/owner/repairs/new", icon: "new-repair" },
    { label: "Technicians", href: "/owner/technicians", icon: "technicians" },
    { label: "Customers", href: "/owner/customers", icon: "customers" },
    {
      label: "Quotations",
      href: "/owner/quotations",
      icon: "quotations",
      badgeCount: pendingQuotes ?? 0,
    },
    {
      label: "Transfer Management",
      href: "/owner/transfers",
      icon: "transfers",
      badgeCount: pendingTransfers ?? 0,
    },
    { label: "Reports", href: "/owner/reports", icon: "reports" },
    {
      label: "Notifications",
      href: "/owner/notifications",
      icon: "notifications",
      badgeCount: unreadCount ?? 0,
    },
    { label: "Settings", href: "/owner/settings", icon: "settings" },
  ];

  return (
    <WorkspaceShell
      shopName={ctx.shop.name}
      userName={ctx.profile.full_name}
      roleLabel="Owner"
      navItems={navItems}
      unreadNotifications={unreadCount ?? 0}
    >
      {children}
    </WorkspaceShell>
  );
}
