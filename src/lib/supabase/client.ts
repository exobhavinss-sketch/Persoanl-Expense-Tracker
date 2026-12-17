import { createBrowserClient } from "@supabase/ssr";
import { getPublicSupabaseEnv } from "@/lib/config/env";

/**
 * Browser client for public/anonymous Supabase operations.
 *
 * Phase 5 authentication runs through server-side actions and route handlers
 * using HttpOnly session cookies, so this client is not used for sign-in,
 * password recovery or session management.
 */
export function createClient() {
  const { url, publishableKey } = getPublicSupabaseEnv();

  return createBrowserClient(url, publishableKey, {
    cookieOptions: {
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    },
  });
}
