import { PIN_LOCKOUT_MINUTES, PIN_MAX_ATTEMPTS } from "@/lib/constants";
import { safeCompareHex, sha256Hex } from "@/lib/security/crypto";
import { normalizePhone } from "@/lib/utils";

export const GENERIC_CUSTOMER_AUTH_ERROR =
  "Unable to verify access. Check your tracking link, registered mobile number, and 6-digit access PIN.";

export interface PinVerificationInput {
  registeredPhone: string | null | undefined;
  submittedPhone: string;
  storedPinHash: string | null | undefined;
  submittedPin: string;
  failedAttempts: number;
  lockedUntil: string | null | undefined;
  nowMs?: number;
}

export type PinVerificationOutcome =
  | { ok: true }
  | {
      ok: false;
      reason: "locked" | "mismatch";
      nextFailedAttempts: number;
      nextLockedUntil: string | null;
      statusCode: 401 | 429;
      message: string;
    };

export function evaluateCustomerPinVerification(
  input: PinVerificationInput
): PinVerificationOutcome {
  const nowMs = input.nowMs ?? Date.now();

  if (
    input.lockedUntil &&
    new Date(input.lockedUntil).getTime() > nowMs
  ) {
    return {
      ok: false,
      reason: "locked",
      nextFailedAttempts: input.failedAttempts,
      nextLockedUntil: input.lockedUntil,
      statusCode: 429,
      message: "Too many failed verification attempts. Please try again later.",
    };
  }

  const phoneMatches =
    Boolean(input.registeredPhone) &&
    normalizePhone(input.registeredPhone!) === normalizePhone(input.submittedPhone);

  const pinHashMatches =
    Boolean(input.storedPinHash) &&
    safeCompareHex(sha256Hex(input.submittedPin), input.storedPinHash!);

  if (phoneMatches && pinHashMatches) {
    return { ok: true };
  }

  const nextFailedAttempts = input.failedAttempts + 1;
  const shouldLock = nextFailedAttempts >= PIN_MAX_ATTEMPTS;
  const nextLockedUntil = shouldLock
    ? new Date(nowMs + PIN_LOCKOUT_MINUTES * 60 * 1000).toISOString()
    : null;

  return {
    ok: false,
    reason: "mismatch",
    nextFailedAttempts,
    nextLockedUntil,
    statusCode: shouldLock ? 429 : 401,
    message: shouldLock
      ? "Too many failed verification attempts. Please try again later."
      : GENERIC_CUSTOMER_AUTH_ERROR,
  };
}
