import crypto from "crypto";

export function generateSecureToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function generateAccessPin(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function safeCompareHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getSessionSecret(): string {
  const secret = process.env.CUSTOMER_SESSION_SECRET;
  if (secret && secret.length >= 32) {
    return secret;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "CUSTOMER_SESSION_SECRET must be configured in production (minimum 32 characters)."
    );
  }

  if (secret && secret.length >= 16) {
    return secret;
  }

  // Local development / test-only fallback when CUSTOMER_SESSION_SECRET is not set
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY || "dev-only-local-session-secret-32chars"
  );
}

export function signCustomerSessionId(sessionId: string, expMs: number): string {
  const payload = `${sessionId}.${expMs}`;
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySignedCustomerSession(
  cookieValue: string | undefined
): { sessionId: string; expMs: number } | null {
  if (!cookieValue) return null;
  const parts = cookieValue.split(".");
  if (parts.length !== 3) return null;
  const [sessionId, expStr, sig] = parts;
  const expMs = Number(expStr);
  if (!sessionId || !Number.isFinite(expMs) || Date.now() > expMs) {
    return null;
  }
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(`${sessionId}.${expStr}`)
    .digest("base64url");
  if (!safeCompareHex(sig, expectedSig)) return null;
  return { sessionId, expMs };
}
