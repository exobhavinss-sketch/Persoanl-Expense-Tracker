export default function ReceiptsLoading() {
  return (
    <div
      className="space-y-6"
      aria-busy="true"
      aria-label="Loading receipt scanner"
    >
      <div className="space-y-2">
        <div className="h-3 w-20 animate-pulse rounded bg-border/70" />
        <div className="h-7 w-48 animate-pulse rounded-lg bg-border/80" />
        <div className="h-4 w-96 max-w-full animate-pulse rounded bg-border/60" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="h-80 animate-pulse rounded-2xl border border-border bg-surface lg:col-span-6" />
        <div className="h-80 animate-pulse rounded-2xl border border-border bg-surface lg:col-span-6" />
      </div>
    </div>
  );
}
