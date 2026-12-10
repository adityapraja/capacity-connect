'use client';

import { useState } from 'react';
import Link from 'next/link';
import { FileText } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Pagination,
  SkeletonCard,
  Table,
} from '@/components';
import { useMyAttempts } from '@/features/attempts';

export function MyResultsPage() {
  const [page, setPage] = useState(1);
  const [limit] = useState(10);

  const query = useMyAttempts({ page, limit, sort: '-submittedAt' });

  const rawData = query.data?.data?.data ?? query.data?.data;
  const data = Array.isArray(rawData) ? rawData : rawData?.items || [];
  const meta = query.data?.data?.meta ||
    query.data?.meta || { page: 1, limit: 10, total: 0, totalPages: 1 };

  if (query.isLoading) {
    return (
      <Card role="status" aria-label="Loading your assessment results">
        <CardContent className="py-8">
          <SkeletonCard className="h-56" />
        </CardContent>
      </Card>
    );
  }

  const columns = [
    {
      key: 'assessment',
      header: 'Assessment',
      render: attempt => (
        <span className="font-medium text-ink">
          {attempt.questionnaire?.title || 'Unknown Assessment'}
        </span>
      ),
    },
    {
      key: 'course',
      header: 'Course',
      render: attempt => (
        <span className="text-ink-muted">{attempt.questionnaire?.course?.title || '—'}</span>
      ),
    },
    {
      key: 'attemptNo',
      header: 'Attempt',
      render: attempt => <span className="text-ink-muted">#{attempt.attemptNo || 1}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: attempt => (
        <Badge
          variant={
            attempt.status === 'submitted'
              ? 'success'
              : attempt.status === 'auto_submitted'
                ? 'warning'
                : 'secondary'
          }
        >
          {attempt.status?.replace('_', ' ')}
        </Badge>
      ),
    },
    {
      key: 'percentage',
      header: 'Score',
      align: 'right',
      render: attempt =>
        attempt.percentage !== null && attempt.percentage !== undefined
          ? `${attempt.percentage.toFixed(1)}%`
          : '—',
    },
    {
      key: 'passed',
      header: 'Result',
      render: attempt => (
        <Badge variant={attempt.passed ? 'success' : 'danger'}>
          {attempt.passed ? 'Pass' : 'Fail'}
        </Badge>
      ),
    },
    {
      key: 'submittedAt',
      header: 'Submitted',
      render: attempt =>
        attempt.submittedAt
          ? new Date(attempt.submittedAt).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              timeZone: 'UTC',
            })
          : '—',
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: attempt => (
        <Link
          href={`/trainee/results/${attempt.id || attempt._id}`}
          className="rounded text-sm font-medium text-primary-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700"
        >
          View Details
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">My Results</h1>
        <p className="text-sm text-ink-muted">View your assessment attempt history and scores</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Attempt History</CardTitle>
          <CardDescription>All your assessment attempts across courses</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {data.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-8 w-8" aria-hidden="true" />}
              title="No attempts yet"
              description="Start an assessment from your enrolled courses to see your scores and breakdown here."
              action={
                <Link href="/trainee/assessments">
                  <Button className="min-h-[44px]">Go to Assessments</Button>
                </Link>
              }
            />
          ) : (
            <>
              <Table
                columns={columns}
                data={data}
                keyField="id"
                stickyHeader
                ariaLabel="My assessment results"
              />

              <Pagination
                page={meta.page}
                totalPages={meta.totalPages}
                total={meta.total}
                limit={meta.limit}
                onPageChange={setPage}
              />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default MyResultsPage;
