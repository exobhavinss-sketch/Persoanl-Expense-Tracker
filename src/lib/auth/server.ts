import { cache } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AuthUser = Readonly<{
  id: string;
  email: string | null;
}>;

export type UserProfile = Readonly<{
  id: string;
  fullName: string | null;
  email: string | null;
  avatarUrl: string | null;
  currency: string;
  timezone: string;
  createdAt: string | null;
}>;

type ProfileRow = {
  id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  currency: string;
  timezone: string;
  created_at: string | null;
};

/**
 * Reads and verifies the authenticated user with Supabase Auth. The result is
 * memoised per server request so layouts, pages and actions can all call it
 * without repeating network round-trips.
 */
export const getCurrentUser = cache(async (): Promise<AuthUser | null> => {
  // Supabase Auth checks session expiry with Date.now(). With Partial
  // Prefetching enabled, that synchronous read happens after cookies() has
  // resolved during a runtime prerender, which Next.js rejects as unstable
  // sync IO. Mark the auth read as request-time before calling Supabase.
  await io();

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return null;
    }

    return {
      id: user.id,
      email: user.email ?? null,
    };
  } catch {
    return null;
  }
});

/**
 * Fetches only the signed-in user's profile. Ownership is enforced twice:
 * the query filters by the verified user id and RLS restricts profiles to
 * auth.uid(). Missing or unreadable profiles return null safely.
 */
export const getCurrentProfile = cache(async (): Promise<UserProfile | null> => {
  const user = await getCurrentUser();

  if (!user) {
    return null;
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("profiles")
      .select(
        "id, full_name, email, avatar_url, currency, timezone, created_at",
      )
      .eq("id", user.id)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    const row = data as ProfileRow;

    return {
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      avatarUrl: row.avatar_url,
      currency: row.currency,
      timezone: row.timezone,
      createdAt: row.created_at,
    };
  } catch {
    return null;
  }
});

export async function requireUser(): Promise<AuthUser> {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return user;
}
