const REQUIRED_PUBLIC_ENV = {
  url: "NEXT_PUBLIC_SUPABASE_URL",
  publishableKey: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
} as const;

const PLACEHOLDER_PATTERN =
  /(?:^|[^a-z0-9])(?:your|placeholder|example|changeme|change[_-]?me|replace[_-]?me|todo|xxx+)(?:[^a-z0-9]|$)|your_supabase|supabase_project_url|supabase_publishable_key|<[^>]+>/i;

const LOCAL_HTTP_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export type PublicSupabaseEnv = Readonly<{
  url: string;
  publishableKey: string;
}>;

function readRequiredEnv(name: string, value: string | undefined): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(
      `Missing required environment variable ${name}. Add it to .env.local (see .env.example).`,
    );
  }

  const trimmed = value.trim();

  if (PLACEHOLDER_PATTERN.test(trimmed)) {
    throw new Error(
      `Environment variable ${name} still contains a placeholder value. Replace it with your Supabase project value.`,
    );
  }

  return trimmed;
}

function validateSupabaseUrl(rawUrl: string): string {
  let parsed: URL;

  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(
      "Invalid NEXT_PUBLIC_SUPABASE_URL: expected an absolute URL such as https://<project-ref>.supabase.co.",
    );
  }

  const isLocalHttp =
    parsed.protocol === "http:" && LOCAL_HTTP_HOSTS.has(parsed.hostname);

  if (parsed.protocol !== "https:" && !isLocalHttp) {
    throw new Error(
      "Invalid NEXT_PUBLIC_SUPABASE_URL: the URL must use https (http is allowed only for local Supabase on localhost).",
    );
  }

  if (parsed.username || parsed.password) {
    throw new Error(
      "Invalid NEXT_PUBLIC_SUPABASE_URL: credentials must not be embedded in the URL.",
    );
  }

  if (parsed.search || parsed.hash) {
    throw new Error(
      "Invalid NEXT_PUBLIC_SUPABASE_URL: the URL must not contain a query string or fragment.",
    );
  }

  if (parsed.pathname !== "/" && parsed.pathname !== "") {
    throw new Error(
      "Invalid NEXT_PUBLIC_SUPABASE_URL: the URL must point to the project origin without a path.",
    );
  }

  if (!parsed.hostname) {
    throw new Error("Invalid NEXT_PUBLIC_SUPABASE_URL: the URL must include a hostname.");
  }

  return parsed.origin;
}

function validatePublishableKey(key: string): string {
  if (key.startsWith("sb_secret_") || /service[_-]?role/i.test(key)) {
    throw new Error(
      "Invalid NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: a secret/service-role key must never be exposed with the NEXT_PUBLIC_ prefix.",
    );
  }

  return key;
}

/**
 * Reads and validates the public Supabase environment variables.
 *
 * This module only accesses NEXT_PUBLIC_* variables, so it is safe to import
 * from browser and server code. Error messages never include variable values.
 */
export function getPublicSupabaseEnv(): PublicSupabaseEnv {
  const url = validateSupabaseUrl(
    readRequiredEnv(
      REQUIRED_PUBLIC_ENV.url,
      process.env.NEXT_PUBLIC_SUPABASE_URL,
    ),
  );

  const publishableKey = validatePublishableKey(
    readRequiredEnv(
      REQUIRED_PUBLIC_ENV.publishableKey,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    ),
  );

  return Object.freeze({ url, publishableKey });
}
