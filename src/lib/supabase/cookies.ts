import type { CookieOptions } from "@supabase/ssr";

/**
 * Shared cookie options for the Supabase SSR server clients.
 *
 * Authentication is performed exclusively through Server Actions and Route
 * Handlers, so tokens never need to be read by browser JavaScript. Marking the
 * session cookies HttpOnly keeps them out of reach of client scripts.
 */
export const SUPABASE_COOKIE_OPTIONS: CookieOptions = {
  path: "/",
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  httpOnly: true,
};
