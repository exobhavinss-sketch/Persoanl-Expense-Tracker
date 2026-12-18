export default function BudgetsLoading() {
  return (
    <div
      className="space-y-6"
      aria-busy="true"
      aria-label="Loading budgets"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-3 w-20 animate-pulse rounded bg-border/70" />
          <div className="h-7 w-40 animate-pulse rounded-lg bg-border/80" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded bg-border/60" />
        </div>
        <div className="h-10 w-32 animate-pulse rounded-xl bg-border/70" />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="h-32 animate-pulse rounded-2xl border border-border bg-surface"
          />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {Array.from({ length: 2 }).map((_, index) => (
          <div
            key={index}
            className="h-60 animate-pulse rounded-2xl border border-border bg-surface"
          />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {Array.from({ length: 2 }).map((_, index) => (
          <div
            key={index}
            className="h-80 animate-pulse rounded-2xl border border-border bg-surface"
          />
        ))}
      </div>
    </div>
  );
}
