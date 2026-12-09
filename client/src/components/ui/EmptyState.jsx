import { Inbox } from 'lucide-react';

export function EmptyState({
  icon = null,
  title = 'No items found',
  description = 'There is nothing to display right now.',
  action = null,
  className = '',
}) {
  return (
    <div
      className={`cc-glass-paper flex flex-col items-center justify-center rounded-card border border-dashed border-surface-border px-6 py-10 text-center ${className}`}
    >
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-surface-muted text-ink-subtle">
        {icon || <Inbox className="h-6 w-6" aria-hidden="true" />}
      </div>
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-ink-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export default EmptyState;
