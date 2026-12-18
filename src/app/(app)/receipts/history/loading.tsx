export default function ReceiptHistoryLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading receipt history">
      <div className="space-y-2">
        <div className="h-3 w-24 animate-pulse rounded bg-surface-muted" />
        <div className="h-7 w-48 animate-pulse rounded bg-surface-muted" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded bg-surface-muted" />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="h-52 animate-pulse rounded-2xl border border-border bg-surface p-4"
          />
        ))}
      </div>
    </div>
  );
}
