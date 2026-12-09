'use client';

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Skeleton,
} from '../index.js';

export function ChartCard({
  title,
  description,
  loading = false,
  error = null,
  isEmpty = false,
  emptyTitle = 'No data available',
  emptyDescription = 'There is no data for the selected range.',
  actions,
  children,
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {actions}
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-64 w-full" aria-label={`Loading ${title}`} />
        ) : error ? (
          <div
            role="alert"
            className="flex h-64 items-center justify-center rounded-control border border-danger-100 bg-danger-50 p-4 text-sm text-danger-700"
          >
            {typeof error === 'string' ? error : error?.message || 'Failed to load chart data.'}
          </div>
        ) : isEmpty ? (
          <EmptyState title={emptyTitle} description={emptyDescription} />
        ) : (
          children
        )}
      </CardContent>
    </Card>
  );
}
