"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Loader2, ShieldCheck } from "lucide-react";
import { signInAction } from "@/app/actions/auth";
import { AUTH_MESSAGES } from "@/lib/auth/errors";
import { loginSchema, type LoginInput } from "@/lib/auth/validation";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, getFieldDescriptionIds } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";

type LoginFormProps = {
  nextPath: string;
};

function isRedirectError(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("digest" in error)) {
    return false;
  }

  const digest = (error as { digest?: unknown }).digest;
  return typeof digest === "string" && digest.startsWith("NEXT_REDIRECT");
}

export function LoginForm({ nextPath }: LoginFormProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
    mode: "onTouched",
  });

  const emailError = errors.email?.message;
  const passwordError = errors.password?.message;

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);

    try {
      const result = await signInAction({
        email: values.email,
        password: values.password,
        next: nextPath,
      });

      if (!result.ok) {
        setFormError(result.error);
      }
    } catch (error) {
      // redirect() from the Server Action is handled by Next.js navigation.
      if (isRedirectError(error)) {
        return;
      }

      const message = AUTH_MESSAGES.network;
      setError("root", { message });
      setFormError(message);
    }
  });

  const rootError = formError ?? errors.root?.message ?? null;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5" aria-describedby={rootError ? "login-error" : undefined}>
      {rootError ? (
        <div id="login-error">
          <Alert variant="error">{rootError}</Alert>
        </div>
      ) : null}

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

      <Field
        label="Password"
        htmlFor="password"
        error={passwordError}
        action={
          <Link
            href="/forgot-password"
            className="rounded text-xs font-medium text-accent-strong transition-colors hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35"
          >
            Forgot password?
          </Link>
        }
      >
        <PasswordInput
          id="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          disabled={isSubmitting}
          invalid={Boolean(passwordError)}
          aria-describedby={getFieldDescriptionIds({ id: "password", error: passwordError })}
          {...register("password")}
        />
      </Field>

      <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? (
          <>
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Signing in…
          </>
        ) : (
          <>
            Sign in
            <ArrowRight className="size-4" aria-hidden="true" />
          </>
        )}
      </Button>

      <div className="flex items-start gap-2 rounded-xl border border-border bg-surface-muted/70 px-3.5 py-3 text-xs leading-5 text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden="true" />
        <p>
          Sessions are verified on the server and kept in secure, HTTP-only
          cookies on this device.
        </p>
      </div>
    </form>
  );
}
