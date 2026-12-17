import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";
import { Alert } from "@/components/ui/alert";
import { getSafeNextFromSearchParam } from "@/lib/auth/routes";

export const metadata: Metadata = {
  title: "Sign in",
};

export const instant = false;

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath = getSafeNextFromSearchParam(params.next);
  const resetSuccess = params.reset === "success";

  return (
    <AuthCard
      eyebrow="Welcome back"
      title="Sign in to your workspace"
      description="Use the email address and password for your personal account to continue."
    >
      {resetSuccess ? (
        <div className="mb-5">
          <Alert variant="success">
            Your password has been updated. Sign in with your new password.
          </Alert>
        </div>
      ) : null}

      <LoginForm nextPath={nextPath} />

      <p className="mt-7 border-t border-border pt-5 text-xs leading-5 text-muted-foreground">
        Accounts are created privately by the workspace owner. Public
        registration is not available.
      </p>
    </AuthCard>
  );
}
