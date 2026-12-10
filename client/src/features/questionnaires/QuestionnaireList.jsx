'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card,
  CardContent,
  Badge,
  Button,
  EmptyState,
  Skeleton,
  Pagination,
  Table,
  useToast,
} from '@/components';
import { formatDistanceToNow } from 'date-fns';
import {
  Plus,
  SquarePen,
  Copy,
  Eye,
  Trash2,
  TriangleAlert,
  CircleCheckBig,
  CircleX,
  Clock,
  FileText,
} from 'lucide-react';
import { questionnairesApi } from './api';

const STATUS_CONFIG = {
  draft: { label: 'Draft', variant: 'neutral', icon: FileText },
  published: { label: 'Published', variant: 'success', icon: CircleCheckBig },
  closed: { label: 'Closed', variant: 'danger', icon: CircleX },
};

function StatusBadge({ status }) {
  const config = STATUS_CONFIG[status] || { label: status, variant: 'neutral', icon: null };
  const Icon = config.icon;
  return (
    <Badge variant={config.variant} className="gap-1">
      {Icon && <Icon className="h-3 w-3" aria-hidden="true" />}
      {config.label}
    </Badge>
  );
}

function ActionButton({ children, onClick, disabled, variant = 'ghost', size = 'sm', title }) {
  return (
    <Button
      variant={variant}
      size={size}
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      className="gap-1"
    >
      {children}
    </Button>
  );
}

export function QuestionnaireList() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['questionnaires', page, statusFilter],
    queryFn: () => questionnairesApi.list({ page, limit: 10, status: statusFilter || undefined }),
    placeholderData: prev => prev,
  });

  const payload = data?.data;
  const questionnaires = Array.isArray(payload?.data) ? payload.data : payload || [];
  const meta = payload?.meta || { page: 1, totalPages: 1, total: 0 };

  const deleteMutation = useMutation({
    mutationFn: id => questionnairesApi.delete(id),
    onSuccess: () => {
      toast.success('Deleted', 'Questionnaire deleted successfully.');
      queryClient.invalidateQueries({ queryKey: ['questionnaires'] });
    },
    onError: err =>
      toast.error(
        'Delete Failed',
        err.response?.data?.error?.message || 'Could not delete questionnaire.'
      ),
  });

  const duplicateMutation = useMutation({
    mutationFn: id => questionnairesApi.duplicate(id),
    onSuccess: () => {
      toast.success('Duplicated', 'Questionnaire duplicated as a draft.');
      queryClient.invalidateQueries({ queryKey: ['questionnaires'] });
    },
    onError: err =>
      toast.error(
        'Duplicate Failed',
        err.response?.data?.error?.message || 'Could not duplicate questionnaire.'
      ),
  });

  const publishMutation = useMutation({
    mutationFn: id => questionnairesApi.updateStatus(id, 'published'),
    onSuccess: () => {
      toast.success('Published', 'Questionnaire is now live for trainees.');
      queryClient.invalidateQueries({ queryKey: ['questionnaires'] });
    },
    onError: err =>
      toast.error(
        'Publish Failed',
        err.response?.data?.error?.message || 'Could not publish questionnaire.'
      ),
  });

  const closeMutation = useMutation({
    mutationFn: id => questionnairesApi.updateStatus(id, 'closed'),
    onSuccess: () => {
      toast.success('Closed', 'Questionnaire is no longer accepting attempts.');
      queryClient.invalidateQueries({ queryKey: ['questionnaires'] });
    },
    onError: err =>
      toast.error(
        'Close Failed',
        err.response?.data?.error?.message || 'Could not close questionnaire.'
      ),
  });

  const handleCreate = () => {
    router.push('/trainer/questionnaires/create');
  };

  if (isLoading && !questionnaires.length) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading questionnaires">
        {[...Array(4)].map((_, i) => (
          <Card key={i}>
            <CardContent className="p-4">
              <div className="flex items-center gap-4">
                <Skeleton className="h-10 w-10 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        title="Failed to load questionnaires"
        description="Something went wrong while fetching questionnaires."
        action={
          <Button onClick={refetch} className="min-h-[44px]">
            Try Again
          </Button>
        }
      />
    );
  }

  const columns = [
    {
      key: 'title',
      header: 'Questionnaire',
      render: q => (
        <div>
          <p className="font-medium text-ink">{q.title || 'Untitled'}</p>
          <p className="text-xs text-ink-muted">{q.course?.title || 'No course'}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: q => <StatusBadge status={q.status} />,
    },
    {
      key: 'window',
      header: 'Window',
      render: q => (
        <div className="text-xs text-ink-muted space-y-1">
          <div className="flex items-center gap-1">
            <Clock className="h-3 w-3" aria-hidden="true" />
            Opens: {q.opensAt ? formatDistanceToNow(new Date(q.opensAt), { addSuffix: true }) : '—'}
          </div>
          <div className="flex items-center gap-1">
            <TriangleAlert className="h-3 w-3" aria-hidden="true" />
            Deadline:{' '}
            {q.deadline ? formatDistanceToNow(new Date(q.deadline), { addSuffix: true }) : '—'}
          </div>
        </div>
      ),
    },
    {
      key: 'attempts',
      header: 'Attempts',
      render: q => <span className="text-sm text-ink-muted">{q.maxAttempts || 1} max</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: q => {
        const qId = q.id || q._id;
        return (
          <div className="flex items-center justify-end gap-1">
            <ActionButton
              onClick={() => router.push(`/trainer/questionnaires/${qId}/performance`)}
              title="View analytics"
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
            </ActionButton>
            <ActionButton
              onClick={() => router.push(`/trainer/questionnaires/${qId}/edit`)}
              title="Edit"
              disabled={q.status !== 'draft'}
            >
              <SquarePen className="h-4 w-4" aria-hidden="true" />
            </ActionButton>
            <ActionButton
              onClick={() => duplicateMutation.mutate(qId)}
              title="Duplicate"
              disabled={duplicateMutation.isPending}
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
            </ActionButton>
            {q.status === 'draft' && (
              <ActionButton
                onClick={() => publishMutation.mutate(qId)}
                title="Publish"
                disabled={publishMutation.isPending}
                variant="secondary"
              >
                <CircleCheckBig className="h-4 w-4" aria-hidden="true" />
              </ActionButton>
            )}
            {q.status === 'published' && (
              <ActionButton
                onClick={() => closeMutation.mutate(qId)}
                title="Close"
                disabled={closeMutation.isPending}
                variant="secondary"
              >
                <CircleX className="h-4 w-4" aria-hidden="true" />
              </ActionButton>
            )}
            <ActionButton
              onClick={() => deleteMutation.mutate(qId)}
              title="Delete"
              disabled={deleteMutation.isPending || q.status !== 'draft'}
              variant="danger"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </ActionButton>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">My Questionnaires</h1>
          <p className="text-sm text-ink-muted">Manage your assessment questionnaires</p>
        </div>
        <Button
          onClick={handleCreate}
          leftIcon={<Plus className="h-4 w-4" />}
          className="whitespace-nowrap min-h-[44px]"
        >
          Create Questionnaire
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          variant={statusFilter === '' ? 'primary' : 'outline'}
          onClick={() => {
            setStatusFilter('');
            setPage(1);
          }}
          className="whitespace-nowrap min-h-[40px]"
        >
          All ({meta.total})
        </Button>
        {Object.keys(STATUS_CONFIG).map(status => (
          <Button
            key={status}
            variant={statusFilter === status ? 'primary' : 'outline'}
            onClick={() => {
              setStatusFilter(status);
              setPage(1);
            }}
            className="whitespace-nowrap min-h-[40px]"
          >
            {STATUS_CONFIG[status].label}
          </Button>
        ))}
      </div>

      {questionnaires.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-8 w-8" aria-hidden="true" />}
          title={statusFilter ? `No ${statusFilter} questionnaires` : 'No questionnaires yet'}
          description={
            statusFilter
              ? `You don't have any ${statusFilter} questionnaires right now.`
              : 'Create your first questionnaire to start building assessments.'
          }
          action={
            <Button
              onClick={handleCreate}
              leftIcon={<Plus className="h-4 w-4" />}
              className="min-h-[44px]"
            >
              Create Questionnaire
            </Button>
          }
        />
      ) : (
        <Card>
          <CardContent className="p-4 space-y-4">
            <Table
              columns={columns}
              data={questionnaires}
              keyField="id"
              stickyHeader
              ariaLabel="Questionnaires list"
            />
            {meta.totalPages > 1 && (
              <Pagination
                page={meta.page}
                totalPages={meta.totalPages}
                total={meta.total}
                limit={10}
                onPageChange={setPage}
              />
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default QuestionnaireList;
