import { NextResponse } from "next/server";
import { runRetentionCleanup } from "@/lib/retention/cleanup";
import { getStaffContext } from "@/lib/auth/session";
import { safeCompareHex } from "@/lib/security/crypto";

async function isCronAuthorized(request: Request): Promise<boolean> {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (cronSecret && authHeader?.startsWith("Bearer ")) {
    const provided = authHeader.slice("Bearer ".length).trim();
    if (safeCompareHex(provided, cronSecret)) {
      return true;
    }
  }

  const ctx = await getStaffContext();
  return Boolean(ctx && ctx.role === "owner");
}

async function handleRetentionCron(request: Request) {
  const authorized = await isCronAuthorized(request);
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

export async function GET(request: Request) {
  return handleRetentionCron(request);
}

export async function POST(request: Request) {
  return handleRetentionCron(request);
}
