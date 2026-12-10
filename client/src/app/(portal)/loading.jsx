export default function PortalLoading() {
  return (
    <div role="status" aria-live="polite" className="mx-auto max-w-4xl space-y-4 p-6">
      <div className="h-8 w-48 animate-pulse rounded bg-surface-muted" />
      <div className="h-44 animate-pulse rounded-card border border-surface-border bg-surface p-6" />
      <div className="h-64 animate-pulse rounded-card border border-surface-border bg-surface p-6" />
    </div>
  );
}
