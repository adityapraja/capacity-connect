import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Sparkles, Star } from 'lucide-react';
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
import { adminUsersApi } from '../admin-users/api.js';
import { competencyApi } from '../competency/index.js';
import { subjectsApi } from '../subjects/api.js';
import { coursesApi } from './api.js';
import { courseSchema } from './schemas.js';

const LEVEL_OPTIONS = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
];

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
  { value: 'archived', label: 'Archived' },
];

const STATUS_VARIANT = {
  published: 'success',
  draft: 'warning',
  archived: 'neutral',
};

function toDateInputValue(iso) {
  if (!iso) return '';
  return String(iso).slice(0, 10);
}

export function CoursesManagerPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalMode, setModalMode] = useState(null); // null | 'create' | 'edit'
  const [editingCourse, setEditingCourse] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [formError, setFormError] = useState('');

  const queryParams = {
    page,
    limit: 20,
    ...(search.trim() ? { q: search.trim() } : {}),
    ...(subjectFilter ? { subject: subjectFilter } : {}),
    ...(levelFilter ? { level: levelFilter } : {}),
    ...(statusFilter ? { status: statusFilter } : {}),
  };

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['courses', 'admin', queryParams],
    queryFn: () => coursesApi.list(queryParams),
  });

  const { data: subjectsData } = useQuery({
    queryKey: ['subjects', 'active-options'],
    queryFn: () => subjectsApi.list({ isActive: 'true', limit: 100 }),
  });

  const { data: trainersData } = useQuery({
    queryKey: ['admin', 'users', 'approved-trainers'],
    queryFn: () => adminUsersApi.list({ role: 'trainer', status: 'approved', limit: 100 }),
  });

  const courses = data?.data || [];
  const meta = data?.meta;
  const subjectOptions = (subjectsData?.data || []).map(s => ({
    value: s.id,
    label: `${s.name} (${s.code})`,
  }));
  const trainerList = trainersData?.data || [];

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    formState: { errors },
  } = useZodForm(courseSchema, {
    defaultValues: {
      title: '',
      description: '',
      subject: '',
      level: 'beginner',
      durationHours: '',
      startDate: '',
      endDate: '',
      capacity: '',
      passPercentage: 60,
      tagsText: '',
      status: 'draft',
      isFeatured: false,
      trainers: [],
    },
  });

  const selectedTrainers = watch('trainers') || [];
  const selectedSubject = watch('subject');

  const { data: suggestedData, isLoading: suggestionsLoading } = useQuery({
    queryKey: ['competency', 'match', selectedSubject],
    queryFn: () => competencyApi.match({ subject: selectedSubject, limit: 5 }),
    enabled: Boolean(modalMode && selectedSubject),
  });
  const suggestedTrainers = suggestedData?.data || [];

  const invalidateCourses = () => {
    queryClient.invalidateQueries({ queryKey: ['courses'] });
    queryClient.invalidateQueries({ queryKey: ['home'] });
  };

  const saveMutation = useMutation({
    mutationFn: ({ id, payload }) =>
      id ? coursesApi.update(id, payload) : coursesApi.create(payload),
    onSuccess: (_res, vars) => {
      toast.success(vars.id ? 'Course updated' : 'Course created');
      setModalMode(null);
      setEditingCourse(null);
      setFormError('');
      invalidateCourses();
    },
    onError: err => {
      setFormError(applyServerValidationErrors(err, setError));
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }) => coursesApi.changeStatus(id, status),
    onSuccess: (_res, vars) => {
      toast.success(`Course marked ${vars.status}`);
      invalidateCourses();
    },
    onError: err => {
      toast.error('Status update failed', err?.response?.data?.error?.message || 'Try again.');
    },
  });

  const featureMutation = useMutation({
    mutationFn: ({ id, isFeatured }) => coursesApi.update(id, { isFeatured }),
    onSuccess: (_res, vars) => {
      toast.success(vars.isFeatured ? 'Course featured on homepage' : 'Removed from featured');
      invalidateCourses();
    },
    onError: err => {
      toast.error('Update failed', err?.response?.data?.error?.message || 'Try again.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: id => coursesApi.remove(id),
    onSuccess: () => {
      toast.info('Course removed');
      setDeleteTarget(null);
      invalidateCourses();
    },
    onError: err => {
      toast.error('Delete failed', err?.response?.data?.error?.message || 'Try again.');
    },
  });

  const openCreateModal = () => {
    setEditingCourse(null);
    setFormError('');
    reset({
      title: '',
      description: '',
      subject: subjectOptions[0]?.value || '',
      level: 'beginner',
      durationHours: '',
      startDate: '',
      endDate: '',
      capacity: '',
      passPercentage: 60,
      tagsText: '',
      status: 'draft',
      isFeatured: false,
      trainers: [],
    });
    setModalMode('create');
  };

  const openEditModal = course => {
    setEditingCourse(course);
    setFormError('');
    reset({
      title: course.title || '',
      description: course.description || '',
      subject: course.subject?.id || course.subject || '',
      level: course.level || 'beginner',
      durationHours: course.durationHours ?? '',
      startDate: toDateInputValue(course.startDate),
      endDate: toDateInputValue(course.endDate),
      capacity: course.capacity ?? '',
      passPercentage: course.passPercentage ?? 60,
      tagsText: Array.isArray(course.tags) ? course.tags.join(', ') : '',
      status: course.status || 'draft',
      isFeatured: Boolean(course.isFeatured),
      trainers: (course.trainers || []).map(t => t.id || t),
    });
    setModalMode('edit');
  };

  const toggleTrainer = trainerId => {
    const next = selectedTrainers.includes(trainerId)
      ? selectedTrainers.filter(id => id !== trainerId)
      : [...selectedTrainers, trainerId];
    setValue('trainers', next, { shouldValidate: true });
  };

  const onSubmit = values => {
    setFormError('');
    const tags = String(values.tagsText || '')
      .split(',')
      .map(t => t.trim())
      .filter(Boolean);

    const payload = {
      title: values.title,
      description: values.description,
      subject: values.subject,
      level: values.level,
      passPercentage: values.passPercentage,
      trainers: values.trainers,
      capacity: values.capacity,
      ...(values.durationHours !== undefined ? { durationHours: values.durationHours } : {}),
      startDate: values.startDate
        ? new Date(`${values.startDate}T00:00:00.000Z`).toISOString()
        : null,
      endDate: values.endDate ? new Date(`${values.endDate}T00:00:00.000Z`).toISOString() : null,
      tags,
      isFeatured: Boolean(values.isFeatured),
      ...(modalMode === 'create' ? { status: values.status } : {}),
    };

    saveMutation.mutate({ id: editingCourse?.id, payload });
  };

  const hasFilters = Boolean(search.trim() || subjectFilter || levelFilter || statusFilter);

  const columns = [
    {
      key: 'title',
      header: 'Course',
      render: row => (
        <div className="max-w-[160px]">
          <div className="flex items-center gap-1.5">
            <p className="truncate font-medium text-ink">{row.title}</p>
            {row.isFeatured && (
              <Star
                className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-500"
                aria-label="Featured course"
              />
            )}
          </div>
          <p className="truncate font-mono text-xs text-ink-subtle">{row.slug}</p>
        </div>
      ),
    },
    {
      key: 'subject',
      header: 'Subject',
      render: row => (
        <div>
          <p className="text-ink">{row.subject?.name || '—'}</p>
          {row.subject?.code && (
            <span className="font-mono text-xs text-ink-subtle">{row.subject.code}</span>
          )}
        </div>
      ),
    },
    {
      key: 'level',
      header: 'Level & Seats',
      render: row => (
        <div className="tabular-nums">
          <p className="capitalize text-ink">{row.level || 'beginner'}</p>
          <p className="text-xs text-ink-muted">
            {row.enrolledCount ?? 0} / {row.capacity ?? '∞'} seats
          </p>
        </div>
      ),
    },
    {
      key: 'trainers',
      header: 'Trainers',
      render: row => {
        const list = row.trainers || [];
        if (!list.length) return <span className="text-xs text-ink-subtle">Unassigned</span>;
        return (
          <span className="block max-w-[130px] truncate text-sm text-ink">
            {list.map(t => t.name || t).join(', ')}
          </span>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: row => (
        <Badge variant={STATUS_VARIANT[row.status] || 'neutral'} dot className="capitalize">
          {row.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: row => (
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            className="px-2"
            aria-label={row.isFeatured ? `Unfeature ${row.title}` : `Feature ${row.title}`}
            title={row.isFeatured ? 'Remove from featured' : 'Feature on homepage'}
            onClick={() => featureMutation.mutate({ id: row.id, isFeatured: !row.isFeatured })}
          >
            <Star
              className={`h-4 w-4 ${row.isFeatured ? 'fill-amber-400 text-amber-500' : 'text-ink-subtle'}`}
            />
          </Button>
          <Button size="sm" variant="outline" onClick={() => openEditModal(row)}>
            Edit
          </Button>
          {row.status !== 'published' && (
            <Button
              size="sm"
              loading={
                statusMutation.isPending &&
                statusMutation.variables?.id === row.id &&
                statusMutation.variables?.status === 'published'
              }
              onClick={() => statusMutation.mutate({ id: row.id, status: 'published' })}
            >
              Publish
            </Button>
          )}
          {row.status === 'published' && (
            <Button
              size="sm"
              variant="secondary"
              loading={
                statusMutation.isPending &&
                statusMutation.variables?.id === row.id &&
                statusMutation.variables?.status === 'archived'
              }
              onClick={() => statusMutation.mutate({ id: row.id, status: 'archived' })}
            >
              Archive
            </Button>
          )}
          <Button size="sm" variant="danger" onClick={() => setDeleteTarget(row)}>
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
          <h1 className="text-2xl font-bold text-ink">Courses</h1>
          <p className="text-sm text-ink-muted">
            Create courses, assign approved trainers, and manage publish lifecycle.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/admin/subjects"
            className="inline-flex h-10 items-center rounded-control border border-surface-border bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-subtle"
          >
            Manage subjects
          </Link>
          <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openCreateModal}>
            Create course
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Input
          label="Search"
          placeholder="Search title or tags..."
          leftAddon={<Search className="h-4 w-4" />}
          value={search}
          onChange={e => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <Select
          label="Subject"
          placeholder="All subjects"
          options={subjectOptions}
          value={subjectFilter}
          onChange={e => {
            setSubjectFilter(e.target.value);
            setPage(1);
          }}
        />
        <Select
          label="Level"
          placeholder="All levels"
          options={LEVEL_OPTIONS}
          value={levelFilter}
          onChange={e => {
            setLevelFilter(e.target.value);
            setPage(1);
          }}
        />
        <Select
          label="Status"
          placeholder="All statuses"
          options={STATUS_OPTIONS}
          value={statusFilter}
          onChange={e => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        />
      </div>

      {hasFilters && (
        <div className="flex justify-end">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setSearch('');
              setSubjectFilter('');
              setLevelFilter('');
              setStatusFilter('');
              setPage(1);
            }}
          >
            Clear filters
          </Button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-control border border-danger-100 bg-danger-50 p-4 text-sm text-danger-700"
        >
          Failed to load courses.{' '}
          <button type="button" onClick={() => refetch()} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      <Table
        columns={columns}
        data={courses}
        loading={isLoading}
        emptyTitle="No courses found"
        emptyDescription="Create a course or adjust your filters to see matching courses."
        emptyAction={
          <Button size="sm" onClick={openCreateModal}>
            Create course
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
        size="lg"
        title={modalMode === 'edit' ? `Edit ${editingCourse?.title}` : 'Create course'}
        description="Assign an active subject, schedule window, and approved trainers."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalMode(null)}>
              Cancel
            </Button>
            <Button type="submit" form="course-form" loading={saveMutation.isPending}>
              {modalMode === 'edit' ? 'Save changes' : 'Create course'}
            </Button>
          </div>
        }
      >
        <form id="course-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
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
              label="Course title"
              required
              placeholder="e.g. Data Analytics 101"
              error={errors.title?.message}
              containerClassName="sm:col-span-2"
              {...register('title')}
            />

            <Select
              label="Subject"
              required
              placeholder="Choose a subject"
              options={subjectOptions}
              error={errors.subject?.message}
              {...register('subject')}
            />

            <Select
              label="Level"
              options={LEVEL_OPTIONS}
              error={errors.level?.message}
              {...register('level')}
            />

            <Input
              label="Duration (hours)"
              type="number"
              min="0"
              placeholder="e.g. 20"
              error={errors.durationHours?.message}
              {...register('durationHours')}
            />

            <Input
              label="Capacity"
              type="number"
              min="1"
              placeholder="Leave blank for unlimited"
              error={errors.capacity?.message}
              {...register('capacity')}
            />

            <Input
              label="Start date"
              type="date"
              error={errors.startDate?.message}
              {...register('startDate')}
            />

            <Input
              label="End date"
              type="date"
              error={errors.endDate?.message}
              {...register('endDate')}
            />

            <Input
              label="Pass percentage"
              type="number"
              min="0"
              max="100"
              error={errors.passPercentage?.message}
              {...register('passPercentage')}
            />

            {modalMode === 'create' && (
              <Select
                label="Initial status"
                options={STATUS_OPTIONS}
                error={errors.status?.message}
                {...register('status')}
              />
            )}

            <Input
              label="Tags"
              placeholder="analytics, sql, visualization"
              helperText="Comma-separated keywords for catalog search."
              error={errors.tagsText?.message}
              containerClassName={modalMode === 'create' ? 'sm:col-span-2' : ''}
              {...register('tagsText')}
            />
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-surface-border text-primary-600 focus:ring-primary-600"
              {...register('isFeatured')}
            />
            Feature on public homepage
          </label>

          <div>
            <label
              htmlFor="course-description"
              className="mb-1.5 block text-sm font-medium text-ink"
            >
              Description <span className="text-danger-600">*</span>
            </label>
            <textarea
              id="course-description"
              rows={3}
              aria-invalid={Boolean(errors.description)}
              placeholder="Summarize learning outcomes, prerequisites, and target audience..."
              className={`block w-full rounded-control border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 ${
                errors.description
                  ? 'border-danger-600 focus:border-danger-600 focus:ring-danger-100'
                  : 'border-surface-border focus:border-primary-600 focus:ring-primary-100'
              }`}
              {...register('description')}
            />
            {errors.description?.message && (
              <p role="alert" className="mt-1 text-xs font-medium text-danger-700">
                {errors.description.message}
              </p>
            )}
          </div>

          {selectedSubject && (
            <div className="rounded-control border border-primary-200 bg-primary-50/40 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary-800">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Suggested Trainers for Subject</span>
                </div>
                <Link
                  to="/admin/competency"
                  className="text-xs font-medium text-primary-700 hover:underline"
                >
                  Full matrix
                </Link>
              </div>
              {suggestionsLoading ? (
                <p className="mt-2 text-xs text-ink-muted">Matching competent trainers…</p>
              ) : suggestedTrainers.length === 0 ? (
                <p className="mt-2 text-xs text-ink-muted">
                  No competency declarations found for this subject yet.
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {suggestedTrainers.map(item => {
                    const isAssigned = selectedTrainers.includes(item.trainer.id);
                    return (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-control border border-surface-border bg-surface px-2.5 py-1.5 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-ink">{item.trainer.name}</span>
                          <span className="ml-2 tabular-nums text-ink-muted">
                            Score {Number(item.score).toFixed(2)} · Lv {item.proficiency}/5 ·{' '}
                            {item.yearsOfExperience}y ·{' '}
                            {item.ratingCount
                              ? `★ ${Number(item.avgRating || 0).toFixed(1)} (${item.ratingCount})`
                              : 'No ratings'}
                          </span>
                          {item.verified && (
                            <span className="ml-2 font-medium text-success-700">Verified</span>
                          )}
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant={isAssigned ? 'secondary' : 'outline'}
                          onClick={() => toggleTrainer(item.trainer.id)}
                          aria-label={
                            isAssigned
                              ? `Unassign ${item.trainer.name}`
                              : `Assign ${item.trainer.name}`
                          }
                        >
                          {isAssigned ? 'Assigned' : 'Assign'}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          <fieldset className="rounded-control border border-surface-border p-3">
            <legend className="px-1 text-sm font-medium text-ink">
              Assigned trainers ({selectedTrainers.length} selected)
            </legend>
            {trainerList.length === 0 ? (
              <p className="text-xs text-ink-muted">No approved trainers available yet.</p>
            ) : (
              <div className="mt-2 grid max-h-40 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
                {trainerList.map(trainer => {
                  const checked = selectedTrainers.includes(trainer.id);
                  return (
                    <label
                      key={trainer.id}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-control border px-3 py-2 text-sm transition-colors ${
                        checked
                          ? 'border-primary-600 bg-primary-50/70'
                          : 'border-surface-border hover:bg-surface-subtle'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleTrainer(trainer.id)}
                        className="mt-0.5 h-4 w-4 rounded border-surface-border text-primary-700 focus:ring-primary-600"
                      />
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-ink">{trainer.name}</span>
                        <span className="block truncate text-xs text-ink-muted">
                          {trainer.organization || trainer.email}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </fieldset>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Remove ${deleteTarget?.title || 'course'}?`}
        description="This soft-deletes the course and hides it from the training catalog."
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
              Delete course
            </Button>
          </div>
        }
      >
        <p className="text-sm text-ink-muted">
          Existing enrollments and historical audit records for{' '}
          <strong>{deleteTarget?.title}</strong> remain preserved.
        </p>
      </Modal>
    </div>
  );
}

export default CoursesManagerPage;
