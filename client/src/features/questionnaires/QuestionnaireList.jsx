import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { questionnairesApi } from './api.js';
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
} from '../../components/index.js';
import { formatDistanceToNow } from 'date-fns';
import {
  Plus,
  Edit,
  Copy,
  Eye,
  Trash2,
  Loader2,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Clock,
  FileText,
} from 'lucide-react';

const STATUS_CONFIG = {
  draft: { label: 'Draft', variant: 'secondary', icon: FileText },
  published: { label: 'Published', variant: 'success', icon: CheckCircle },
  closed: { label: 'Closed', variant: 'danger', icon: XCircle },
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

function ActionButton({ children, onClick, disabled, variant = 'ghost', size = 'sm', title }) {
  return (
    <Button
      variant={variant}
      size={size}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="gap-1"
    >
      {children}
    </Button>
  );
}

export function QuestionnaireList() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['questionnaires', page, statusFilter],
    queryFn: () => questionnairesApi.list({ page, limit: 10, status: statusFilter || undefined }),
    placeholderData: prev => prev,
  });

  const questionnaires = data?.data || [];
  const meta = data?.meta || { page: 1, totalPages: 1, total: 0 };

  const createMutation = useMutation({
    mutationFn: data => questionnairesApi.create(data),
    onSuccess: () => {
      toast.success('Created', 'Questionnaire created successfully');
      queryClient.invalidateQueries({ queryKey: ['questionnaires'] });
    },
    onError: err =>
      toast.error('Failed', err.response?.data?.error?.message || 'Could not create questionnaire'),
  });

  const deleteMutation = useMutation({
    mutationFn: id => questionnairesApi.delete(id),
    onMutate: async id => {
      await queryClient.cancelQueries({ queryKey: ['questionnaires'] });
      const previous = queryClient.getQueryData(['questionnaires']);
      queryClient.setQueryData(['questionnaires'], old => {
        if (!old?.data) return old;
        return { ...old, data: old.data.filter(q => q.id !== id) };
      });
      return { previous };
    },
    onError: (err, _, context) => {
      if (context?.previous) queryClient.setQueryData(['questionnaires'], context.previous);
      toast.error('Failed', err.response?.data?.error?.message || 'Could not delete questionnaire');
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['questionnaires'] }),
  });

  const duplicateMutation = useMutation({
    mutationFn: id => questionnairesApi.duplicate(id),
    onSuccess: () => {
      toast.success('Duplicated', 'Questionnaire duplicated successfully');
      queryClient.invalidateQueries({ queryKey: ['questionnaires'] });
    },
    onError: err =>
      toast.error(
        'Failed',
        err.response?.data?.error?.message || 'Could not duplicate questionnaire'
      ),
  });

  const publishMutation = useMutation({
    mutationFn: id => questionnairesApi.updateStatus(id, 'published'),
    onSuccess: () => {
      toast.success('Published', 'Questionnaire is now live for trainees');
      queryClient.invalidateQueries({ queryKey: ['questionnaires'] });
    },
    onError: err =>
      toast.error(
        'Failed',
        err.response?.data?.error?.message || 'Could not publish questionnaire'
      ),
  });

  const closeMutation = useMutation({
    mutationFn: id => questionnairesApi.updateStatus(id, 'closed'),
    onSuccess: () => {
      toast.success('Closed', 'Questionnaire is no longer accepting attempts');
      queryClient.invalidateQueries({ queryKey: ['questionnaires'] });
    },
    onError: err =>
      toast.error('Failed', err.response?.data?.error?.message || 'Could not close questionnaire'),
  });

  const handleCreate = () => {
    createMutation.mutate(
      {
        title: '',
        course: '',
        subject: '',
        durationMinutes: 30,
        passMarks: 0,
        opensAt: new Date(Date.now() + 86400000).toISOString(),
        deadline: new Date(Date.now() + 172800000).toISOString(),
        maxAttempts: 1,
        shuffleQuestions: false,
        shuffleOptions: false,
        showAnswersAfter: 'never',
      },
      {
        onSuccess: newQ => navigate(`/trainer/questionnaires/${newQ.id}`),
      }
    );
  };

  if (isLoading && !questionnaires.length) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading questionnaires">
        {[...Array(5)].map((_, i) => (
          <Card key={i}>
            <CardContent className="p-4">
              <div className="flex items-center gap-4">
                <Skeleton className="h-10 w-10 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                  <Skeleton className="h-2 w-1/4" />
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
        description="Please try again later."
        actionLabel="Retry"
        onAction={refetch}
      />
    );
  }

  if (questionnaires.length === 0) {
    return (
      <EmptyState
        title={statusFilter ? `No ${statusFilter} questionnaires` : 'No questionnaires yet'}
        description={
          statusFilter
            ? `You don't have any ${statusFilter} questionnaires right now.`
            : 'Create your first questionnaire to start building assessments.'
        }
        actionLabel="Create Questionnaire"
        onAction={handleCreate}
        icon={<FileText className="h-12 w-12 text-muted-foreground" />}
      />
    );
  }

  const columns = [
    {
      key: 'title',
      header: 'Questionnaire',
      render: q => (
        <div>
          <p className="font-medium">{q.title || 'Untitled'}</p>
          <p className="text-xs text-muted-foreground">{q.course?.title || 'No course'}</p>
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
        <div className="text-sm text-muted-foreground space-y-1">
          <div className="flex items-center gap-1">
            <Clock className="h-3 w-3" />
            Opens: {q.opensAt ? formatDistanceToNow(new Date(q.opensAt), { addSuffix: true }) : '—'}
          </div>
          <div className="flex items-center gap-1">
            <AlertTriangle className="h-3 w-3" />
            Deadline:{' '}
            {q.deadline ? formatDistanceToNow(new Date(q.deadline), { addSuffix: true }) : '—'}
          </div>
        </div>
      ),
    },
    {
      key: 'attempts',
      header: 'Attempts',
      render: q => <span className="text-sm text-muted-foreground">{q.maxAttempts || 1} max</span>,
    },
    {
      key: 'actions',
      header: '',
      render: q => (
        <div className="flex items-center gap-1">
          <ActionButton
            onClick={() => navigate(`/trainer/questionnaires/${q.id}`)}
            title="View details"
          >
            <Eye className="h-4 w-4" />
          </ActionButton>
          <ActionButton
            onClick={() => navigate(`/trainer/questionnaires/${q.id}/edit`)}
            title="Edit"
            disabled={q.status !== 'draft'}
          >
            <Edit className="h-4 w-4" />
          </ActionButton>
          <ActionButton
            onClick={() => duplicateMutation.mutate(q.id)}
            title="Duplicate"
            disabled={duplicateMutation.isPending}
          >
            <Copy className="h-4 w-4" />
          </ActionButton>
          {q.status === 'draft' && (
            <ActionButton
              onClick={() => publishMutation.mutate(q.id)}
              title="Publish"
              disabled={publishMutation.isPending}
              variant="secondary"
            >
              <CheckCircle className="h-4 w-4" />
            </ActionButton>
          )}
          {q.status === 'published' && (
            <ActionButton
              onClick={() => closeMutation.mutate(q.id)}
              title="Close"
              disabled={closeMutation.isPending}
              variant="secondary"
            >
              <XCircle className="h-4 w-4" />
            </ActionButton>
          )}
          <ActionButton
            onClick={() => deleteMutation.mutate(q.id)}
            title="Delete"
            disabled={deleteMutation.isPending || q.status !== 'draft'}
            variant="destructive"
          >
            <Trash2 className="h-4 w-4" />
          </ActionButton>
          {(publishMutation.isPending ||
            closeMutation.isPending ||
            deleteMutation.isPending ||
            duplicateMutation.isPending) && (
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground ml-1" />
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">My Questionnaires</h1>
          <p className="text-muted-foreground">Manage your assessment questionnaires</p>
        </div>
        <Button onClick={handleCreate} className="whitespace-nowrap">
          <Plus className="h-4 w-4 mr-2" />
          Create Questionnaire
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          variant={statusFilter === '' ? 'primary' : 'outline'}
          onClick={() => setStatusFilter('')}
          className="whitespace-nowrap"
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
            className="whitespace-nowrap"
          >
            {STATUS_CONFIG[status].label}
          </Button>
        ))}
      </div>

      <Card>
        <CardContent className="p-0">
          <Table columns={columns} data={questionnaires} key="questionnaires-table" />
          {meta.totalPages > 1 && (
            <div className="px-4 py-3 border-t border-border">
              <Pagination
                page={meta.page}
                totalPages={meta.totalPages}
                total={meta.total}
                limit={10}
                onPageChange={setPage}
              />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default QuestionnaireList;
