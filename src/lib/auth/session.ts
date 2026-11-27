import { redirect } from "next/navigation";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import type { Profile, Shop, ShopMember, ShopRole } from "@/types/database";

export interface StaffContext {
  userId: string;
  profile: Profile;
  membership: ShopMember;
  shop: Shop;
  role: ShopRole;
}

export async function getStaffContext(): Promise<StaffContext | null> {
  if (!isSupabaseServerConfigured()) {
    return null;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single<Profile>();

  if (!profile) return null;

  const { data: membership } = await supabase
    .from("shop_members")
    .select("*")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .order("created_at", { ascending: true })
    .limit(1)
    .single<ShopMember>();

  if (!membership) return null;

  const { data: shop } = await supabase
    .from("shops")
    .select("*")
    .eq("id", membership.shop_id)
    .single<Shop>();

  if (!shop) return null;

  return {
    userId: user.id,
    profile,
    membership,
    shop,
    role: membership.role,
  };
}

export async function requireStaffRole(requiredRole?: ShopRole): Promise<StaffContext> {
  if (!isSupabaseServerConfigured()) {
    redirect("/login?error=supabase_unconfigured");
  }

  const ctx = await getStaffContext();
  if (!ctx) {
    redirect("/login");
  }

  if (requiredRole && ctx.role !== requiredRole) {
    redirect(ctx.role === "owner" ? "/owner/dashboard" : "/technician/dashboard");
  }

  return ctx;
}
