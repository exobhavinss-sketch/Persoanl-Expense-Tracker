import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, KeyRound, Mail } from "lucide-react";
import { AuthCard } from "@/components/auth/auth-card";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { Alert } from "@/components/ui/alert";
import { buttonStyles } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Choose a new password",
};

export const instant = false;

export default async function ResetPasswordPage() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <AuthCard
        eyebrow="Account recovery"
        title="Reset link expired"
        description="For your security, password reset links are short-lived and can only be used once."
      >
        <div className="space-y-5">
          <Alert variant="error">
            This reset link is invalid, expired, or has already been used.
            Request a fresh link to continue.
          </Alert>

          <Link
            href="/forgot-password"
            className={buttonStyles({ size: "lg", className: "w-full" })}
          >
            <KeyRound className="size-4" aria-hidden="true" />
            Request a new reset link
          </Link>

          <Link
            href="/login"
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to sign in
          </Link>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      eyebrow="Account recovery"
      title="Choose a new password"
      description="Create a strong password for your account. Updating it will sign out all active sessions, including this one."
    >
      {user.email ? (
        <div className="mb-5 flex items-center gap-2.5 rounded-xl border border-border bg-surface-muted/70 px-3.5 py-2.5 text-sm text-muted-foreground">
          <Mail className="size-4 shrink-0 text-accent" aria-hidden="true" />
          <span className="min-w-0 truncate">
            Resetting password for{" "}
            <span className="font-medium text-foreground">{user.email}</span>
          </span>
        </div>
      ) : null}

      <ResetPasswordForm />
    </AuthCard>
  );
}
