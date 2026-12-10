'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { EyeOff, MessageSquare } from 'lucide-react';
import {
  Badge,
  Card,
  CardContent,
  EmptyState,
  Pagination,
  Select,
  SkeletonCard,
} from '@/components';
import { RatingDistributionBars, StarDisplay } from './StarRating';
import { feedbackApi } from './api';
import { FEEDBACK_TARGET_OPTIONS, RATING_FILTER_OPTIONS } from './schemas';

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function targetLabel(item) {
  if (item.targetType === 'course') return item.target?.title || item.course?.title || 'Course';
  if (item.targetType === 'trainer') return item.target?.name || 'Trainer profile';
  return item.target?.title || 'Library resource';
}

export function TrainerFeedbackPage() {
  const [page, setPage] = useState(1);
  const [targetType, setTargetType] = useState('');
  const [rating, setRating] = useState('');

  const listParams = {
    page,
    limit: 15,
    ...(targetType ? { targetType } : {}),
    ...(rating ? { rating: Number(rating) } : {}),
  };

  const { data: summaryRes, isLoading: summaryLoading } = useQuery({
    queryKey: ['feedback', 'summary', 'trainer'],
    queryFn: () => feedbackApi.summary({}),
  });

  const {
    data: listRes,
    isLoading: listLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['feedback', 'trainer', listParams],
    queryFn: () => feedbackApi.list(listParams),
  });

  const summary = summaryRes?.data || {
    avgRating: 0,
    total: 0,
    distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  };
  const items = listRes?.data || [];
  const meta = listRes?.meta;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Feedback &amp; Ratings</h1>
        <p className="text-sm text-ink-muted">
          Trainee feedback across your assigned courses, library content, and trainer profile.
        </p>
      </div>

      <Card>
        <CardContent className="grid grid-cols-1 gap-6 p-6 md:grid-cols-3 md:items-center">
          <div className="space-y-1.5 border-surface-border md:border-r md:pr-6">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink-subtle">
              Average Rating
            </span>
            {summaryLoading ? (
              <div className="h-9 w-28 animate-pulse rounded bg-surface-muted" />
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-3xl font-bold tabular-nums text-ink">
                  {Number(summary.avgRating || 0).toFixed(1)}
                  <span className="text-lg font-medium text-ink-subtle">/5</span>
                </span>
                <StarDisplay rating={summary.avgRating} size="lg" />
              </div>
            )}
            <p className="text-xs text-ink-muted">
              Based on {summary.total ?? 0} verified trainee reviews
            </p>
          </div>

          <div className="space-y-1 border-surface-border md:border-r md:pr-6">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink-subtle">
              Total Reviews
            </span>
            <p className="text-3xl font-bold tabular-nums text-ink">{summary.total ?? 0}</p>
            <p className="text-xs text-ink-muted">Anonymous identities are masked automatically</p>
          </div>

          <div>
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-ink-subtle">
              Rating Distribution
            </span>
            <RatingDistributionBars distribution={summary.distribution} total={summary.total} />
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:max-w-lg">
        <Select
          label="Target type"
          placeholder="All targets"
          options={FEEDBACK_TARGET_OPTIONS}
          value={targetType}
          onChange={e => {
            setTargetType(e.target.value);
            setPage(1);
          }}
        />
        <Select
          label="Star rating"
          placeholder="All ratings"
          options={RATING_FILTER_OPTIONS}
          value={rating}
          onChange={e => {
            setRating(e.target.value);
            setPage(1);
          }}
        />
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-control border border-danger-100 bg-danger-50 p-4 text-sm text-danger-700"
        >
          Failed to load trainee feedback.{' '}
          <button type="button" onClick={() => refetch()} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      {listLoading ? (
        <div className="space-y-3">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<MessageSquare className="h-6 w-6 text-primary-700" aria-hidden="true" />}
          title="No reviews matching filters"
          description="Feedback submitted by enrolled trainees for your courses and resources appears here."
        />
      ) : (
        <div className="space-y-3">
          {items.map(item => {
            const anonymous = Boolean(item.isAnonymous || !item.trainee);
            return (
              <Card key={item.id}>
                <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <StarDisplay rating={item.rating} showValue />
                      <Badge variant="primary" className="capitalize">
                        {item.targetType}
                      </Badge>
                      <span className="text-sm font-semibold text-ink">{targetLabel(item)}</span>
                    </div>

                    {item.comment ? (
                      <p className="text-sm leading-relaxed text-ink">{item.comment}</p>
                    ) : (
                      <p className="text-xs italic text-ink-subtle">
                        Rating submitted without comment.
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                      {anonymous ? (
                        <Badge variant="neutral">
                          <EyeOff className="mr-1 inline h-3 w-3" aria-hidden="true" />
                          Anonymous trainee
                        </Badge>
                      ) : (
                        <span className="font-medium text-ink">
                          {item.trainee?.name || 'Trainee'}
                        </span>
                      )}
                      <span>· {formatDate(item.createdAt)}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {meta && (
        <Pagination
          page={meta.page}
          totalPages={meta.totalPages}
          total={meta.total}
          limit={meta.limit}
          onPageChange={setPage}
        />
      )}
    </div>
  );
}

export default TrainerFeedbackPage;
