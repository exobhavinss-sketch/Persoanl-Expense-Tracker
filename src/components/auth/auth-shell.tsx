import type { ReactNode } from "react";
import { LineChart, LockKeyhole, ShieldCheck } from "lucide-react";
import { BrandMark } from "@/components/ui/brand-mark";

const HIGHLIGHTS = [
  {
    icon: ShieldCheck,
    title: "Private by default",
    description: "Every record is isolated to your account by row-level security.",
  },
  {
    icon: LineChart,
    title: "Clarity over clutter",
    description: "Income, spending, budgets, and analytics in one calm workspace.",
  },
  {
    icon: LockKeyhole,
    title: "Protected sessions",
    description: "Sign-in is verified on the server and stored in secure cookies.",
  },
] as const;

type AuthShellProps = {
  children: ReactNode;
};

export function AuthShell({ children }: AuthShellProps) {
  return (
    <div className="relative min-h-dvh bg-background lg:grid lg:grid-cols-[minmax(0,1.04fr)_minmax(0,0.96fr)]">
      <aside className="relative hidden overflow-hidden bg-[#07110e] px-10 py-12 text-white lg:flex lg:flex-col lg:justify-between xl:px-16">
        <div
          aria-hidden="true"
          className="auth-grid absolute inset-0 opacity-70"
        />
        <div aria-hidden="true" className="auth-glow absolute inset-0" />
        <div
          aria-hidden="true"
          className="absolute -right-40 -bottom-48 size-[540px] rounded-full bg-emerald-500/10 blur-3xl"
        />

        <div className="relative flex items-center gap-3">
          <BrandMark inverted />
          <div>
            <p className="text-sm font-semibold tracking-[-0.01em] text-white">
              Personal Expense Tracker
            </p>
            <p className="text-xs text-white/45">Private finance workspace</p>
          </div>
        </div>

        <div className="relative max-w-lg py-12">
          <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-400/[0.08] px-3 py-1 text-[11px] font-medium tracking-[0.14em] text-emerald-200/90 uppercase">
            <span className="size-1.5 rounded-full bg-emerald-400" />
            Single-user · Private by design
          </p>
          <h2 className="text-4xl leading-[1.08] font-semibold tracking-[-0.035em] text-white xl:text-[44px]">
            Your money,
            <br />
            quietly in order.
          </h2>
          <p className="mt-5 max-w-md text-[15px] leading-7 text-white/55">
            One considered place for income, spending, budgets, and the everyday
            decisions in between.
          </p>

          <ul className="mt-10 space-y-5">
            {HIGHLIGHTS.map(({ icon: Icon, title, description }) => (
              <li key={title} className="flex items-start gap-3.5">
                <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-emerald-300">
                  <Icon className="size-[17px]" strokeWidth={1.9} aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-medium text-white/90">{title}</p>
                  <p className="mt-0.5 text-sm leading-6 text-white/45">
                    {description}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-white/35">
          Access is limited to the workspace owner. Sessions are verified on the
          server.
        </p>
      </aside>

      <main className="relative flex min-h-dvh flex-col px-5 py-8 sm:px-8 lg:px-12">
        <div className="mb-10 flex items-center gap-3 lg:hidden">
          <BrandMark />
          <div>
            <p className="text-sm font-semibold tracking-[-0.01em] text-foreground">
              Personal Expense Tracker
            </p>
            <p className="text-xs text-muted-foreground">Private finance workspace</p>
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-[416px]">{children}</div>
        </div>

        <p className="mt-10 text-center text-xs text-muted-foreground/75">
          Private workspace · Authorized access only
        </p>
      </main>
    </div>
  );
}
