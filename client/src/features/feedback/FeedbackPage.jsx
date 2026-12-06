import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { EyeOff, MessageSquare, Pencil, Plus } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Modal,
  Pagination,
  Select,
  SkeletonCard,
  useToast,
} from '../../components/index.js';
import { applyServerValidationErrors, useZodForm } from '../../utils/form.js';
import { coursesApi } from '../courses/api.js';
import { enrollmentsApi } from '../courses/enrollments.api.js';
import { libraryApi } from '../library/api.js';
import { StarDisplay, StarPicker } from './StarRating.jsx';
import { feedbackApi } from './api.js';
import { FEEDBACK_TARGET_OPTIONS, feedbackSchema } from './schemas.js';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function canEditFeedback(item) {
  if (!item?.createdAt) return true;
  return Date.now() - new Date(item.createdAt).getTime() <= SEVEN_DAYS_MS;
}

function targetLabel(item) {
  if (item.targetType === 'course') {
    return item.target?.title || item.course?.title || 'Course';
  }
  if (item.targetType === 'trainer') {
    return item.target?.name || 'Assigned trainer';
  }
  return item.target?.title || 'Library resource';
}

export function FeedbackPage() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [page, setPage] = useState(1);
  const [targetTypeFilter, setTargetTypeFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [formError, setFormError] = useState('');

  const queryParams = {
    page,
    limit: 12,
    ...(targetTypeFilter ? { targetType: targetTypeFilter } : {}),
  };

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['feedback', 'mine', queryParams],
    queryFn: () => feedbackApi.list(queryParams),
  });

  const { data: enrollmentsRes } = useQuery({
    queryKey: ['enrollments', 'me', 'feedback-options'],
    queryFn: () => enrollmentsApi.getMyEnrollments({ limit: 100 }).then(r => r.data),
    enabled: modalOpen && !editingItem,
  });

  const { data: coursesRes } = useQuery({
    queryKey: ['courses', 'feedback-options'],
    queryFn: () => coursesApi.list({ limit: 100 }),
    enabled: modalOpen && !editingItem,
  });

  const { data: libraryRes } = useQuery({
    queryKey: ['library', 'feedback-options'],
    queryFn: () => libraryApi.list({ limit: 100 }),
    enabled: modalOpen && !editingItem,
  });

  const enrolledCourseIds = useMemo(() => {
    const list = enrollmentsRes?.data || [];
    return new Set(
      list
        .filter(e => ['enrolled', 'in_progress', 'completed'].includes(e.status))
        .map(e => String(e.course?.id || e.course?._id || e.course))
    );
  }, [enrollmentsRes]);

  const enrolledCourses = useMemo(
    () => (coursesRes?.data || []).filter(c => enrolledCourseIds.has(String(c.id))),
    [coursesRes, enrolledCourseIds]
  );

  const trainerOptions = useMemo(() => {
    const seen = new Map();
    for (const c of enrolledCourses) {
      for (const t of c.trainers || []) {
        const id = t.id || t._id || t;
        if (id && !seen.has(String(id))) {
          seen.set(String(id), {
            value: String(id),
            label: `${t.name || 'Trainer'} (${c.title})`,
          });
        }
      }
    }
    return [...seen.values()];
  }, [enrolledCourses]);

  const courseOptions = useMemo(
    () => enrolledCourses.map(c => ({ value: c.id, label: c.title })),
    [enrolledCourses]
  );

  const contentOptions = useMemo(
    () => (libraryRes?.data || []).map(item => ({ value: item.id, label: item.title })),
    [libraryRes]
  );

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    formState: { errors },
  } = useZodForm(feedbackSchema, {
    defaultValues: {
      targetType: 'course',
      targetId: '',
      rating: 5,
      comment: '',
      isAnonymous: false,
    },
  });

  const watchedTargetType = watch('targetType');
  const watchedRating = watch('rating');

  const currentTargetOptions =
    watchedTargetType === 'trainer'
      ? trainerOptions
      : watchedTargetType === 'content'
        ? contentOptions
        : courseOptions;

  const saveMutation = useMutation({
    mutationFn: ({ id, payload }) =>
      id ? feedbackApi.update(id, payload) : feedbackApi.create(payload),
    onSuccess: (_res, vars) => {
      toast.success(vars.id ? 'Feedback updated' : 'Thank you for your feedback');
      setModalOpen(false);
      setEditingItem(null);
      setFormError('');
      queryClient.invalidateQueries({ queryKey: ['feedback'] });
      queryClient.invalidateQueries({ queryKey: ['courses'] });
    },
    onError: err => {
      setFormError(applyServerValidationErrors(err, setError));
    },
  });

  const openCreateModal = () => {
    setEditingItem(null);
    setFormError('');
    reset({
      targetType: 'course',
      targetId: courseOptions[0]?.value || '',
      rating: 5,
      comment: '',
      isAnonymous: false,
    });
    setModalOpen(true);
  };

  const openEditModal = item => {
    setEditingItem(item);
    setFormError('');
    reset({
      targetType: item.targetType,
      targetId: String(item.targetId || item.target?.id || ''),
      rating: item.rating || 5,
      comment: item.comment || '',
      isAnonymous: Boolean(item.isAnonymous),
    });
    setModalOpen(true);
  };

  const onSubmit = values => {
    setFormError('');
    if (editingItem) {
      saveMutation.mutate({
        id: editingItem.id,
        payload: {
          rating: Number(values.rating),
          comment: values.comment?.trim() ? values.comment.trim() : null,
          isAnonymous: Boolean(values.isAnonymous),
        },
      });
      return;
    }

    saveMutation.mutate({
      payload: {
        targetType: values.targetType,
        targetId: values.targetId,
        rating: Number(values.rating),
        ...(values.comment?.trim() ? { comment: values.comment.trim() } : {}),
        isAnonymous: Boolean(values.isAnonymous),
      },
    });
  };

  const items = data?.data || [];
  const meta = data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">My Feedback</h1>
          <p className="text-sm text-ink-muted">
            Rate enrolled courses, trainers, and learning resources. Edits remain open for 7 days.
          </p>
        </div>
        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openCreateModal}>
          Submit feedback
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:max-w-xs">
        <Select
          label="Filter by category"
          placeholder="All categories"
          options={FEEDBACK_TARGET_OPTIONS}
          value={targetTypeFilter}
          onChange={e => {
            setTargetTypeFilter(e.target.value);
            setPage(1);
          }}
        />
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-control border border-danger-100 bg-danger-50 p-4 text-sm text-danger-700"
        >
          Failed to load your feedback.{' '}
          <button type="button" onClick={() => refetch()} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<MessageSquare className="h-6 w-6 text-primary-700" aria-hidden="true" />}
          title="No feedback submitted yet"
          description="Share ratings on courses you are enrolled in, trainers, or library materials."
          action={
            <Button size="sm" onClick={openCreateModal}>
              Submit feedback
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {items.map(item => {
            const editable = canEditFeedback(item);
            return (
              <Card key={item.id}>
                <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <StarDisplay rating={item.rating} showValue />
                      <Badge variant="primary" className="capitalize">
                        {item.targetType}
                      </Badge>
                      {item.isAnonymous && (
                        <Badge variant="neutral">
                          <EyeOff className="mr-1 inline h-3 w-3" aria-hidden="true" />
                          Anonymous
                        </Badge>
                      )}
                      <span className="text-xs text-ink-subtle">
                        Submitted {formatDate(item.createdAt)}
                      </span>
                    </div>

                    <p className="text-sm font-semibold text-ink">{targetLabel(item)}</p>
                    {item.comment ? (
                      <p className="text-sm leading-relaxed text-ink-muted">{item.comment}</p>
                    ) : (
                      <p className="text-xs italic text-ink-subtle">No written comment.</p>
                    )}
                  </div>

                  <div className="shrink-0">
                    {editable ? (
                      <Button
                        size="sm"
                        variant="outline"
                        leftIcon={<Pencil className="h-3.5 w-3.5" />}
                        onClick={() => openEditModal(item)}
                      >
                        Edit review
                      </Button>
                    ) : (
                      <Badge variant="neutral">Edit window closed</Badge>
                    )}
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

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingItem ? 'Edit feedback' : 'Submit feedback'}
        description="Ratings improve course delivery and trainer competency matching across the platform."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="trainee-feedback-form" loading={saveMutation.isPending}>
              {editingItem ? 'Save changes' : 'Submit review'}
            </Button>
          </div>
        }
      >
        <form
          id="trainee-feedback-form"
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

          {!editingItem ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                label="Feedback target"
                options={FEEDBACK_TARGET_OPTIONS}
                error={errors.targetType?.message}
                value={watchedTargetType}
                onChange={e => {
                  const nextType = e.target.value;
                  setValue('targetType', nextType, { shouldValidate: true });
                  setValue('targetId', '', { shouldValidate: false });
                }}
              />

              <Select
                label={
                  watchedTargetType === 'trainer'
                    ? 'Trainer'
                    : watchedTargetType === 'content'
                      ? 'Library resource'
                      : 'Course'
                }
                required
                placeholder={
                  currentTargetOptions.length ? 'Choose an item...' : 'No enrolled items available'
                }
                options={currentTargetOptions}
                error={errors.targetId?.message}
                {...register('targetId')}
              />
            </div>
          ) : (
            <div className="rounded-control border border-surface-border bg-surface-subtle px-3 py-2 text-sm">
              <span className="font-medium capitalize text-ink-muted">
                {editingItem.targetType}:{' '}
              </span>
              <span className="font-semibold text-ink">{targetLabel(editingItem)}</span>
            </div>
          )}

          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink">
              Rating <span className="text-danger-600">*</span>
            </span>
            <StarPicker
              value={watchedRating}
              onChange={val => setValue('rating', val, { shouldValidate: true })}
              error={errors.rating?.message}
            />
          </div>

          <div>
            <label
              htmlFor="trainee-feedback-comment"
              className="mb-1.5 block text-sm font-medium text-ink"
            >
              Comment
            </label>
            <textarea
              id="trainee-feedback-comment"
              rows={3}
              placeholder="Share what worked well or what could be improved..."
              className="block w-full rounded-control border border-surface-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
              {...register('comment')}
            />
            {errors.comment?.message && (
              <p role="alert" className="mt-1 text-xs font-medium text-danger-700">
                {errors.comment.message}
              </p>
            )}
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-control border border-surface-border px-3 py-2.5 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-surface-border text-primary-700 focus:ring-primary-600"
              {...register('isAnonymous')}
            />
            <div>
              <span className="block font-medium text-ink">Submit anonymously</span>
              <span className="block text-xs text-ink-muted">
                Hides your name and email from trainer review dashboards.
              </span>
            </div>
          </label>
        </form>
      </Modal>
    </div>
  );
}

export default FeedbackPage;
