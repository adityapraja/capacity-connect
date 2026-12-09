export default function TraineeLoading() {
  return (
    <div role="status" aria-live="polite" className="mx-auto max-w-5xl space-y-4 p-6">
      <div className="h-8 w-56 animate-pulse rounded bg-surface-muted" />
      <div className="h-36 animate-pulse rounded-card border border-surface-border bg-surface p-6" />
      <div className="h-64 animate-pulse rounded-card border border-surface-border bg-surface p-6" />
    </div>
  );
}
