'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Pagination,
  Select,
  SkeletonCard,
  Table,
  useToast,
} from '@/components';
import { trainerMonitoringApi } from './api';

const STATUS_BADGE = {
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

export function TraineeResultsPage({ questionnaireId }) {
  const params = useParams();
  const effectiveId = questionnaireId || params?.id;
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const query = useQuery({
    queryKey: [
      'trainer-monitoring',
      'trainee-results',
      effectiveId,
      { page, limit, status: statusFilter },
    ],
    queryFn: () =>
      trainerMonitoringApi.getTraineeResults(effectiveId, {
        page,
        limit,
        status: statusFilter || undefined,
      }),
    enabled: !!effectiveId,
  });

  const rawData = query.data?.data;
  const data = Array.isArray(rawData) ? rawData : rawData?.items || [];
  const meta = query.data?.meta || rawData?.meta || { page: 1, limit: 20, total: 0, totalPages: 1 };

  const handleExport = async () => {
    try {
      const blob = await trainerMonitoringApi.exportResults(effectiveId);
      const filename = `questionnaire-${effectiveId}-results.csv`;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success('Export Ready', 'Trainee results downloaded as CSV.');
    } catch (err) {
      toast.error(
        'Export Failed',
        err.response?.data?.error?.message || 'Could not download CSV results. Please try again.'
      );
    }
  };

  if (query.isLoading) {
    return (
      <Card className="mt-6" role="status" aria-label="Loading trainee results">
        <CardContent className="pt-6">
          <SkeletonCard className="h-64" />
        </CardContent>
      </Card>
    );
  }

  const filteredData = data.filter(item => {
    if (!search.trim()) return true;
    const term = search.trim().toLowerCase();
    const traineeName = item.trainee?.name?.toLowerCase() || '';
    const traineeEmail = item.trainee?.email?.toLowerCase() || '';
    return traineeName.includes(term) || traineeEmail.includes(term);
  });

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
      key: 'attemptNo',
      header: 'Attempt #',
      align: 'right',
      render: item => <span className="text-ink-muted">#{item.attemptNo || 1}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: item => (
        <Badge variant={STATUS_BADGE[item.status]?.variant || 'outline'}>
          {STATUS_BADGE[item.status]?.label || item.status}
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
      key: 'passed',
      header: 'Result',
      render: item => (
        <Badge variant={item.passed ? 'success' : 'danger'}>{item.passed ? 'Pass' : 'Fail'}</Badge>
      ),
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

  return (
    <Card className="mt-6">
      <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <CardTitle>Trainee Results</CardTitle>
          <CardDescription>Detailed attempt results with CSV export</CardDescription>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <Input
            aria-label="Search trainee results by name or email"
            placeholder="Search by name or email..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            containerClassName="w-full sm:w-56"
          />
          <Select
            aria-label="Filter trainee results by status"
            value={statusFilter}
            onChange={e => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            placeholder="All Statuses"
            containerClassName="w-full sm:w-44"
            options={[
              { value: 'in_progress', label: 'In Progress' },
              { value: 'submitted', label: 'Submitted' },
              { value: 'auto_submitted', label: 'Auto-Submitted' },
            ]}
          />
          <Button
            onClick={handleExport}
            leftIcon={<Download className="w-4 h-4" />}
            className="w-full sm:w-auto min-h-[44px]"
          >
            Export CSV
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <Table
          columns={columns}
          data={filteredData}
          keyField="id"
          stickyHeader
          ariaLabel="Trainee results table"
          emptyTitle="No matching results"
          emptyDescription="Try clearing your search or selecting a different attempt status."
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

export default TraineeResultsPage;
