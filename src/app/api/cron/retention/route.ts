import { NextResponse } from "next/server";
import { runRetentionCleanup } from "@/lib/retention/cleanup";
import { getStaffContext } from "@/lib/auth/session";
import { safeCompareHex } from "@/lib/security/crypto";

export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  let authorized = false;

  if (cronSecret && authHeader?.startsWith("Bearer ")) {
    const provided = authHeader.slice("Bearer ".length).trim();
    if (safeCompareHex(provided, cronSecret)) {
      authorized = true;
    }
  }

  if (!authorized) {
    const ctx = await getStaffContext();
    if (ctx && ctx.role === "owner") {
      authorized = true;
    }
  }

  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const summary = await runRetentionCleanup();
    return NextResponse.json({ ok: true, summary });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Retention cleanup failed",
      },
      { status: 500 }
    );
  }
}
