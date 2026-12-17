type AuthErrorLike = {
  name?: string;
  code?: string;
  status?: number;
  message?: string;
};

const RATE_LIMIT_CODES = new Set([
  "over_request_rate_limit",
  "over_email_send_rate_limit",
  "over_sms_send_rate_limit",
]);

const SESSION_ERROR_CODES = new Set([
  "session_not_found",
  "session_expired",
  "refresh_token_not_found",
  "refresh_token_already_used",
  "bad_jwt",
  "user_not_found",
  "no_authorization",
]);

export const AUTH_MESSAGES = {
  invalidCredentials: "Incorrect email or password. Please try again.",
  rateLimited:
    "Too many attempts. Please wait a few minutes and try again.",
  network:
    "We couldn't reach the authentication service. Check your connection and try again.",
  generic: "Something went wrong. Please try again.",
  resetRequestFailed:
    "We couldn't send the reset email right now. Please try again later.",
  resetSessionExpired:
    "Your reset session has expired. Request a new password reset link.",
  passwordSame:
    "Choose a password that is different from your current password.",
  passwordWeak:
    "That password is too weak. Use at least 8 characters with letters and numbers.",
  passwordUpdateFailed:
    "We couldn't update your password right now. Please try again.",
} as const;

function isNetworkError(error: AuthErrorLike): boolean {
  return (
    error.name === "AuthRetryableFetchError" ||
    error.status === 0 ||
    error.code === "request_timeout" ||
    error.code === "hook_timeout" ||
    error.code === "hook_timeout_after_retry"
  );
}

function isRateLimited(error: AuthErrorLike): boolean {
  return error.status === 429 || (!!error.code && RATE_LIMIT_CODES.has(error.code));
}

function isSessionError(error: AuthErrorLike): boolean {
  return (
    error.name === "AuthSessionMissingError" ||
    (!!error.code && SESSION_ERROR_CODES.has(error.code))
  );
}

/**
 * Login errors are intentionally generic for credential problems so the form
 * never reveals whether an email address belongs to an account.
 */
export function mapLoginError(error: AuthErrorLike): string {
  if (isRateLimited(error)) {
    return AUTH_MESSAGES.rateLimited;
  }

  if (isNetworkError(error)) {
    return AUTH_MESSAGES.network;
  }

  return AUTH_MESSAGES.invalidCredentials;
}

/**
 * Returns null when the request should be reported as a generic success to
 * avoid account enumeration. Only transport, rate-limit and server-side
 * delivery failures surface an error.
 */
export function mapResetRequestError(error: AuthErrorLike): string | null {
  if (isRateLimited(error)) {
    return AUTH_MESSAGES.rateLimited;
  }

  if (isNetworkError(error)) {
    return AUTH_MESSAGES.network;
  }

  if (
    error.code === "email_address_invalid" ||
    error.code === "validation_failed"
  ) {
    return "Enter a valid email address.";
  }

  if (
    error.code === "email_provider_disabled" ||
    error.code === "unexpected_failure" ||
    (typeof error.status === "number" && error.status >= 500)
  ) {
    return AUTH_MESSAGES.resetRequestFailed;
  }

  return null;
}

export function mapPasswordUpdateError(error: AuthErrorLike): string {
  if (isSessionError(error)) {
    return AUTH_MESSAGES.resetSessionExpired;
  }

  if (isRateLimited(error)) {
    return AUTH_MESSAGES.rateLimited;
  }

  if (isNetworkError(error)) {
    return AUTH_MESSAGES.network;
  }

  if (error.code === "same_password") {
    return AUTH_MESSAGES.passwordSame;
  }

  if (
    error.code === "weak_password" ||
    error.name === "AuthWeakPasswordError"
  ) {
    return AUTH_MESSAGES.passwordWeak;
  }

  if (error.code === "reauthentication_needed") {
    return "Please sign in again before changing your password.";
  }

  return AUTH_MESSAGES.passwordUpdateFailed;
}
