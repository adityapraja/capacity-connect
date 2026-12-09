'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { CircleCheckBig, Download, LoaderCircle, Play, Search, User, CircleX } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Pagination,
  Table,
} from '@/components';
import { enrollmentsApi } from './enrollments.api';

const STATUS_CONFIG = {
  enrolled: { label: 'Enrolled', variant: 'info', icon: Play },
  in_progress: { label: 'In Progress', variant: 'warning', icon: LoaderCircle },
  completed: { label: 'Completed', variant: 'success', icon: CircleCheckBig },
  dropped: { label: 'Dropped', variant: 'secondary', icon: CircleX },
};

function StatusBadge({ status }) {
  const config = STATUS_CONFIG[status] || { label: status, variant: 'default', icon: null };
  const Icon = config.icon;
  return (
    <Badge variant={config.variant} className="gap-1">
      {Icon && <Icon className="h-3 w-3" />}
      {config.label}
    </Badge>
  );
}

export function ParticipantsList({ courseId }) {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['participants', courseId, page, statusFilter, search],
    queryFn: () =>
      enrollmentsApi
        .getParticipants(courseId, {
          page,
          limit: 20,
          status: statusFilter || undefined,
        })
        .then(r => r.data),
    enabled: !!courseId,
    placeholderData: prev => prev,
  });

  const participants = Array.isArray(data?.data) ? data.data : [];
  const meta = data?.meta || { page: 1, totalPages: 1, total: participants.length };

  const columns = [
    {
      key: 'trainee',
      header: 'Trainee',
      render: row => (
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-50 font-medium text-primary-700">
            {row.trainee?.name?.[0]?.toUpperCase() || '?'}
          </div>
          <div>
            <p className="font-medium">{row.trainee?.name || 'Unknown'}</p>
            <p className="text-sm text-ink-muted">{row.trainee?.email || 'No email'}</p>
          </div>
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: row => <StatusBadge status={row.status} /> },
    {
      key: 'progressPercent',
      header: 'Progress',
      render: row => (
        <div className="w-32">
          <div className="h-2 overflow-hidden rounded-full bg-surface-subtle">
            <div
              className="h-full bg-primary-600 transition-all duration-300"
              style={{ width: `${row.progressPercent || 0}%` }}
            />
          </div>
          <span className="text-xs text-ink-muted">{row.progressPercent || 0}%</span>
        </div>
      ),
    },
    {
      key: 'enrolledAt',
      header: 'Enrolled',
      render: row => (
        <span className="text-sm text-ink-muted">
          {row.enrolledAt
            ? formatDistanceToNow(new Date(row.enrolledAt), { addSuffix: true })
            : '—'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      render: row => (
        <div className="flex items-center gap-1">
          {row.status === 'enrolled' || row.status === 'in_progress' ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => router.push(`/profiles/${row.trainee?.id}`)}
            >
              View
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-4">
          <Table columns={columns} data={[]} loading emptyTitle="Loading participants..." />
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent className="p-4">
          <EmptyState title="Failed to load participants" actionLabel="Retry" onAction={refetch} />
        </CardContent>
      </Card>
    );
  }

  if (participants.length === 0) {
    return (
      <Card>
        <CardContent className="p-4">
          <EmptyState
            title={statusFilter ? `No ${statusFilter} participants` : 'No participants yet'}
            description="Enrolled trainees will appear here."
            icon={<User className="h-12 w-12 text-ink-muted" />}
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle>Participants ({meta.total})</CardTitle>
        <div className="flex flex-wrap gap-2">
          <div className="relative max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <Input
              placeholder="Search trainees..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-9"
              onKeyDown={e => e.key === 'Enter' && refetch()}
            />
          </div>
          <select
            value={statusFilter}
            onChange={e => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-surface-border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-600"
          >
            <option value="">All Statuses</option>
            {Object.keys(STATUS_CONFIG).map(s => (
              <option key={s} value={s}>
                {STATUS_CONFIG[s].label}
              </option>
            ))}
          </select>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            <Download className="mr-1 h-4 w-4" />
            Export CSV
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <Table columns={columns} data={participants} key="participants-table" />
        {meta.totalPages > 1 && (
          <div className="border-t border-surface-border px-4 py-3">
            <Pagination
              page={meta.page}
              totalPages={meta.totalPages}
              total={meta.total}
              limit={20}
              onPageChange={setPage}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default ParticipantsList;
