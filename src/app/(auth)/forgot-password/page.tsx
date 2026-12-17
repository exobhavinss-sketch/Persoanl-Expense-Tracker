import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = {
  title: "Forgot password",
};

export const instant = false;

type ForgotPasswordPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ForgotPasswordPage({
  searchParams,
}: ForgotPasswordPageProps) {
  const params = await searchParams;
  const hasInvalidLink = params.error === "invalid_link";

  return (
    <AuthCard
      eyebrow="Account recovery"
      title="Reset your password"
      description="Enter the email address linked to your account and we will send you a secure link to choose a new password."
    >
      {hasInvalidLink ? (
        <div className="mb-5">
          <Alert variant="error">
            That reset link is invalid or has expired. Request a new link below.
          </Alert>
        </div>
      ) : null}

      <ForgotPasswordForm />
    </AuthCard>
  );
}
