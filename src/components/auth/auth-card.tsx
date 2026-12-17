import type { ReactNode } from "react";

type AuthCardProps = {
  eyebrow?: string;
  title: string;
  description: string;
  children: ReactNode;
};

export function AuthCard({
  eyebrow,
  title,
  description,
  children,
}: AuthCardProps) {
  return (
    <section aria-labelledby="auth-card-title">
      <div className="mb-8">
        {eyebrow ? (
          <p className="mb-3 text-[11px] font-semibold tracking-[0.16em] text-accent-strong uppercase">
            {eyebrow}
          </p>
        ) : null}
        <h1
          id="auth-card-title"
          className="text-[28px] leading-tight font-semibold tracking-[-0.03em] text-foreground sm:text-[32px]"
        >
          {title}
        </h1>
        <p className="mt-2.5 text-sm leading-6 text-muted-foreground">
          {description}
        </p>
      </div>
      {children}
    </section>
  );
}
