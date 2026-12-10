'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Pagination,
  Select,
  SkeletonCard,
  Table,
} from '@/components';
import { trainerMonitoringApi } from './api';

const STATUS_BADGE = {
  not_started: { variant: 'outline', label: 'Not Started' },
  in_progress: { variant: 'secondary', label: 'In Progress' },
  submitted: { variant: 'success', label: 'Submitted' },
  auto_submitted: { variant: 'warning', label: 'Auto-Submitted' },
};

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  });
}

export function ParticipationPage({ questionnaireId }) {
  const params = useParams();
  const effectiveId = questionnaireId || params?.id;
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [statusFilter, setStatusFilter] = useState('');

  const query = useQuery({
    queryKey: [
      'trainer-monitoring',
      'participation',
      effectiveId,
      { page, limit, status: statusFilter },
    ],
    queryFn: () =>
      trainerMonitoringApi.getParticipation(effectiveId, {
        page,
        limit,
        status: statusFilter || undefined,
      }),
    enabled: !!effectiveId,
  });

  const rawData = query.data?.data;
  const data = Array.isArray(rawData) ? rawData : rawData?.items || [];
  const meta = query.data?.meta || rawData?.meta || { page: 1, limit: 20, total: 0, totalPages: 1 };

  if (query.isLoading) {
    return (
      <Card className="mt-6" role="status" aria-label="Loading participation data">
        <CardContent className="pt-6">
          <SkeletonCard className="h-64" />
        </CardContent>
      </Card>
    );
  }

  const columns = [
    {
      key: 'trainee',
      header: 'Trainee',
      render: item => (
        <div>
          <p className="font-medium text-ink">{item.trainee?.name || 'Unknown'}</p>
          <p className="text-xs text-ink-muted">{item.trainee?.email || ''}</p>
        </div>
      ),
    },
    {
      key: 'enrollmentStatus',
      header: 'Enrollment',
      render: item => (
        <Badge variant={item.enrollmentStatus === 'completed' ? 'success' : 'outline'}>
          {item.enrollmentStatus}
        </Badge>
      ),
    },
    {
      key: 'attemptStatus',
      header: 'Attempt Status',
      render: item => (
        <Badge variant={STATUS_BADGE[item.attemptStatus]?.variant || 'outline'}>
          {STATUS_BADGE[item.attemptStatus]?.label || item.attemptStatus}
        </Badge>
      ),
    },
    {
      key: 'score',
      header: 'Score',
      align: 'right',
      render: item =>
        item.score !== null && item.score !== undefined ? `${item.score.toFixed(1)}%` : '—',
    },
    {
      key: 'startedAt',
      header: 'Started At',
      render: item => <span className="text-ink-muted">{formatDate(item.startedAt)}</span>,
    },
    {
      key: 'submittedAt',
      header: 'Submitted At',
      render: item => <span className="text-ink-muted">{formatDate(item.submittedAt)}</span>,
    },
  ];

  const rows = data.map((item, idx) => ({
    ...item,
    rowKey: item.trainee?.id || item.trainee?._id || `row-${idx}`,
  }));

  return (
    <Card className="mt-6">
      <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>Participation Overview</CardTitle>
          <CardDescription>Trainee participation status for this assessment</CardDescription>
        </div>
        <div className="w-full sm:w-56">
          <Select
            aria-label="Filter participation by status"
            value={statusFilter}
            onChange={e => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            placeholder="All Statuses"
            options={[
              { value: 'not_started', label: 'Not Started' },
              { value: 'in_progress', label: 'In Progress' },
              { value: 'submitted', label: 'Submitted' },
              { value: 'auto_submitted', label: 'Auto-Submitted' },
            ]}
          />
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-sm text-ink-muted">Total Trainees</p>
              <p className="text-2xl font-bold text-ink tabular-nums">{meta.total}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-sm text-ink-muted">Not Started</p>
              <p className="text-2xl font-bold text-ink-muted tabular-nums">
                {data.filter(d => d.attemptStatus === 'not_started').length}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-sm text-ink-muted">In Progress</p>
              <p className="text-2xl font-bold text-primary-700 tabular-nums">
                {data.filter(d => d.attemptStatus === 'in_progress').length}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-sm text-ink-muted">Completed</p>
              <p className="text-2xl font-bold text-success-700 tabular-nums">
                {data.filter(d => ['submitted', 'auto_submitted'].includes(d.attemptStatus)).length}
              </p>
            </CardContent>
          </Card>
        </div>

        <Table
          columns={columns}
          data={rows}
          keyField="rowKey"
          stickyHeader
          ariaLabel="Trainee participation table"
          emptyTitle="No participants found"
          emptyDescription="Try clearing your status filter or check back once trainees enroll."
        />

        <Pagination
          page={meta.page}
          totalPages={meta.totalPages}
          total={meta.total}
          limit={meta.limit}
          onPageChange={setPage}
        />
      </CardContent>
    </Card>
  );
}

export default ParticipationPage;
