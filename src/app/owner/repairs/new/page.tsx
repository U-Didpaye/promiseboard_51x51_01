import { requireStaffRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { NewRepairForm } from "@/components/repairs/new-repair-form";

export default async function NewRepairPage() {
  const ctx = await requireStaffRole("owner");
  const supabase = await createClient();

  const { data: techRows } = await supabase
    .from("shop_members")
    .select("user_id, specialization, profiles(full_name)")
    .eq("shop_id", ctx.shop.id)
    .eq("role", "technician")
    .eq("is_active", true);

  const technicians = (techRows ?? []).map((t) => ({
    userId: t.user_id,
    name:
      (t.profiles as unknown as { full_name?: string } | null)?.full_name ||
      "Technician",
    specialization: t.specialization,
  }));

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Register New Repair
        </h1>
        <p className="text-sm text-pb-muted">
          Log customer, device, and intake details to generate a collision-safe
          job ID and secure customer tracking link.
        </p>
      </div>

      <NewRepairForm shopName={ctx.shop.name} technicians={technicians} />
    </div>
  );
}
