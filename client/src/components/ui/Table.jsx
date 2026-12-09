'use client';

import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { EmptyState } from './EmptyState.jsx';
import { SkeletonTable } from './Skeleton.jsx';

export function Table({
  columns = [],
  data = [],
  keyField = 'id',
  sortBy = null,
  sortOrder = 'asc',
  onSort = null,
  loading = false,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting your filters or creating a new record.',
  emptyAction = null,
  onRowClick = null,
  stickyHeader = false,
  ariaLabel = 'Data table',
  className = '',
}) {
  if (loading) {
    return (
      <div className={className}>
        <SkeletonTable rows={4} columns={columns} />
      </div>
    );
  }

  if (!data.length) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
        className={className}
      />
    );
  }

  return (
    <div
      className={`cc-glass-paper overflow-x-auto rounded-card border ${stickyHeader ? 'max-h-[70vh] overflow-y-auto' : ''} ${className}`}
    >
      <table
        aria-label={ariaLabel}
        className="min-w-full divide-y divide-surface-border text-left text-sm"
      >
        <thead
          className={
            stickyHeader
              ? 'sticky top-0 z-10 bg-surface-subtle/95 backdrop-blur-md'
              : 'bg-surface-subtle/80'
          }
        >
          <tr>
            {columns.map(col => {
              const isSorted = sortBy === col.key;
              const alignClass =
                col.align === 'right'
                  ? 'text-right'
                  : col.align === 'center'
                    ? 'text-center'
                    : 'text-left';

              return (
                <th
                  key={col.key}
                  scope="col"
                  className={`whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted ${alignClass} ${col.headerClassName || ''}`}
                >
                  {col.sortable && onSort ? (
                    <button
                      type="button"
                      onClick={() =>
                        onSort(col.key, isSorted && sortOrder === 'asc' ? 'desc' : 'asc')
                      }
                      className="inline-flex items-center gap-1 rounded font-semibold uppercase tracking-wide text-ink-muted hover:text-ink"
                    >
                      <span>{col.header}</span>
                      {isSorted ? (
                        sortOrder === 'asc' ? (
                          <ArrowUp className="h-3.5 w-3.5 text-primary-700" aria-hidden="true" />
                        ) : (
                          <ArrowDown className="h-3.5 w-3.5 text-primary-700" aria-hidden="true" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3.5 w-3.5 opacity-50" aria-hidden="true" />
                      )}
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-surface-border bg-surface">
          {data.map((row, rowIndex) => (
            <tr
              key={row[keyField] ?? rowIndex}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={
                onRowClick
                  ? 'cursor-pointer transition-colors hover:bg-surface-subtle'
                  : 'transition-colors hover:bg-surface-subtle/60'
              }
            >
              {columns.map(col => {
                const alignClass =
                  col.align === 'right'
                    ? 'text-right tabular-nums'
                    : col.align === 'center'
                      ? 'text-center'
                      : 'text-left';
                const content = col.render ? col.render(row, rowIndex) : row[col.key];

                return (
                  <td
                    key={col.key}
                    className={`whitespace-nowrap px-4 py-3 text-ink ${alignClass} ${col.className || ''}`}
                  >
                    {content}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default Table;
