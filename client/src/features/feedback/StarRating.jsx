'use client';

import { Star } from 'lucide-react';

export function StarDisplay({ rating = 0, size = 'sm', showValue = false }) {
  const rounded = Math.round(Number(rating || 0));
  const cls = size === 'lg' ? 'h-5 w-5' : 'h-4 w-4';
  return (
    <span className="inline-flex items-center gap-1" aria-label={`${rating || 0} out of 5 stars`}>
      <span className="inline-flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map(star => (
          <Star
            key={star}
            className={`${cls} ${
              star <= rounded
                ? 'fill-amber-400 text-amber-500'
                : 'fill-surface-muted text-surface-border'
            }`}
            aria-hidden="true"
          />
        ))}
      </span>
      {showValue && (
        <span className="ml-1 text-xs font-semibold tabular-nums text-ink-muted">
          {Number(rating || 0).toFixed(1)}/5
        </span>
      )}
    </span>
  );
}

export function StarPicker({ value = 0, onChange, disabled = false, error }) {
  return (
    <div>
      <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Star rating">
        {[1, 2, 3, 4, 5].map(star => {
          const active = star <= Number(value || 0);
          return (
            <button
              key={star}
              type="button"
              disabled={disabled}
              role="radio"
              aria-checked={Number(value) === star}
              aria-label={`Rate ${star} ${star === 1 ? 'star' : 'stars'}`}
              onClick={() => onChange(star)}
              className="rounded-control p-1 transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-primary-600 disabled:opacity-50"
            >
              <Star
                className={`h-6 w-6 ${
                  active
                    ? 'fill-amber-400 text-amber-500'
                    : 'fill-surface-subtle text-surface-border hover:text-amber-400'
                }`}
                aria-hidden="true"
              />
            </button>
          );
        })}
        <span className="ml-2 text-xs font-medium tabular-nums text-ink-muted">
          {value ? `${value} / 5` : 'Select rating'}
        </span>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-xs font-medium text-danger-700">
          {error}
        </p>
      )}
    </div>
  );
}

export function RatingDistributionBars({ distribution = {}, total = 0 }) {
  return (
    <div className="space-y-1.5">
      {[5, 4, 3, 2, 1].map(stars => {
        const count = Number(distribution?.[stars] || 0);
        const pct = total > 0 ? Math.round((count / total) * 100) : 0;
        return (
          <div key={stars} className="flex items-center gap-2 text-xs">
            <span className="inline-flex w-8 shrink-0 items-center justify-end gap-0.5 font-medium tabular-nums text-ink-muted">
              {stars}
              <Star className="h-3 w-3 fill-amber-400 text-amber-500" aria-hidden="true" />
            </span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-muted">
              <div
                className="h-full rounded-full bg-primary-700 transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="w-16 shrink-0 text-right tabular-nums text-ink-subtle">
              {count} ({pct}%)
            </span>
          </div>
        );
      })}
    </div>
  );
}
