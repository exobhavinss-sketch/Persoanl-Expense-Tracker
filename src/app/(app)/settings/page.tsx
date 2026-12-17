import type { Metadata } from "next";
import {
  BadgeCheck,
  CalendarDays,
  Coins,
  Globe2,
  Mail,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { LogoutForm } from "@/components/layout/logout-form";
import { Alert } from "@/components/ui/alert";
import {
  formatProfileDate,
  getInitials,
} from "@/lib/auth/display";
import { getCurrentProfile, requireUser } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Settings",
};

export const instant = false;

const SECURITY_NOTES = [
  {
    title: "Server-verified sessions",
    description:
      "Every protected request is checked against Supabase Auth on the server before any data is returned.",
  },
  {
    title: "Secure session cookies",
    description:
      "Session tokens are stored in HTTP-only cookies, so browser scripts cannot read them.",
  },
  {
    title: "Global sign-out on password change",
    description:
      "Changing your password revokes every active session, then requires a fresh sign-in.",
  },
] as const;

export default async function SettingsPage() {
  const user = await requireUser();
  const profile = await getCurrentProfile();

  const email = profile?.email?.trim() || user.email || "Not available";
  const initials = getInitials(
    profile?.fullName?.trim() || "",
    email === "Not available" ? "" : email,
  );

  const profileRows = [
    {
      label: "Full name",
      value: profile?.fullName?.trim() || "Not set",
      icon: UserRound,
    },
    {
      label: "Email address",
      value: email,
      icon: Mail,
    },
    {
      label: "Currency",
      value: profile?.currency || "Not set",
      icon: Coins,
    },
    {
      label: "Timezone",
      value: profile?.timezone || "Not set",
      icon: Globe2,
    },
    {
      label: "Member since",
      value: formatProfileDate(profile?.createdAt ?? null),
      icon: CalendarDays,
    },
  ] as const;

  return (
    <>
      <PageHeader
        eyebrow="Account"
        title="Settings"
        description="Review the profile and session details for this private workspace."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="rounded-2xl border border-border bg-surface p-5 shadow-[0_1px_2px_rgba(12,21,18,0.04)] sm:p-6">
          <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3.5">
              <span
                aria-hidden="true"
                className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent-strong ring-1 ring-accent/15"
              >
                {initials}
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-base font-semibold tracking-[-0.015em] text-foreground">
                  {profile?.fullName?.trim() || "Your profile"}
                </h2>
                <p className="truncate text-sm text-muted-foreground">{email}</p>
              </div>
            </div>
            <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-accent/20 bg-accent-soft px-2.5 py-1 text-[11px] font-medium text-accent-strong">
              <BadgeCheck className="size-3.5" aria-hidden="true" />
              {profile ? "Profile connected" : "Sign-in account"}
            </span>
          </div>

          {!profile ? (
            <div className="mt-5">
              <Alert variant="info">
                Your profile record could not be loaded from the database, so
                your sign-in email is shown instead. This does not affect your
                session or access.
              </Alert>
            </div>
          ) : null}

          <dl className="mt-2 divide-y divide-border">
            {profileRows.map(({ label, value, icon: Icon }) => (
              <div
                key={label}
                className="flex items-start justify-between gap-4 py-4 first:pt-5 last:pb-0"
              >
                <dt className="flex items-center gap-2.5 text-sm text-muted-foreground">
                  <Icon className="size-4 shrink-0 text-muted-foreground/70" aria-hidden="true" />
                  {label}
                </dt>
                <dd className="min-w-0 max-w-[62%] text-right text-sm font-medium break-words text-foreground">
                  {value}
                </dd>
              </div>
            ))}
          </dl>

          <p className="mt-5 border-t border-border pt-4 text-xs leading-5 text-muted-foreground">
            Profile details are read from your private record. Row-level
            security ensures only your account can view or change it.
          </p>
        </section>

        <div className="space-y-6">
          <section className="rounded-2xl border border-border bg-surface p-5 shadow-[0_1px_2px_rgba(12,21,18,0.04)]">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex size-9 items-center justify-center rounded-xl bg-accent-soft text-accent-strong">
                <ShieldCheck className="size-[18px]" aria-hidden="true" />
              </span>
              <h2 className="text-sm font-semibold tracking-[-0.01em] text-foreground">
                Session &amp; security
              </h2>
            </div>

            <ul className="mt-4 space-y-3.5">
              {SECURITY_NOTES.map((note) => (
                <li key={note.title} className="flex items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className="mt-[7px] size-1.5 shrink-0 rounded-full bg-accent"
                  />
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {note.title}
                    </p>
                    <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                      {note.description}
                    </p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-5 border-t border-border pt-4">
              <LogoutForm tone="light" />
              <p className="mt-2.5 text-center text-[11px] leading-5 text-muted-foreground">
                Signing out ends this session and returns you to the sign-in
                screen.
              </p>
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-surface-muted/50 p-5">
            <h2 className="text-sm font-semibold tracking-[-0.01em] text-foreground">
              Changing your password
            </h2>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              Sign out, then choose{" "}
              <span className="font-medium text-foreground">
                Forgot password?
              </span>{" "}
              on the sign-in screen. Supabase will email you a secure,
              time-limited reset link.
            </p>
          </section>
        </div>
      </div>
    </>
  );
}
