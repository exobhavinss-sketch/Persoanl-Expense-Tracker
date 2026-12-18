"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeftRight,
  ChartPie,
  LayoutDashboard,
  Menu,
  PiggyBank,
  ScanLine,
  Settings,
  TrendingDown,
  TrendingUp,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/ui/brand-mark";
import { LogoutForm } from "@/components/layout/logout-form";
import { cn } from "@/lib/utils/cn";

export type ShellUser = {
  displayName: string;
  email: string;
  initials: string;
};

type AppShellProps = {
  user: ShellUser;
  children: ReactNode;
};

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/transactions", label: "Transactions", icon: ArrowLeftRight },
  { href: "/income", label: "Income", icon: TrendingUp },
  { href: "/expenses", label: "Expenses", icon: TrendingDown },
  { href: "/budgets", label: "Budgets", icon: PiggyBank },
  { href: "/analytics", label: "Analytics", icon: ChartPie },
  { href: "/food", label: "Food", icon: UtensilsCrossed },
  { href: "/receipts", label: "Receipts", icon: ScanLine },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function BrandLockup() {
  return (
    <Link
      href="/dashboard"
      className="flex items-center gap-3 rounded-xl px-1.5 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50"
    >
      <BrandMark inverted />
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold tracking-[-0.01em] text-white">
          Expense Tracker
        </span>
        <span className="block truncate text-[11px] text-white/40">
          Private workspace
        </span>
      </span>
    </Link>
  );
}

function UserSummary({ user }: { user: ShellUser }) {
  return (
    <div className="flex items-center gap-2.5 px-1">
      <span
        aria-hidden="true"
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-xs font-semibold tracking-wide text-emerald-200 ring-1 ring-emerald-300/20"
      >
        {user.initials}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-white/90">
          {user.displayName}
        </p>
        <p className="truncate text-xs text-white/40">
          {user.email || "Signed in"}
        </p>
      </div>
    </div>
  );
}

function NavigationLinks({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <ul className="space-y-1">
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
        const active = isActivePath(pathname, href);

        return (
          <li key={href}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50",
                active
                  ? "bg-white/[0.08] text-white"
                  : "text-white/55 hover:bg-white/[0.05] hover:text-white",
              )}
            >
              {active ? (
                <span
                  aria-hidden="true"
                  className="absolute top-1/2 left-0 h-5 w-[2px] -translate-y-1/2 rounded-full bg-emerald-400"
                />
              ) : null}
              <Icon
                className={cn(
                  "size-[18px] shrink-0 transition-colors",
                  active ? "text-emerald-300" : "text-white/40",
                )}
                strokeWidth={1.9}
                aria-hidden="true"
              />
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const [navOpen, setNavOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!navOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setNavOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [navOpen]);

  const closeNavigation = () => {
    setNavOpen(false);
    menuButtonRef.current?.focus();
  };

  return (
    <div className="min-h-dvh bg-background lg:flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:rounded-lg focus:bg-white focus:px-3.5 focus:py-2 focus:text-sm focus:font-medium focus:text-foreground focus:shadow-lg"
      >
        Skip to main content
      </a>

      <aside className="relative hidden overflow-hidden bg-[#07110e] text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-[264px] lg:shrink-0 lg:flex-col">
        <div
          aria-hidden="true"
          className="auth-grid pointer-events-none absolute inset-0 opacity-40"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 size-64 rounded-full bg-emerald-500/10 blur-3xl"
        />

        <div className="relative flex h-full flex-col px-4 py-5">
          <div className="px-1.5">
            <BrandLockup />
          </div>

          <nav aria-label="Primary" className="mt-8 flex-1 overflow-y-auto">
            <p className="px-3 pb-2 text-[10px] font-semibold tracking-[0.16em] text-white/35 uppercase">
              Workspace
            </p>
            <NavigationLinks pathname={pathname} />
          </nav>

          <div className="mt-4 rounded-2xl border border-white/[0.08] bg-white/[0.035] p-3">
            <UserSummary user={user} />
            <LogoutForm tone="dark" className="mt-3" />
          </div>
        </div>
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-white/10 bg-[#07110e]/95 px-4 py-3 text-white backdrop-blur lg:hidden">
          <BrandLockup />
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setNavOpen(true)}
            aria-label="Open navigation"
            aria-expanded={navOpen}
            aria-controls="mobile-navigation"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white/80 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50"
          >
            <Menu className="size-5" aria-hidden="true" />
          </button>
        </header>

        <main
          id="main-content"
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-10"
        >
          {children}
        </main>
      </div>

      <AnimatePresence>
        {navOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.button
              type="button"
              aria-label="Close navigation"
              onClick={closeNavigation}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="absolute inset-0 h-full w-full cursor-default bg-black/60 backdrop-blur-[2px]"
            />
            <motion.div
              id="mobile-navigation"
              role="dialog"
              aria-modal="true"
              aria-label="Navigation"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "tween", duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="relative flex h-full w-[min(86vw,320px)] flex-col overflow-hidden bg-[#07110e] text-white shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-4">
                <BrandLockup />
                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={closeNavigation}
                  aria-label="Close navigation"
                  className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white/80 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50"
                >
                  <X className="size-5" aria-hidden="true" />
                </button>
              </div>

              <nav
                aria-label="Mobile primary"
                className="flex-1 overflow-y-auto px-4 py-5"
              >
                <p className="px-3 pb-2 text-[10px] font-semibold tracking-[0.16em] text-white/35 uppercase">
                  Workspace
                </p>
                <NavigationLinks
                  pathname={pathname}
                  onNavigate={() => setNavOpen(false)}
                />
              </nav>

              <div className="border-t border-white/[0.07] p-4">
                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.035] p-3">
                  <UserSummary user={user} />
                  <LogoutForm tone="dark" className="mt-3" />
                </div>
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
