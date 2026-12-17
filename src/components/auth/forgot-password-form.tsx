"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  MailCheck,
  RotateCcw,
} from "lucide-react";
import { requestPasswordResetAction } from "@/app/actions/auth";
import { AUTH_MESSAGES } from "@/lib/auth/errors";
import {
  forgotPasswordSchema,
  type ForgotPasswordInput,
} from "@/lib/auth/validation";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, getFieldDescriptionIds } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export function ForgotPasswordForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
    mode: "onTouched",
  });

  const emailError = errors.email?.message;

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);

    try {
      const result = await requestPasswordResetAction({
        email: values.email,
      });

      if (!result.ok) {
        setFormError(result.error);
        return;
      }

      setSentTo(values.email.trim().toLowerCase());
    } catch {
      setFormError(AUTH_MESSAGES.network);
    }
  });

  if (sentTo) {
    return (
      <div className="space-y-5">
        <Alert variant="success">
          If an account exists for <span className="font-medium">{sentTo}</span>,
          a password reset link is on its way.
        </Alert>

        <div className="rounded-2xl border border-border bg-surface-muted/70 p-4">
          <div className="flex items-start gap-3">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-strong">
              <MailCheck className="size-[18px]" aria-hidden="true" />
            </span>
            <div className="text-sm leading-6 text-muted-foreground">
              <p className="font-medium text-foreground">What happens next</p>
              <p className="mt-1">
                Open the link in the email on this device to choose a new
                password. For your security, the link expires shortly and can
                only be used once.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <Button
            variant="secondary"
            className="w-full"
            onClick={() => {
              setSentTo(null);
              setFormError(null);
              reset({ email: sentTo });
            }}
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            Use a different email
          </Button>
          <Link
            href="/login"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError ? <Alert variant="error">{formError}</Alert> : null}

      <Field label="Email address" htmlFor="email" error={emailError}>
        <Input
          id="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          autoCapitalize="none"
          spellCheck={false}
          disabled={isSubmitting}
          invalid={Boolean(emailError)}
          aria-describedby={getFieldDescriptionIds({ id: "email", error: emailError })}
          {...register("email")}
        />
      </Field>

      <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? (
          <>
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Sending reset link…
          </>
        ) : (
          <>
            Send reset link
            <ArrowRight className="size-4" aria-hidden="true" />
          </>
        )}
      </Button>

      <p className="flex items-start gap-2 text-xs leading-5 text-muted-foreground">
        <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden="true" />
        For privacy, the same confirmation is shown whether or not an account
        matches the address.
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
