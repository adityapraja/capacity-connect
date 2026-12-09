'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';

export function Pagination({
  page = 1,
  totalPages = 1,
  total = 0,
  limit = 20,
  hasNext,
  hasPrev,
  onPageChange,
  className = '',
}) {
  const canPrev = hasPrev ?? page > 1;
  const canNext = hasNext ?? page < totalPages;

  if (totalPages <= 1 && total <= limit) {
    return null;
  }

  const startItem = total === 0 ? 0 : (page - 1) * limit + 1;
  const endItem = Math.min(page * limit, total);

  const getPages = () => {
    const pages = [];
    const maxVisible = 5;
    let start = Math.max(1, page - 2);
    const end = Math.min(totalPages, start + maxVisible - 1);
    start = Math.max(1, end - maxVisible + 1);

    for (let i = start; i <= end; i += 1) {
      pages.push(i);
    }
    return pages;
  };

  return (
    <nav
      aria-label="Pagination"
      className={`flex flex-wrap items-center justify-between gap-3 py-1 tabular-nums ${className}`}
    >
      <p className="text-xs text-ink-muted">
        {total > 0 ? (
          <>
            Showing <span className="font-medium text-ink">{startItem}</span>–
            <span className="font-medium text-ink">{endItem}</span> of{' '}
            <span className="font-medium text-ink">{total}</span>
          </>
        ) : (
          <>
            Page <span className="font-medium text-ink">{page}</span> of{' '}
            <span className="font-medium text-ink">{totalPages}</span>
          </>
        )}
      </p>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange?.(page - 1)}
          disabled={!canPrev}
          aria-label="Previous page"
          className="inline-flex h-8 items-center gap-1 rounded-control border border-surface-border bg-surface px-2.5 text-xs font-medium text-ink hover:bg-surface-muted disabled:pointer-events-none disabled:opacity-50"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Prev</span>
        </button>

        {getPages().map(pageNum => (
          <button
            key={pageNum}
            type="button"
            onClick={() => onPageChange?.(pageNum)}
            aria-current={pageNum === page ? 'page' : undefined}
            className={[
              'inline-flex h-8 min-w-[2rem] items-center justify-center rounded-control border px-2 text-xs font-medium transition-colors',
              pageNum === page
                ? 'border-primary-700 bg-primary-700 text-white'
                : 'border-surface-border bg-surface text-ink hover:bg-surface-muted',
            ].join(' ')}
          >
            {pageNum}
          </button>
        ))}

        <button
          type="button"
          onClick={() => onPageChange?.(page + 1)}
          disabled={!canNext}
          aria-label="Next page"
          className="inline-flex h-8 items-center gap-1 rounded-control border border-surface-border bg-surface px-2.5 text-xs font-medium text-ink hover:bg-surface-muted disabled:pointer-events-none disabled:opacity-50"
        >
          <span>Next</span>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}

export default Pagination;
