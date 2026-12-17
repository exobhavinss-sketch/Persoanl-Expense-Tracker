import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicSupabaseEnv } from "@/lib/config/env";
import {
  isAuthCallbackPath,
  isAuthEntryPath,
  isProtectedPath,
} from "@/lib/auth/routes";
import { SUPABASE_COOKIE_OPTIONS } from "@/lib/supabase/cookies";

const AUTH_CACHE_HEADERS = ["cache-control", "expires", "pragma"] as const;

function redirectWithSessionCookies(
  target: URL,
  source: NextResponse,
): NextResponse {
  const response = NextResponse.redirect(target);

  source.cookies.getAll().forEach((cookie) => {
    const { name, value, ...options } = cookie;
    response.cookies.set(name, value, options);
  });

  for (const header of AUTH_CACHE_HEADERS) {
    const value = source.headers.get(header);

    if (value) {
      response.headers.set(header, value);
    }
  }

  return response;
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Auth callbacks exchange one-time codes with cookies directly. Skip session
  // refresh so the PKCE verifier cookie is left untouched for the route handler.
  if (isAuthCallbackPath(pathname)) {
    return NextResponse.next();
  }

  const { url, publishableKey } = getPublicSupabaseEnv();

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(url, publishableKey, {
    cookieOptions: SUPABASE_COOKIE_OPTIONS,
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );

        supabaseResponse = NextResponse.next({ request });

        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );

        Object.entries(headers).forEach(([key, value]) =>
          supabaseResponse.headers.set(key, value),
        );
      },
    },
  });

  // Validate the session against Supabase Auth and refresh auth cookies before
  // any protected page renders. Never rely on getSession() for authorization.
  let isAuthenticated = false;

  try {
    const { data, error } = await supabase.auth.getUser();
    isAuthenticated = !error && Boolean(data.user);
  } catch {
    isAuthenticated = false;
  }

  // Root entry point routes users to the appropriate first screen.
  if (pathname === "/") {
    return redirectWithSessionCookies(
      new URL(isAuthenticated ? "/dashboard" : "/login", request.url),
      supabaseResponse,
    );
  }

  // Signed-in users should not see the login or forgot-password screens.
  // /reset-password is intentionally exempt so recovery can complete.
  if (isAuthEntryPath(pathname)) {
    if (isAuthenticated) {
      return redirectWithSessionCookies(
        new URL("/dashboard", request.url),
        supabaseResponse,
      );
    }

    return supabaseResponse;
  }

  if (isProtectedPath(pathname) && !isAuthenticated) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", `${pathname}${search}`);

    return redirectWithSessionCookies(loginUrl, supabaseResponse);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - common static image assets
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
