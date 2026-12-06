import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Pencil, Pin, Plus, Search, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Input,
  Modal,
  Pagination,
  Select,
  Table,
  useToast,
} from '../../components/index.js';
import { applyServerValidationErrors, useZodForm } from '../../utils/form.js';
import { announcementsApi } from './api.js';
import { ANNOUNCEMENT_TYPE_OPTIONS, announcementSchema } from './schemas.js';

const TYPE_VARIANT = {
  announcement: 'primary',
  achievement: 'success',
  new_content: 'info',
  notification: 'warning',
};

function toDateTimeLocal(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function getAnnouncementStatus(item) {
  const now = new Date();
  if (item.expiresAt && new Date(item.expiresAt) <= now) {
    return { label: 'Expired', variant: 'neutral' };
  }
  if (!item.isPublished) {
    if (item.refModel === 'LibraryItem' && item.type === 'new_content') {
      return { label: 'Suggested', variant: 'info' };
    }
    if (item.publishAt && new Date(item.publishAt) > now) {
      return { label: 'Scheduled', variant: 'info' };
    }
    return { label: 'Draft', variant: 'warning' };
  }
  return { label: 'Active', variant: 'success' };
}

function formatDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AnnouncementsManagerPage() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [formError, setFormError] = useState('');

  const queryParams = {
    page,
    limit: 20,
    includeScheduled: 'true',
    ...(search.trim() ? { q: search.trim() } : {}),
    ...(typeFilter ? { type: typeFilter } : {}),
  };

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['announcements', 'admin', queryParams],
    queryFn: () => announcementsApi.list(queryParams),
  });

  const items = data?.data || [];
  const meta = data?.meta;

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useZodForm(announcementSchema, {
    defaultValues: {
      type: 'announcement',
      title: '',
      body: '',
      link: '',
      pinned: false,
      publishAt: '',
      expiresAt: '',
      isPublished: true,
    },
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['announcements'] });
    queryClient.invalidateQueries({ queryKey: ['home'] });
  };

  const saveMutation = useMutation({
    mutationFn: ({ id, payload }) =>
      id ? announcementsApi.update(id, payload) : announcementsApi.create(payload),
    onSuccess: (_res, vars) => {
      toast.success(vars.id ? 'Announcement updated' : 'Announcement saved');
      setModalOpen(false);
      setEditingItem(null);
      setFormError('');
      invalidate();
    },
    onError: err => {
      setFormError(applyServerValidationErrors(err, setError));
    },
  });

  const pinMutation = useMutation({
    mutationFn: ({ id, pinned }) => announcementsApi.update(id, { pinned }),
    onSuccess: (_res, vars) => {
      toast.success(vars.pinned ? 'Announcement pinned' : 'Announcement unpinned');
      invalidate();
    },
    onError: err => {
      toast.error('Update failed', err?.response?.data?.error?.message || 'Unable to update pin.');
    },
  });

  const publishMutation = useMutation({
    mutationFn: id =>
      announcementsApi.update(id, { isPublished: true, publishAt: new Date().toISOString() }),
    onSuccess: () => {
      toast.success('Suggestion approved and published');
      invalidate();
    },
    onError: err => {
      toast.error(
        'Publish failed',
        err?.response?.data?.error?.message || 'Unable to publish suggestion.'
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: id => announcementsApi.remove(id),
    onSuccess: () => {
      toast.success('Announcement deleted');
      setDeleteTarget(null);
      invalidate();
    },
    onError: err => {
      toast.error(
        'Delete failed',
        err?.response?.data?.error?.message || 'Unable to delete announcement.'
      );
    },
  });

  const openCreateModal = () => {
    setEditingItem(null);
    setFormError('');
    reset({
      type: 'announcement',
      title: '',
      body: '',
      link: '',
      pinned: false,
      publishAt: toDateTimeLocal(new Date()),
      expiresAt: '',
      isPublished: true,
    });
    setModalOpen(true);
  };

  const openEditModal = item => {
    setEditingItem(item);
    setFormError('');
    reset({
      type: item.type || 'announcement',
      title: item.title || '',
      body: item.body || '',
      link: item.link || '',
      pinned: Boolean(item.pinned),
      publishAt: toDateTimeLocal(item.publishAt),
      expiresAt: toDateTimeLocal(item.expiresAt),
      isPublished: item.isPublished !== false,
    });
    setModalOpen(true);
  };

  const onSubmit = values => {
    setFormError('');
    const payload = {
      type: values.type,
      title: values.title.trim(),
      ...(values.body?.trim()
        ? { body: values.body.trim() }
        : { body: editingItem ? null : undefined }),
      ...(values.link?.trim()
        ? { link: values.link.trim() }
        : { link: editingItem ? null : undefined }),
      pinned: Boolean(values.pinned),
      ...(values.publishAt ? { publishAt: new Date(values.publishAt).toISOString() } : {}),
      ...(values.expiresAt
        ? { expiresAt: new Date(values.expiresAt).toISOString() }
        : editingItem
          ? { expiresAt: null }
          : {}),
      isPublished: Boolean(values.isPublished),
    };
    saveMutation.mutate({ id: editingItem?.id, payload });
  };

  const columns = [
    {
      key: 'title',
      header: 'Announcement',
      render: row => (
        <div className="max-w-md whitespace-normal">
          <div className="flex items-center gap-2">
            <span className="font-medium text-ink">{row.title}</span>
            {row.pinned && (
              <Pin className="h-3.5 w-3.5 shrink-0 text-primary-700" aria-label="Pinned" />
            )}
          </div>
          {row.body && <p className="mt-0.5 line-clamp-1 text-xs text-ink-muted">{row.body}</p>}
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      render: row => (
        <Badge variant={TYPE_VARIANT[row.type] || 'neutral'}>
          {ANNOUNCEMENT_TYPE_OPTIONS.find(opt => opt.value === row.type)?.label || row.type}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: row => {
        const st = getAnnouncementStatus(row);
        return <Badge variant={st.variant}>{st.label}</Badge>;
      },
    },
    {
      key: 'publishAt',
      header: 'Schedule window',
      render: row => (
        <div className="text-xs text-ink-muted">
          <div>From: {formatDate(row.publishAt)}</div>
          <div>Until: {row.expiresAt ? formatDate(row.expiresAt) : 'No expiry'}</div>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: row => (
        <div className="inline-flex items-center justify-end gap-1">
          {!row.isPublished && row.refModel === 'LibraryItem' && row.type === 'new_content' && (
            <Button
              size="sm"
              variant="outline"
              leftIcon={<CheckCircle2 className="h-3.5 w-3.5 text-success-600" />}
              onClick={() => publishMutation.mutate(row.id)}
            >
              Approve
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => pinMutation.mutate({ id: row.id, pinned: !row.pinned })}
          >
            {row.pinned ? 'Unpin' : 'Pin'}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<Pencil className="h-3.5 w-3.5" />}
            onClick={() => openEditModal(row)}
          >
            Edit
          </Button>
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<Trash2 className="h-3.5 w-3.5 text-danger-600" />}
            onClick={() => setDeleteTarget(row)}
          >
            Delete
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">Announcements</h1>
          <p className="text-sm text-ink-muted">
            Publish homepage highlights, pinned notices, achievements, and new content alerts.
          </p>
        </div>
        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openCreateModal}>
          New announcement
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input
          label="Search announcements"
          placeholder="Search title or message..."
          leftAddon={<Search className="h-4 w-4" />}
          value={search}
          onChange={e => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <Select
          label="Filter by type"
          placeholder="All types"
          options={ANNOUNCEMENT_TYPE_OPTIONS}
          value={typeFilter}
          onChange={e => {
            setTypeFilter(e.target.value);
            setPage(1);
          }}
        />
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-control border border-danger-100 bg-danger-50 p-4 text-sm text-danger-700"
        >
          Failed to load announcements.{' '}
          <button type="button" onClick={() => refetch()} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      <Table
        columns={columns}
        data={items}
        loading={isLoading}
        emptyTitle="No announcements yet"
        emptyDescription="Create an announcement or achievement highlight for the homepage."
        emptyAction={
          <Button size="sm" onClick={openCreateModal}>
            New announcement
          </Button>
        }
      />

      {meta && (
        <Pagination
          page={meta.page}
          totalPages={meta.totalPages}
          total={meta.total}
          limit={meta.limit}
          onPageChange={setPage}
        />
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        size="lg"
        title={editingItem ? 'Edit announcement' : 'New announcement'}
        description="Announcements published with future dates stay hidden until their publish window."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="announcement-form" loading={saveMutation.isPending}>
              {editingItem ? 'Save changes' : 'Publish announcement'}
            </Button>
          </div>
        }
      >
        <form
          id="announcement-form"
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4"
          noValidate
        >
          {formError && (
            <div
              role="alert"
              className="rounded-control border border-danger-100 bg-danger-50 px-3 py-2 text-sm text-danger-700"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Title"
              required
              placeholder="e.g. 500 trainees certified in Data Analytics"
              error={errors.title?.message}
              containerClassName="sm:col-span-2"
              {...register('title')}
            />

            <Select
              label="Type"
              options={ANNOUNCEMENT_TYPE_OPTIONS}
              error={errors.type?.message}
              {...register('type')}
            />

            <Input
              label="Optional link"
              placeholder="/courses or https://..."
              error={errors.link?.message}
              {...register('link')}
            />

            <Input
              label="Publish at"
              type="datetime-local"
              error={errors.publishAt?.message}
              {...register('publishAt')}
            />

            <Input
              label="Expires at (optional)"
              type="datetime-local"
              error={errors.expiresAt?.message}
              {...register('expiresAt')}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="announcement-body" className="block text-sm font-medium text-ink">
              Message body
            </label>
            <textarea
              id="announcement-body"
              rows={3}
              placeholder="Write a clear summary for learners and trainers..."
              className="block w-full rounded-control border border-surface-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-600"
              {...register('body')}
            />
            {errors.body?.message && (
              <p className="text-xs text-danger-600">{errors.body.message}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <label className="inline-flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-surface-border text-primary-600 focus:ring-primary-600"
                {...register('pinned')}
              />
              Pin to top of homepage
            </label>

            <label className="inline-flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-surface-border text-primary-600 focus:ring-primary-600"
                {...register('isPublished')}
              />
              Published
            </label>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete announcement?"
        description={`Remove "${deleteTarget?.title || ''}" permanently from announcements?`}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(deleteTarget.id)}
            >
              Delete
            </Button>
          </div>
        }
      >
        <p className="text-sm text-ink-muted">
          This action cannot be undone and is recorded in the audit log.
        </p>
      </Modal>
    </div>
  );
}

export default AnnouncementsManagerPage;
