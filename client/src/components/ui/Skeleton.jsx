export function Skeleton({ className = '', variant = 'rect' }) {
  const variantClass =
    variant === 'circle' ? 'rounded-full' : variant === 'text' ? 'h-4 rounded' : 'rounded-control';

  return (
    <div
      aria-hidden="true"
      className={`animate-pulse bg-surface-muted ${variantClass} ${className}`}
    />
  );
}

export function SkeletonText({ lines = 3, className = '' }) {
  return (
    <div className={`space-y-2 ${className}`} aria-hidden="true">
      {Array.from({ length: lines }).map((_, idx) => (
        <Skeleton key={idx} variant="text" className={idx === lines - 1 ? 'w-2/3' : 'w-full'} />
      ))}
    </div>
  );
}

export function SkeletonCard({ className = '' }) {
  return (
    <div
      aria-hidden="true"
      className={`rounded-card border border-surface-border bg-surface p-5 shadow-card ${className}`}
    >
      <Skeleton className="mb-3 h-5 w-1/2" />
      <SkeletonText lines={3} />
    </div>
  );
}

export function SkeletonTable({ rows = 5, columns = [] }) {
  const colList = Array.isArray(columns)
    ? columns
    : Array.from({ length: Math.max(Number(columns) || 4, 1) }).map((_, i) => ({
        key: `col-${i}`,
        header: '',
      }));

  return (
    <div className="overflow-x-auto rounded-card border border-surface-border bg-surface shadow-card">
      <table
        className="min-w-full divide-y divide-surface-border text-left text-sm"
        aria-hidden="true"
      >
        <thead className="bg-surface-subtle">
          <tr>
            {colList.map(col => (
              <th
                key={col.key}
                className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-ink-muted"
              >
                {col.header || <Skeleton className="h-3 w-16" />}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-surface-border bg-surface">
          {Array.from({ length: rows }).map((_, rowIdx) => (
            <tr key={rowIdx}>
              {colList.map((col, colIdx) => (
                <td key={col.key} className="px-4 py-3.5">
                  <Skeleton className={colIdx === 0 ? 'h-4 w-36' : 'h-4 w-20'} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default Skeleton;
