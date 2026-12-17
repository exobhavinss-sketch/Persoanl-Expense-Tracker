"use client";

import { useFormStatus } from "react-dom";
import { Loader2, LogOut } from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { cn } from "@/lib/utils/cn";

type LogoutFormProps = {
  tone?: "dark" | "light";
  className?: string;
  buttonClassName?: string;
};

function LogoutButton({
  tone,
  className,
}: {
  tone: "dark" | "light";
  className?: string;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className={cn(
        "inline-flex w-full items-center justify-center gap-2 rounded-xl font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:pointer-events-none disabled:opacity-60",
        tone === "dark"
          ? "h-10 border border-white/10 bg-white/[0.04] px-3 text-xs text-white/70 hover:bg-white/[0.08] hover:text-white"
          : "h-11 border border-border bg-surface px-4 text-sm text-foreground hover:bg-surface-muted",
        className,
      )}
    >
      {pending ? (
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      ) : (
        <LogOut className="size-4" aria-hidden="true" />
      )}
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}

export function LogoutForm({
  tone = "light",
  className,
  buttonClassName,
}: LogoutFormProps) {
  return (
    <form action={logoutAction} className={className}>
      <LogoutButton tone={tone} className={buttonClassName} />
    </form>
  );
}
