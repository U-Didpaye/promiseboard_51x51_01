import { requireStaffRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  WorkspaceShell,
  type NavItem,
} from "@/components/layout/workspace-shell";

export default async function TechnicianLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await requireStaffRole("technician");
  const supabase = await createClient();

  const [{ count: unreadCount }, { count: incomingTransfers }] =
    await Promise.all([
      supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("recipient_user_id", ctx.userId)
        .eq("channel", "in_app")
        .eq("status", "unread"),
      supabase
        .from("job_transfer_requests")
        .select("id", { count: "exact", head: true })
        .eq("shop_id", ctx.shop.id)
        .eq("to_technician_id", ctx.userId)
        .eq("status", "pending"),
    ]);

  const navItems: NavItem[] = [
    { label: "Overview", href: "/technician/dashboard", icon: "dashboard" },
    { label: "My Assigned Jobs", href: "/technician/jobs", icon: "repairs" },
    {
      label: "Transfer Requests",
      href: "/technician/transfers",
      icon: "transfers",
      badgeCount: incomingTransfers ?? 0,
    },
    {
      label: "Notifications",
      href: "/technician/notifications",
      icon: "notifications",
      badgeCount: unreadCount ?? 0,
    },
    { label: "Profile", href: "/technician/profile", icon: "profile" },
  ];

  return (
    <WorkspaceShell
      shopName={ctx.shop.name}
      userName={ctx.profile.full_name}
      roleLabel="Technician"
      navItems={navItems}
      unreadNotifications={unreadCount ?? 0}
    >
      {children}
    </WorkspaceShell>
  );
}
