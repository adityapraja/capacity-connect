import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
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
import { subjectsApi } from './api.js';
import { subjectSchema } from './schemas.js';

const STATUS_FILTER_OPTIONS = [
  { value: 'true', label: 'Active' },
  { value: 'false', label: 'Inactive' },
];

export function SubjectsManagerPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalMode, setModalMode] = useState(null); // null | 'create' | 'edit'
  const [editingSubject, setEditingSubject] = useState(null);
  const [deactivateTarget, setDeactivateTarget] = useState(null);
  const [formError, setFormError] = useState('');
  const [deactivateError, setDeactivateError] = useState('');

  const queryParams = {
    page,
    limit: 20,
    ...(search.trim() ? { q: search.trim() } : {}),
    ...(statusFilter ? { isActive: statusFilter } : {}),
  };

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['subjects', queryParams],
    queryFn: () => subjectsApi.list(queryParams),
  });

  const { data: parentData } = useQuery({
    queryKey: ['subjects', 'all-active'],
    queryFn: () => subjectsApi.list({ isActive: 'true', limit: 100 }),
  });

  const subjects = data?.data || [];
  const meta = data?.meta;
  const parentOptions = (parentData?.data || [])
    .filter(s => !editingSubject || s.id !== editingSubject.id)
    .map(s => ({ value: s.id, label: `${s.name} (${s.code})` }));

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useZodForm(subjectSchema, {
    defaultValues: { name: '', code: '', description: '', parent: '' },
  });

  const invalidateSubjects = () => {
    queryClient.invalidateQueries({ queryKey: ['subjects'] });
  };

  const saveMutation = useMutation({
    mutationFn: ({ id, payload }) =>
      id ? subjectsApi.update(id, payload) : subjectsApi.create(payload),
    onSuccess: (_res, vars) => {
      toast.success(vars.id ? 'Subject updated' : 'Subject created');
      setModalMode(null);
      setEditingSubject(null);
      setFormError('');
      invalidateSubjects();
    },
    onError: err => {
      setFormError(applyServerValidationErrors(err, setError));
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, isActive }) =>
      isActive ? subjectsApi.update(id, { isActive: true }) : subjectsApi.deactivate(id),
    onSuccess: (_res, vars) => {
      toast.success(vars.isActive ? 'Subject reactivated' : 'Subject deactivated');
      setDeactivateTarget(null);
      setDeactivateError('');
      invalidateSubjects();
    },
    onError: err => {
      const msg = err?.response?.data?.error?.message || 'Unable to update subject status.';
      if (!err?.response?.data) {
        toast.error('Update failed', msg);
      } else {
        setDeactivateError(msg);
      }
    },
  });

  const openCreateModal = () => {
    setEditingSubject(null);
    setFormError('');
    reset({ name: '', code: '', description: '', parent: '' });
    setModalMode('create');
  };

  const openEditModal = subject => {
    setEditingSubject(subject);
    setFormError('');
    reset({
      name: subject.name || '',
      code: subject.code || '',
      description: subject.description || '',
      parent: subject.parent?.id || subject.parent || '',
    });
    setModalMode('edit');
  };

  const onSubmit = values => {
    setFormError('');
    const payload = {
      name: values.name,
      code: values.code,
      ...(values.description ? { description: values.description } : {}),
      parent: values.parent || null,
    };
    saveMutation.mutate({ id: editingSubject?.id, payload });
  };

  const columns = [
    {
      key: 'name',
      header: 'Subject',
      render: row => (
        <div className="min-w-[180px]">
          <p className="font-medium text-ink">{row.name}</p>
          {row.parent?.name && <p className="text-xs text-ink-muted">Parent: {row.parent.name}</p>}
        </div>
      ),
    },
    {
      key: 'code',
      header: 'Code',
      render: row => (
        <Badge variant="neutral" className="font-mono">
          {row.code}
        </Badge>
      ),
    },
    {
      key: 'description',
      header: 'Description',
      render: row => (
        <span className="block max-w-xs truncate text-ink-muted">{row.description || '—'}</span>
      ),
    },
    {
      key: 'isActive',
      header: 'Status',
      render: row => (
        <Badge variant={row.isActive ? 'success' : 'neutral'} dot>
          {row.isActive ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: row => (
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="outline" onClick={() => openEditModal(row)}>
            Edit
          </Button>
          {row.isActive ? (
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                setDeactivateError('');
                setDeactivateTarget(row);
              }}
            >
              Deactivate
            </Button>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              loading={
                toggleActiveMutation.isPending && toggleActiveMutation.variables?.id === row.id
              }
              onClick={() => toggleActiveMutation.mutate({ id: row.id, isActive: true })}
            >
              Reactivate
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">Subjects</h1>
          <p className="text-sm text-ink-muted">
            Organize the subject taxonomy and codes used across courses and assessments.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/admin/courses"
            className="inline-flex h-10 items-center rounded-control border border-surface-border bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-subtle"
          >
            Manage courses
          </Link>
          <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openCreateModal}>
            New subject
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Input
          label="Search"
          placeholder="Search name or code..."
          leftAddon={<Search className="h-4 w-4" />}
          value={search}
          onChange={e => {
            setSearch(e.target.value);
            setPage(1);
          }}
          containerClassName="sm:col-span-2"
        />
        <Select
          label="Status"
          placeholder="All subjects"
          options={STATUS_FILTER_OPTIONS}
          value={statusFilter}
          onChange={e => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        />
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-control border border-danger-100 bg-danger-50 p-4 text-sm text-danger-700"
        >
          Failed to load subjects.{' '}
          <button type="button" onClick={() => refetch()} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      <Table
        columns={columns}
        data={subjects}
        loading={isLoading}
        emptyTitle="No matching subjects"
        emptyDescription="Create a new subject or clear your search filter."
        emptyAction={
          <Button size="sm" onClick={openCreateModal}>
            Create first subject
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
        isOpen={Boolean(modalMode)}
        onClose={() => setModalMode(null)}
        title={modalMode === 'edit' ? `Edit ${editingSubject?.name}` : 'Create subject'}
        description="Codes are automatically formatted in uppercase."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalMode(null)}>
              Cancel
            </Button>
            <Button type="submit" form="subject-form" loading={saveMutation.isPending}>
              {modalMode === 'edit' ? 'Save changes' : 'Create subject'}
            </Button>
          </div>
        }
      >
        <form id="subject-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {formError && (
            <div
              role="alert"
              className="rounded-control border border-danger-100 bg-danger-50 px-3 py-2 text-sm text-danger-700"
            >
              {formError}
            </div>
          )}

          <Input
            label="Subject name"
            required
            placeholder="e.g. Data Analytics"
            error={errors.name?.message}
            {...register('name')}
          />

          <Input
            label="Subject code"
            required
            placeholder="e.g. DATA101"
            helperText="Alphanumeric code used across courses and reports."
            error={errors.code?.message}
            {...register('code')}
          />

          <Select
            label="Parent subject"
            placeholder="None (top-level subject)"
            options={parentOptions}
            error={errors.parent?.message}
            {...register('parent')}
          />

          <div>
            <label
              htmlFor="subject-description"
              className="mb-1.5 block text-sm font-medium text-ink"
            >
              Description
            </label>
            <textarea
              id="subject-description"
              rows={3}
              placeholder="Brief overview of what this subject covers..."
              className="block w-full rounded-control border border-surface-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
              {...register('description')}
            />
            {errors.description?.message && (
              <p role="alert" className="mt-1 text-xs font-medium text-danger-700">
                {errors.description.message}
              </p>
            )}
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        title={`Deactivate ${deactivateTarget?.name || 'subject'}?`}
        description="Inactive subjects cannot be assigned to new courses."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeactivateTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={toggleActiveMutation.isPending}
              onClick={() =>
                toggleActiveMutation.mutate({ id: deactivateTarget.id, isActive: false })
              }
            >
              Confirm deactivate
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          {deactivateError && (
            <div
              role="alert"
              className="rounded-control border border-danger-100 bg-danger-50 px-3 py-2 text-sm text-danger-700"
            >
              {deactivateError}
            </div>
          )}
          <p className="text-sm text-ink-muted">
            Deactivating <strong>{deactivateTarget?.name}</strong> preserves existing historical
            records. Subjects linked to active courses, competencies, or library items cannot be
            deactivated.
          </p>
        </div>
      </Modal>
    </div>
  );
}

export default SubjectsManagerPage;
