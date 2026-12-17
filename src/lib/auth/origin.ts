import { headers } from "next/headers";

function parseOrigin(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }

  try {
    const parsed = new URL(value.trim());

    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }

    if (parsed.username || parsed.password) {
      return null;
    }

    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Derives the application origin for auth redirect URLs from the incoming
 * request. Only the origin is used; callers supply fixed paths. Supabase's
 * redirect URL allowlist is the second line of defence for these URLs.
 */
export async function getRequestOrigin(): Promise<string> {
  const headerStore = await headers();

  const fromOrigin = parseOrigin(headerStore.get("origin"));

  if (fromOrigin) {
    return fromOrigin;
  }

  const forwardedHost = headerStore
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const host = forwardedHost || headerStore.get("host")?.trim();

  if (!host || /[\s/\\]/.test(host)) {
    throw new Error("Unable to determine the application origin.");
  }

  const forwardedProto = headerStore
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  const isLocalHost =
    host.startsWith("localhost") ||
    host.startsWith("127.0.0.1") ||
    host.startsWith("[::1]");

  const protocol =
    forwardedProto === "https" || forwardedProto === "http"
      ? forwardedProto
      : isLocalHost
        ? "http"
        : "https";

  const origin = parseOrigin(`${protocol}://${host}`);

  if (!origin) {
    throw new Error("Unable to determine the application origin.");
  }

  return origin;
}
