import { NextResponse } from "next/server";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { registerShopSchema } from "@/lib/validations/schemas";
import { normalizePhone } from "@/lib/utils";
import { generateSecureToken } from "@/lib/security/crypto";

export async function POST(request: Request) {
  if (!isAdminClientConfigured()) {
    return NextResponse.json(
      {
        error:
          "Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to .env.local.",
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const parsed = registerShopSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const admin = createAdminClient();

  const { data: userData, error: userError } = await admin.auth.admin.createUser({
    email: data.email.toLowerCase(),
    password: data.password,
    email_confirm: true,
    user_metadata: {
      full_name: data.ownerName,
    },
  });

  if (userError || !userData.user) {
    return NextResponse.json(
      { error: userError?.message || "Could not create owner account" },
      { status: 400 }
    );
  }

  const userId = userData.user.id;
  const normalizedMobile = normalizePhone(data.mobileNumber);
  const normalizedShopPhone = normalizePhone(data.shopPhone);

  const { error: profileError } = await admin.from("profiles").insert({
    id: userId,
    full_name: data.ownerName,
    email: data.email.toLowerCase(),
    phone: normalizedMobile,
  });

  if (profileError) {
    await admin.auth.admin.deleteUser(userId);
    return NextResponse.json(
      { error: "Failed to initialize owner profile" },
      { status: 500 }
    );
  }

  const baseSlug = data.shopName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  const slug = `${baseSlug || "shop"}-${generateSecureToken(3).toLowerCase()}`;

  const { data: shop, error: shopError } = await admin
    .from("shops")
    .insert({
      name: data.shopName,
      slug,
      contact_phone: normalizedShopPhone,
      contact_email: data.email.toLowerCase(),
      address: data.shopAddress || null,
      currency: "INR",
    })
    .select("*")
    .single();

  if (shopError || !shop) {
    await admin.auth.admin.deleteUser(userId);
    return NextResponse.json(
      { error: "Failed to create shop profile" },
      { status: 500 }
    );
  }

  const { error: memberError } = await admin.from("shop_members").insert({
    shop_id: shop.id,
    user_id: userId,
    role: "owner",
    specialization: "multiple",
    is_active: true,
  });

  if (memberError) {
    await admin.from("shops").delete().eq("id", shop.id);
    await admin.auth.admin.deleteUser(userId);
    return NextResponse.json(
      { error: "Failed to link owner membership" },
      { status: 500 }
    );
  }

  await admin.from("audit_logs").insert({
    shop_id: shop.id,
    actor_id: userId,
    actor_role: "owner",
    action: "shop_registered",
    entity_type: "shop",
    entity_id: shop.id,
    metadata: { shop_name: shop.name },
  });

  return NextResponse.json(
    {
      ok: true,
      shopId: shop.id,
      message: "Shop registered successfully. Please sign in.",
    },
    { status: 201 }
  );
}
