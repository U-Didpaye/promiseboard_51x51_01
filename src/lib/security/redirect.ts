const SAFE_BASE_ORIGIN = "https://promiseboard.local";

/**
 * Validates that a redirect target is a strictly internal relative path.
 * Rejects external URLs, protocol-relative paths (`//...`), backslashes (`\`),
 * `@` userinfo tricks (`@evil.com`), encoded slash/backslash bypasses, and control characters.
 */
export function sanitizeRedirectPath(
  rawNext: string | null | undefined,
  defaultPath = "/login"
): string {
  if (!rawNext) return defaultPath;

  const trimmed = rawNext.trim();
  if (!trimmed.startsWith("/")) return defaultPath;

  // Reject raw protocol-relative, backslash, userinfo, control chars, or whitespace
  if (
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.includes("\\") ||
    trimmed.includes("@") ||
    /[\u0000-\u001f\u007f\s]/.test(trimmed)
  ) {
    return defaultPath;
  }

  // Reject encoded slash/backslash/control bypass attempts (e.g. %2f, %5c, %0a)
  if (/%2f|%5c|%0[0-9a-f]|%1[0-9a-f]/i.test(trimmed)) {
    return defaultPath;
  }

  let decoded: string;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    return defaultPath;
  }

  if (
    !decoded.startsWith("/") ||
    decoded.startsWith("//") ||
    decoded.includes("\\") ||
    decoded.includes("@") ||
    /[\u0000-\u001f\u007f]/.test(decoded)
  ) {
    return defaultPath;
  }

  try {
    const parsed = new URL(trimmed, SAFE_BASE_ORIGIN);
    if (parsed.origin !== SAFE_BASE_ORIGIN) {
      return defaultPath;
    }
    if (!parsed.pathname.startsWith("/") || parsed.pathname.startsWith("//")) {
      return defaultPath;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return defaultPath;
  }
}
