import { requireStaffRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  TechniciansManager,
  type PendingInviteRow,
  type TechnicianRow,
} from "@/components/owner/technicians-manager";
import type { Specialization } from "@/lib/constants";

export default async function OwnerTechniciansPage() {
  const ctx = await requireStaffRole("owner");
  const supabase = await createClient();

  const [{ data: members }, { data: invites }, { data: activeJobs }] =
    await Promise.all([
      supabase
        .from("shop_members")
        .select("id, user_id, specialization, is_active, profiles(full_name, email, phone)")
        .eq("shop_id", ctx.shop.id)
        .eq("role", "technician")
        .order("created_at", { ascending: false }),
      supabase
        .from("technician_invitations")
        .select("id, name, email, specialization, expires_at, accepted_at")
        .eq("shop_id", ctx.shop.id)
        .is("accepted_at", null)
        .order("created_at", { ascending: false }),
      supabase
        .from("repair_jobs")
        .select("assigned_technician_id")
        .eq("shop_id", ctx.shop.id)
        .not("status", "in", '("delivered","cancelled")'),
    ]);

  const technicians: TechnicianRow[] = (members ?? []).map((m) => {
    const profile = m.profiles as unknown as {
      full_name?: string;
      email?: string;
      phone?: string | null;
    } | null;
    const activeJobsCount = (activeJobs ?? []).filter(
      (j) => j.assigned_technician_id === m.user_id
    ).length;

    return {
      memberId: m.id,
      userId: m.user_id,
      name: profile?.full_name || "Technician",
      email: profile?.email || "",
      phone: profile?.phone ?? null,
      specialization: m.specialization as Specialization,
      isActive: m.is_active,
      activeJobsCount,
    };
  });

  const pendingInvites: PendingInviteRow[] = (invites ?? []).map((i) => ({
    id: i.id,
    name: i.name,
    email: i.email,
    specialization: i.specialization as Specialization,
    expiresAt: i.expires_at,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Technicians</h1>
        <p className="text-sm text-pb-muted">
          Invite technicians by specialization and manage active shop staff.
        </p>
      </div>
      <TechniciansManager
        technicians={technicians}
        pendingInvites={pendingInvites}
      />
    </div>
  );
}
