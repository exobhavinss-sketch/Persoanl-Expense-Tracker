import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeftRight,
  ArrowRight,
  ChartPie,
  ChevronRight,
  PiggyBank,
  Plus,
  ReceiptText,
  Settings,
  TrendingDown,
  TrendingUp,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { AnalyticsSummaryCard } from "@/components/dashboard/analytics-summary-card";
import { BudgetSummaryCard } from "@/components/dashboard/budget-summary-card";
import {
  getCategoryIcon,
  SpendingBadge,
  TransactionAmount,
} from "@/components/transactions/transaction-presentation";
import { Alert } from "@/components/ui/alert";
import { buttonStyles } from "@/components/ui/button";
import { getFirstName, getInitials } from "@/lib/auth/display";
import { getCurrentProfile, requireUser } from "@/lib/auth/server";
import { getDashboardAnalyticsSnapshot } from "@/lib/analytics/queries";
import { getDashboardBudgetSnapshot } from "@/lib/budgets/queries";
import {
  formatINRFromCents,
  formatTransactionDate,
} from "@/lib/transactions/format";
import {
  DASHBOARD_LOAD_ERROR,
  getDashboardData,
} from "@/lib/transactions/queries";
import { getTransactionTitle } from "@/lib/transactions/types";

export const metadata: Metadata = {
  title: "Dashboard",
};

export const instant = false;

const WORKSPACE_LINKS = [
  {
    href: "/transactions",
    label: "Transactions",
    description: "Every purchase and deposit in one ledger.",
    icon: ArrowLeftRight,
  },
  {
    href: "/income",
    label: "Income",
    description: "Salary, side income, and recurring deposits.",
    icon: TrendingUp,
  },
  {
    href: "/expenses",
    label: "Expenses",
    description: "Categorized spending with receipt history.",
    icon: TrendingDown,
  },
  {
    href: "/budgets",
    label: "Budgets",
    description: "Weekly or monthly limits with live progress.",
    icon: PiggyBank,
  },
  {
    href: "/analytics",
    label: "Analytics",
    description: "Trends and breakdowns across your money.",
    icon: ChartPie,
  },
  {
    href: "/food",
    label: "Food",
    description: "Meals, groceries, and dining out.",
    icon: UtensilsCrossed,
  },
] as const;

export default async function DashboardPage() {
  const user = await requireUser();
  const profile = await getCurrentProfile();
  const [dashboardResult, budgetSnapshotResult, analyticsSnapshotResult] =
    await Promise.all([
      getDashboardData(user.id),
      getDashboardBudgetSnapshot(user.id, profile?.timezone),
      getDashboardAnalyticsSnapshot(user.id, profile?.timezone),
    ]);

  const dashboard = dashboardResult.ok ? dashboardResult.data : null;
  const dashboardError = dashboardResult.ok
    ? null
    : (dashboardResult.error ?? DASHBOARD_LOAD_ERROR);

  const email = profile?.email?.trim() || user.email || "Not available";
  const fallbackName = user.email?.split("@")[0]?.trim() || "there";
  const displayName = profile?.fullName?.trim() || fallbackName;
  const firstName = getFirstName(displayName);
  const initials = getInitials(displayName, email);

  const summaryCards = [
    {
      label: "Current balance",
      icon: Wallet,
      caption: "Income minus expenses",
      value: dashboard ? formatINRFromCents(dashboard.balanceCents) : null,
      valueClassName:
        dashboard && dashboard.balanceCents < 0
          ? "text-danger"
          : "text-foreground",
    },
    {
      label: "Total income",
      icon: TrendingUp,
      caption: "All-time income",
      value: dashboard
        ? formatINRFromCents(dashboard.totalIncomeCents)
        : null,
      valueClassName: "text-accent-strong",
    },
    {
      label: "Total expenses",
      icon: TrendingDown,
      caption: "All-time expenses",
      value: dashboard
        ? formatINRFromCents(dashboard.totalExpensesCents)
        : null,
      valueClassName: "text-foreground",
    },
  ] as const;

  return (
    <>
      <PageHeader
        eyebrow="Dashboard"
        title={`Welcome back, ${firstName}`}
        description="This is your private financial workspace. Review your balance and recent activity, then manage every transaction in your ledger."
        actions={
          <Link
            href="/settings"
            className={buttonStyles({ variant: "secondary", size: "sm" })}
          >
            <Settings className="size-3.5" aria-hidden="true" />
            Account settings
          </Link>
        }
      />

      <div className="space-y-6">
        <section aria-label="Account summary">
          {dashboardError ? (
            <div className="mb-3">
              <Alert variant="error">{dashboardError}</Alert>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {summaryCards.map(
              ({ label, icon: Icon, caption, value, valueClassName }) => (
                <article
                  key={label}
                  className="rounded-2xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(12,21,18,0.04)]"
                >
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-xs font-medium text-muted-foreground">
                      {label}
                    </h2>
                    <span className="inline-flex size-8 items-center justify-center rounded-lg bg-surface-muted text-muted-foreground">
                      <Icon
                        className="size-4"
                        strokeWidth={1.9}
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                  {value !== null ? (
                    <p
                      className={`mt-3 text-[22px] leading-tight font-semibold tracking-[-0.03em] tabular-nums ${valueClassName}`}
                    >
                      {value}
                    </p>
                  ) : (
                    <p
                      className={`mt-3 text-2xl font-semibold tracking-[-0.03em] ${valueClassName}`}
                    >
                      <span aria-hidden="true">—</span>
                      <span className="sr-only">Unavailable</span>
                    </p>
                  )}
                  <p className="mt-1 text-[11px] text-muted-foreground/80">
                    {caption}
                  </p>
                </article>
              ),
            )}
            <BudgetSummaryCard result={budgetSnapshotResult} />
          </div>
        </section>

        <section
          aria-label="Recent transactions"
          className="overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_1px_2px_rgba(12,21,18,0.04)]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-4 sm:px-5">
            <div>
              <h2 className="text-sm font-semibold tracking-[-0.01em] text-foreground">
                Recent transactions
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Your five latest entries, newest first.
              </p>
            </div>
            <Link
              href="/transactions"
              className="inline-flex shrink-0 items-center gap-1 rounded text-xs font-medium text-accent-strong transition-colors hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35"
            >
              View all
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>

          {!dashboard ? (
            <div className="px-4 py-6 sm:px-5">
              <p className="text-sm leading-6 text-muted-foreground">
                Recent transactions are unavailable right now. Please try
                again shortly.
              </p>
            </div>
          ) : dashboard.recentTransactions.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-5 py-10 text-center">
              <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-surface-muted text-muted-foreground ring-1 ring-border">
                <ReceiptText
                  className="size-5"
                  strokeWidth={1.9}
                  aria-hidden="true"
                />
              </span>
              <h3 className="mt-4 text-base font-semibold tracking-[-0.015em] text-foreground">
                No transactions yet
              </h3>
              <p className="mt-1.5 max-w-md text-sm leading-6 text-muted-foreground">
                Add your first income or expense from the Transactions page and
                it will appear here and in your totals.
              </p>
              <Link
                href="/transactions"
                className={buttonStyles({ size: "sm", className: "mt-4" })}
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Add transaction
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {dashboard.recentTransactions.map((transaction) => {
                const title = getTransactionTitle(transaction);
                const CategoryIcon = getCategoryIcon(
                  transaction.categoryIcon,
                );

                return (
                  <li
                    key={transaction.id}
                    className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden="true"
                        className={
                          transaction.type === "income"
                            ? "inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-strong ring-1 ring-accent/15"
                            : "inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-foreground ring-1 ring-border"
                        }
                      >
                        <CategoryIcon
                          className="size-4"
                          strokeWidth={1.9}
                        />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-medium text-foreground">
                            {title}
                          </p>
                          {transaction.type === "expense" ? (
                            <SpendingBadge
                              spendingType={transaction.spendingType}
                            />
                          ) : null}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {transaction.categoryName} ·{" "}
                          {formatTransactionDate(transaction.date)}
                        </p>
                      </div>
                    </div>
                    <TransactionAmount
                      type={transaction.type}
                      amountCents={transaction.amountCents}
                      className="shrink-0 text-sm"
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <AnalyticsSummaryCard result={analyticsSnapshotResult} />

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <section className="rounded-2xl border border-border bg-surface p-5 shadow-[0_1px_2px_rgba(12,21,18,0.04)] sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold tracking-[-0.01em] text-foreground">
                  Your workspace
                </h2>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Jump into any section of your private financial workspace.
                </p>
              </div>
            </div>

            <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {WORKSPACE_LINKS.map(({ href, label, description, icon: Icon }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="group flex h-full items-start gap-3 rounded-xl border border-border/80 bg-surface-muted/40 p-3.5 transition-colors hover:border-accent/25 hover:bg-accent-soft/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35"
                  >
                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface text-accent-strong ring-1 ring-border transition-colors group-hover:ring-accent/20">
                      <Icon className="size-[17px]" strokeWidth={1.9} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2 text-sm font-medium text-foreground">
                        {label}
                        <ChevronRight
                          className="size-4 shrink-0 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-accent-strong"
                          aria-hidden="true"
                        />
                      </span>
                      <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                        {description}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="h-fit rounded-2xl border border-border bg-surface p-5 shadow-[0_1px_2px_rgba(12,21,18,0.04)]">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold tracking-[-0.01em] text-foreground">
                Your profile
              </h2>
              <Link
                href="/settings"
                className="rounded text-xs font-medium text-accent-strong transition-colors hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35"
              >
                Manage
              </Link>
            </div>

            {!profile ? (
              <div className="mt-4">
                <Alert variant="info">
                  We couldn&apos;t load your profile record, so your sign-in
                  email is shown instead.
                </Alert>
              </div>
            ) : null}

            <div className="mt-5 flex items-center gap-3">
              <span
                aria-hidden="true"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent-strong ring-1 ring-accent/15"
              >
                {initials}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {profile?.fullName?.trim() || "Name not set"}
                </p>
                <p className="truncate text-xs text-muted-foreground">{email}</p>
              </div>
            </div>

            <dl className="mt-5 space-y-3 border-t border-border pt-4 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted-foreground">Currency</dt>
                <dd className="text-right font-medium text-foreground">
                  {profile?.currency || "Not set"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted-foreground">Timezone</dt>
                <dd className="max-w-[190px] truncate text-right font-medium text-foreground">
                  {profile?.timezone || "Not set"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted-foreground">Profile record</dt>
                <dd>
                  <span
                    className={
                      profile
                        ? "inline-flex items-center rounded-full border border-accent/20 bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent-strong"
                        : "inline-flex items-center rounded-full border border-border bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
                    }
                  >
                    {profile ? "Connected" : "Unavailable"}
                  </span>
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </>
  );
}
