import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Toaster } from "@/components/ui/toaster";
import { getInitials } from "@/lib/auth/display";
import { getCurrentProfile, requireUser } from "@/lib/auth/server";

export const instant = false;

export default async function ProtectedLayout({
  children,
}: {
  children: ReactNode;
}) {
  // Server-side guard in addition to the Proxy. Reads and verifies the session
  // on every protected request, independent of any client state.
  const user = await requireUser();
  const profile = await getCurrentProfile();

  const fallbackName = user.email?.split("@")[0]?.trim() || "there";
  const displayName = profile?.fullName?.trim() || fallbackName;
  const email = profile?.email?.trim() || user.email || "";

  return (
    <>
      <AppShell
        user={{
          displayName,
          email,
          initials: getInitials(displayName, email),
        }}
      >
        {children}
      </AppShell>
      <Toaster />
    </>
  );
}
