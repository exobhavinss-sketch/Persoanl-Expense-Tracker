"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Loader2,
  LockKeyhole,
} from "lucide-react";
import { updatePasswordAction } from "@/app/actions/auth";
import { AUTH_MESSAGES } from "@/lib/auth/errors";
import {
  resetPasswordSchema,
  type ResetPasswordInput,
} from "@/lib/auth/validation";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, getFieldDescriptionIds } from "@/components/ui/field";
import { PasswordInput } from "@/components/ui/password-input";

export function ResetPasswordForm() {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
    mode: "onTouched",
  });

  const passwordError = errors.password?.message;
  const confirmPasswordError = errors.confirmPassword?.message;

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);

    try {
      const result = await updatePasswordAction({
        password: values.password,
        confirmPassword: values.confirmPassword,
      });

      if (!result.ok) {
        setFormError(result.error);
        return;
      }

      setCompleted(true);
      router.replace("/login?reset=success");
      router.refresh();
    } catch {
      setFormError(AUTH_MESSAGES.passwordUpdateFailed);
    }
  });

  if (completed) {
    return (
      <div className="space-y-4">
        <Alert variant="success">
          Password updated. Taking you to sign in…
        </Alert>
        <Link
          href="/login?reset=success"
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-medium text-foreground transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35"
        >
          Continue to sign in
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError ? <Alert variant="error">{formError}</Alert> : null}

      {formError === AUTH_MESSAGES.resetSessionExpired ? (
        <Link
          href="/forgot-password"
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-medium text-foreground transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35"
        >
          <KeyRound className="size-4" aria-hidden="true" />
          Request a new reset link
        </Link>
      ) : null}

      <Field
        label="New password"
        htmlFor="password"
        error={passwordError}
        hint="At least 8 characters, including a letter and a number."
      >
        <PasswordInput
          id="password"
          autoComplete="new-password"
          placeholder="Choose a new password"
          disabled={isSubmitting}
          invalid={Boolean(passwordError)}
          aria-describedby={getFieldDescriptionIds({
            id: "password",
            error: passwordError,
            hint: "At least 8 characters, including a letter and a number.",
          })}
          {...register("password")}
        />
      </Field>

      <Field
        label="Confirm new password"
        htmlFor="confirmPassword"
        error={confirmPasswordError}
      >
        <PasswordInput
          id="confirmPassword"
          autoComplete="new-password"
          placeholder="Re-enter your new password"
          disabled={isSubmitting}
          invalid={Boolean(confirmPasswordError)}
          aria-describedby={getFieldDescriptionIds({
            id: "confirmPassword",
            error: confirmPasswordError,
          })}
          {...register("confirmPassword")}
        />
      </Field>

      <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? (
          <>
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Updating password…
          </>
        ) : (
          <>
            Update password
            <CheckCircle2 className="size-4" aria-hidden="true" />
          </>
        )}
      </Button>

      <p className="flex items-start gap-2 text-xs leading-5 text-muted-foreground">
        <LockKeyhole className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden="true" />
        Updating your password signs out existing sessions. You will sign in
        again with the new password.
      </p>

      <Link
        href="/login"
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to sign in
      </Link>
    </form>
  );
}
