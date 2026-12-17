import { NextResponse, type NextRequest } from "next/server";
import { AUTH_ROUTES } from "@/lib/auth/routes";
import { createClient } from "@/lib/supabase/server";

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0",
  Expires: "0",
  Pragma: "no-cache",
} as const;

function redirectTo(
  request: NextRequest,
  pathname: string,
  query?: Record<string, string>,
): NextResponse {
  const url = new URL(pathname, request.url);

  if (query) {
    Object.entries(query).forEach(([key, value]) =>
      url.searchParams.set(key, value),
    );
  }

  const response = NextResponse.redirect(url);
  Object.entries(NO_STORE_HEADERS).forEach(([key, value]) =>
    response.headers.set(key, value),
  );

  return response;
}

function invalidLinkRedirect(request: NextRequest): NextResponse {
  return redirectTo(request, AUTH_ROUTES.forgotPassword, {
    error: "invalid_link",
  });
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const providerError = searchParams.get("error") ?? searchParams.get("error_code");

  if (providerError) {
    return invalidLinkRedirect(request);
  }

  if (!code && !(tokenHash && type === "recovery")) {
    return invalidLinkRedirect(request);
  }

  try {
    const supabase = await createClient();

    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);

      if (error) {
        return invalidLinkRedirect(request);
      }
    } else if (tokenHash) {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: "recovery",
      });

      if (error) {
        return invalidLinkRedirect(request);
      }
    }

    return redirectTo(request, AUTH_ROUTES.resetPassword);
  } catch {
    return invalidLinkRedirect(request);
  }
}
