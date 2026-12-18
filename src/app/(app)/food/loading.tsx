export default function FoodLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading food dashboard">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-3 w-20 animate-pulse rounded bg-border/70" />
          <div className="h-7 w-48 animate-pulse rounded-lg bg-border/80" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded bg-border/60" />
        </div>
        <div className="h-10 w-40 animate-pulse rounded-xl bg-border/70" />
      </div>

      <div className="h-20 animate-pulse rounded-2xl border border-border bg-surface" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={index}
            className="h-28 animate-pulse rounded-2xl border border-border bg-surface"
          />
        ))}
      </div>

      <div className="h-80 animate-pulse rounded-2xl border border-border bg-surface" />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="h-72 animate-pulse rounded-2xl border border-border bg-surface" />
        <div className="h-72 animate-pulse rounded-2xl border border-border bg-surface" />
      </div>
    </div>
  );
}
