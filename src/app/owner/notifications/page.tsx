import { requireStaffRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { NotificationsList } from "@/components/repairs/notifications-list";
import type { NotificationRecord } from "@/types/database";

export default async function OwnerNotificationsPage() {
  const ctx = await requireStaffRole("owner");
  const supabase = await createClient();

  const { data: notifications } = await supabase
    .from("notifications")
    .select("*")
    .eq("shop_id", ctx.shop.id)
    .order("created_at", { ascending: false })
    .limit(50);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Notifications</h1>
        <p className="text-sm text-pb-muted">
          In-app alerts and external SMS/Email delivery audit log for{" "}
          {ctx.shop.name}.
        </p>
      </div>
      <NotificationsList
        notifications={(notifications ?? []) as NotificationRecord[]}
      />
    </div>
  );
}
