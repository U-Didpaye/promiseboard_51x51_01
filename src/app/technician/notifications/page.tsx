import { requireStaffRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { NotificationsList } from "@/components/repairs/notifications-list";
import type { NotificationRecord } from "@/types/database";

export default async function TechnicianNotificationsPage() {
  const ctx = await requireStaffRole("technician");
  const supabase = await createClient();

  const { data: notifications } = await supabase
    .from("notifications")
    .select("*")
    .eq("recipient_user_id", ctx.userId)
    .order("created_at", { ascending: false })
    .limit(50);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Notifications</h1>
        <p className="text-sm text-pb-muted">
          Job assignments, transfer updates, and customer quotation decisions.
        </p>
      </div>
      <NotificationsList
        notifications={(notifications ?? []) as NotificationRecord[]}
      />
    </div>
  );
}
