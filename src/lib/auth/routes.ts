export const PROTECTED_ROUTE_PREFIXES = [
  "/dashboard",
  "/transactions",
  "/income",
  "/expenses",
  "/budgets",
  "/analytics",
  "/food",
  "/receipts",
  "/settings",
] as const;

export const AUTH_ROUTES = {
  login: "/login",
  forgotPassword: "/forgot-password",
  resetPassword: "/reset-password",
  callback: "/auth/callback",
} as const;

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function isAuthEntryPath(pathname: string): boolean {
  return (
    pathname === AUTH_ROUTES.login || pathname === AUTH_ROUTES.forgotPassword
  );
}

export function isAuthCallbackPath(pathname: string): boolean {
  return pathname === "/auth" || pathname.startsWith("/auth/");
}

/**
 * Accepts only same-origin relative paths that point at one of the app's
 * protected routes. Anything else (absolute URLs, protocol-relative URLs,
 * backslashes, auth pages, unknown paths) falls back to the dashboard.
 */
export function getSafeNextPath(
  value: unknown,
  fallback: string = "/dashboard",
): string {
  if (typeof value !== "string") {
    return fallback;
  }

  const candidate = value.trim();

  if (
    candidate.length === 0 ||
    candidate.length > 2048 ||
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(candidate)
  ) {
    return fallback;
  }

  try {
    const base = "http://app.local";
    const parsed = new URL(candidate, base);

    if (parsed.origin !== base || !isProtectedPath(parsed.pathname)) {
      return fallback;
    }

    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function getSafeNextFromSearchParam(
  value: string | string[] | null | undefined,
): string {
  const candidate = Array.isArray(value) ? value[0] : value;
  return getSafeNextPath(candidate);
}
