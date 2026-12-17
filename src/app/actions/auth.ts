"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AUTH_ROUTES, getSafeNextPath } from "@/lib/auth/routes";
import {
  AUTH_MESSAGES,
  mapLoginError,
  mapPasswordUpdateError,
  mapResetRequestError,
} from "@/lib/auth/errors";
import { getRequestOrigin } from "@/lib/auth/origin";
import { getCurrentUser } from "@/lib/auth/server";
import {
  forgotPasswordSchema,
  getFirstValidationMessage,
  loginSchema,
  normalizeEmail,
  resetPasswordSchema,
} from "@/lib/auth/validation";

export type AuthActionResult = { ok: true } | { ok: false; error: string };

function readField(input: unknown, key: string): string {
  if (typeof input !== "object" || input === null) {
    return "";
  }

  const value = (input as Record<string, unknown>)[key];
  return typeof value === "string" ? value : "";
}

export async function signInAction(
  input: unknown,
): Promise<AuthActionResult> {
  const parsed = loginSchema.safeParse({
    email: normalizeEmail(readField(input, "email")),
    password: readField(input, "password"),
  });

  if (!parsed.success) {
    return { ok: false, error: getFirstValidationMessage(parsed.error) };
  }

  const nextPath = getSafeNextPath(readField(input, "next"));

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    if (error) {
      return { ok: false, error: mapLoginError(error) };
    }
  } catch {
    return { ok: false, error: AUTH_MESSAGES.network };
  }

  redirect(nextPath);
}

export async function requestPasswordResetAction(
  input: unknown,
): Promise<AuthActionResult> {
  const parsed = forgotPasswordSchema.safeParse({
    email: normalizeEmail(readField(input, "email")),
  });

  if (!parsed.success) {
    return { ok: false, error: getFirstValidationMessage(parsed.error) };
  }

  let origin: string;

  try {
    origin = await getRequestOrigin();
  } catch {
    return { ok: false, error: AUTH_MESSAGES.resetRequestFailed };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(
      parsed.data.email,
      {
        redirectTo: `${origin}${AUTH_ROUTES.callback}`,
      },
    );

    if (error) {
      const message = mapResetRequestError(error);

      if (message) {
        return { ok: false, error: message };
      }
    }
  } catch {
    return { ok: false, error: AUTH_MESSAGES.network };
  }

  // Intentionally identical response whether or not the address exists.
  return { ok: true };
}

export async function updatePasswordAction(
  input: unknown,
): Promise<AuthActionResult> {
  const parsed = resetPasswordSchema.safeParse({
    password: readField(input, "password"),
    confirmPassword: readField(input, "confirmPassword"),
  });

  if (!parsed.success) {
    return { ok: false, error: getFirstValidationMessage(parsed.error) };
  }

  const user = await getCurrentUser();

  if (!user) {
    return { ok: false, error: AUTH_MESSAGES.resetSessionExpired };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({
      password: parsed.data.password,
    });

    if (error) {
      return { ok: false, error: mapPasswordUpdateError(error) };
    }

    // Password changed: terminate every Supabase session. If the global
    // revocation request fails, still tear down the local session/cookies.
    try {
      const { error: signOutError } = await supabase.auth.signOut({
        scope: "global",
      });

      if (signOutError) {
        await supabase.auth.signOut({ scope: "local" });
      }
    } catch {
      await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    }

    return { ok: true };
  } catch {
    return { ok: false, error: AUTH_MESSAGES.passwordUpdateFailed };
  }
}

export async function logoutAction(): Promise<void> {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut({ scope: "local" });
  } catch {
    // Best-effort fallback: remove Supabase auth cookies so the browser cannot
    // keep presenting a stale session if sign-out failed unexpectedly.
    try {
      const cookieStore = await cookies();

      cookieStore
        .getAll()
        .filter((cookie) => cookie.name.startsWith("sb-"))
        .forEach((cookie) => cookieStore.delete(cookie.name));
    } catch {
      // The redirect below still forces the proxy to re-validate the session.
    }
  }

  redirect(AUTH_ROUTES.login);
}
