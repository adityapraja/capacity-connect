export default function AdminLoading() {
  return (
    <div role="status" aria-live="polite" className="mx-auto max-w-6xl space-y-4 p-6">
      <div className="h-8 w-56 animate-pulse rounded bg-surface-muted" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <div className="h-28 animate-pulse rounded-card border border-surface-border bg-surface p-4" />
        <div className="h-28 animate-pulse rounded-card border border-surface-border bg-surface p-4" />
        <div className="h-28 animate-pulse rounded-card border border-surface-border bg-surface p-4" />
        <div className="h-28 animate-pulse rounded-card border border-surface-border bg-surface p-4" />
      </div>
      <div className="h-64 animate-pulse rounded-card border border-surface-border bg-surface p-6" />
    </div>
  );
}
