import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, FolderOpen, MessageSquare, Search, Star, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  Modal,
  Pagination,
  Select,
  SkeletonCard,
  useToast,
} from '../../components/index.js';
import { libraryApi } from '../library/api.js';
import { RatingDistributionBars, StarDisplay } from './StarRating.jsx';
import { feedbackApi } from './api.js';
import { FEEDBACK_TARGET_OPTIONS, RATING_FILTER_OPTIONS } from './schemas.js';

const VISIBILITY_FILTER_OPTIONS = [
  { value: 'visible', label: 'Visible only' },
  { value: 'hidden', label: 'Hidden only' },
];

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function targetLabel(item) {
  if (item.targetType === 'course') return item.target?.title || item.course?.title || 'Course';
  if (item.targetType === 'trainer') return item.target?.name || 'Trainer';
  return item.target?.title || 'Library resource';
}

export function ModerationPage() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState('feedback'); // 'feedback' | 'library'
  const [fbPage, setFbPage] = useState(1);
  const [fbTargetType, setFbTargetType] = useState('');
  const [fbVisibility, setFbVisibility] = useState('');
  const [fbRating, setFbRating] = useState('');

  const [libPage, setLibPage] = useState(1);
  const [libSearch, setLibSearch] = useState('');
  const [libVisibility, setLibVisibility] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null); // { kind: 'feedback' | 'library', item }

  const fbParams = {
    page: fbPage,
    limit: 15,
    includeHidden: 'true',
    ...(fbTargetType ? { targetType: fbTargetType } : {}),
    ...(fbRating ? { rating: Number(fbRating) } : {}),
    ...(fbVisibility === 'hidden'
      ? { isHidden: 'true' }
      : fbVisibility === 'visible'
        ? { isHidden: 'false' }
        : {}),
  };

  const libParams = {
    page: libPage,
    limit: 15,
    includeHidden: 'true',
    ...(libSearch.trim() ? { q: libSearch.trim() } : {}),
    ...(libVisibility === 'hidden'
      ? { isHidden: 'true' }
      : libVisibility === 'visible'
        ? { isHidden: 'false' }
        : {}),
  };

  const { data: summaryRes } = useQuery({
    queryKey: ['feedback', 'summary', 'admin'],
    queryFn: () => feedbackApi.summary({}),
  });

  const {
    data: fbRes,
    isLoading: fbLoading,
    error: fbError,
    refetch: refetchFb,
  } = useQuery({
    queryKey: ['feedback', 'admin-moderation', fbParams],
    queryFn: () => feedbackApi.list(fbParams),
    enabled: activeTab === 'feedback',
  });

  const {
    data: libRes,
    isLoading: libLoading,
    error: libError,
    refetch: refetchLib,
  } = useQuery({
    queryKey: ['library', 'admin-moderation', libParams],
    queryFn: () => libraryApi.list(libParams),
    enabled: activeTab === 'library',
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['feedback'] });
    queryClient.invalidateQueries({ queryKey: ['library'] });
    queryClient.invalidateQueries({ queryKey: ['courses'] });
    queryClient.invalidateQueries({ queryKey: ['home'] });
  };

  const toggleFeedbackHidden = useMutation({
    mutationFn: ({ id, isHidden }) => feedbackApi.update(id, { isHidden }),
    onSuccess: (_res, vars) => {
      toast.success(vars.isHidden ? 'Feedback hidden from public views' : 'Feedback restored');
      invalidateAll();
    },
    onError: err => {
      toast.error('Moderation failed', err?.response?.data?.error?.message || 'Try again.');
    },
  });

  const updateLibraryModeration = useMutation({
    mutationFn: ({ id, payload }) => libraryApi.update(id, payload),
    onSuccess: (_res, vars) => {
      if (vars.payload.isHidden !== undefined) {
        toast.success(vars.payload.isHidden ? 'Resource hidden' : 'Resource restored');
      } else if (vars.payload.isFeatured !== undefined) {
        toast.success(vars.payload.isFeatured ? 'Resource featured' : 'Removed from featured');
      }
      invalidateAll();
    },
    onError: err => {
      toast.error('Moderation failed', err?.response?.data?.error?.message || 'Try again.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: ({ kind, id }) =>
      kind === 'feedback' ? feedbackApi.remove(id) : libraryApi.remove(id),
    onSuccess: (_res, vars) => {
      toast.success(vars.kind === 'feedback' ? 'Feedback deleted' : 'Library item removed');
      setDeleteTarget(null);
      invalidateAll();
    },
    onError: err => {
      toast.error('Delete failed', err?.response?.data?.error?.message || 'Try again.');
    },
  });

  const summary = summaryRes?.data || {
    avgRating: 0,
    total: 0,
    distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  };
  const fbItems = fbRes?.data || [];
  const fbMeta = fbRes?.meta;
  const libItems = libRes?.data || [];
  const libMeta = libRes?.meta;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Feedback &amp; Content Moderation</h1>
        <p className="text-sm text-ink-muted">
          Review trainee feedback, moderate inappropriate reviews, and feature or hide library
          content.
        </p>
      </div>

      <Card>
        <CardContent className="grid grid-cols-1 gap-6 p-6 md:grid-cols-3 md:items-center">
          <div className="space-y-1 border-surface-border md:border-r md:pr-6">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink-subtle">
              Platform Average Rating
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-3xl font-bold tabular-nums text-ink">
                {Number(summary.avgRating || 0).toFixed(1)}
                <span className="text-lg font-medium text-ink-subtle">/5</span>
              </span>
              <StarDisplay rating={summary.avgRating} size="lg" />
            </div>
            <p className="text-xs text-ink-muted">
              Across all visible course &amp; trainer reviews
            </p>
          </div>

          <div className="space-y-1 border-surface-border md:border-r md:pr-6">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink-subtle">
              Visible Reviews
            </span>
            <p className="text-3xl font-bold tabular-nums text-ink">{summary.total ?? 0}</p>
            <p className="text-xs text-ink-muted">
              Every moderation action is recorded in Audit Logs
            </p>
          </div>

          <div>
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-ink-subtle">
              Rating Distribution
            </span>
            <RatingDistributionBars distribution={summary.distribution} total={summary.total} />
          </div>
        </CardContent>
      </Card>

      <div
        className="flex border-b border-surface-border"
        role="tablist"
        aria-label="Moderation sections"
        onKeyDown={e => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault();
            setActiveTab(prev => (prev === 'feedback' ? 'library' : 'feedback'));
          }
        }}
      >
        <button
          id="tab-feedback-moderation"
          type="button"
          role="tab"
          aria-selected={activeTab === 'feedback'}
          aria-controls="panel-feedback-moderation"
          tabIndex={activeTab === 'feedback' ? 0 : -1}
          onClick={() => setActiveTab('feedback')}
          className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-primary-600 ${
            activeTab === 'feedback'
              ? 'border-primary-700 text-primary-800'
              : 'border-transparent text-ink-muted hover:text-ink'
          }`}
        >
          Feedback Moderation
        </button>
        <button
          id="tab-library-moderation"
          type="button"
          role="tab"
          aria-selected={activeTab === 'library'}
          aria-controls="panel-library-moderation"
          tabIndex={activeTab === 'library' ? 0 : -1}
          onClick={() => setActiveTab('library')}
          className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-primary-600 ${
            activeTab === 'library'
              ? 'border-primary-700 text-primary-800'
              : 'border-transparent text-ink-muted hover:text-ink'
          }`}
        >
          Library Content
        </button>
      </div>

      {activeTab === 'feedback' ? (
        <div
          id="panel-feedback-moderation"
          role="tabpanel"
          aria-labelledby="tab-feedback-moderation"
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select
              label="Target type"
              placeholder="All targets"
              options={FEEDBACK_TARGET_OPTIONS}
              value={fbTargetType}
              onChange={e => {
                setFbTargetType(e.target.value);
                setFbPage(1);
              }}
            />
            <Select
              label="Visibility"
              placeholder="All reviews"
              options={VISIBILITY_FILTER_OPTIONS}
              value={fbVisibility}
              onChange={e => {
                setFbVisibility(e.target.value);
                setFbPage(1);
              }}
            />
            <Select
              label="Star rating"
              placeholder="All ratings"
              options={RATING_FILTER_OPTIONS}
              value={fbRating}
              onChange={e => {
                setFbRating(e.target.value);
                setFbPage(1);
              }}
            />
          </div>

          {fbError && (
            <div
              role="alert"
              className="rounded-control border border-danger-100 bg-danger-50 p-4 text-sm text-danger-700"
            >
              Failed to load feedback.{' '}
              <button type="button" onClick={() => refetchFb()} className="font-semibold underline">
                Retry
              </button>
            </div>
          )}

          {fbLoading ? (
            <div className="space-y-3">
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : fbItems.length === 0 ? (
            <EmptyState
              icon={<MessageSquare className="h-6 w-6 text-primary-700" aria-hidden="true" />}
              title="No feedback records match these filters"
              description="Submitted trainee feedback will appear here for moderation."
            />
          ) : (
            <div className="space-y-3">
              {fbItems.map(item => (
                <Card key={item.id} className={item.isHidden ? 'opacity-75' : ''}>
                  <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <StarDisplay rating={item.rating} showValue />
                        <Badge variant="primary" className="capitalize">
                          {item.targetType}
                        </Badge>
                        <span className="text-sm font-semibold text-ink">{targetLabel(item)}</span>
                        {item.isHidden && <Badge variant="warning">Hidden</Badge>}
                        {item.isAnonymous && <Badge variant="neutral">Anonymous</Badge>}
                      </div>

                      {item.comment ? (
                        <p className="text-sm text-ink">{item.comment}</p>
                      ) : (
                        <p className="text-xs italic text-ink-subtle">No written comment.</p>
                      )}

                      <p className="text-xs text-ink-muted">
                        By{' '}
                        {item.isAnonymous || !item.trainee
                          ? 'Anonymous trainee'
                          : item.trainee.name}{' '}
                        · {formatDate(item.createdAt)}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        leftIcon={
                          item.isHidden ? (
                            <Eye className="h-3.5 w-3.5" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5" />
                          )
                        }
                        onClick={() =>
                          toggleFeedbackHidden.mutate({ id: item.id, isHidden: !item.isHidden })
                        }
                      >
                        {item.isHidden ? 'Unhide' : 'Hide'}
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                        onClick={() => setDeleteTarget({ kind: 'feedback', item })}
                      >
                        Delete
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {fbMeta && (
            <Pagination
              page={fbMeta.page}
              totalPages={fbMeta.totalPages}
              total={fbMeta.total}
              limit={fbMeta.limit}
              onPageChange={setFbPage}
            />
          )}
        </div>
      ) : (
        <div
          id="panel-library-moderation"
          role="tabpanel"
          aria-labelledby="tab-library-moderation"
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Search library content"
              placeholder="Search title or tags..."
              leftAddon={<Search className="h-4 w-4" />}
              value={libSearch}
              onChange={e => {
                setLibSearch(e.target.value);
                setLibPage(1);
              }}
            />
            <Select
              label="Visibility"
              placeholder="All items"
              options={VISIBILITY_FILTER_OPTIONS}
              value={libVisibility}
              onChange={e => {
                setLibVisibility(e.target.value);
                setLibPage(1);
              }}
            />
          </div>

          {libError && (
            <div
              role="alert"
              className="rounded-control border border-danger-100 bg-danger-50 p-4 text-sm text-danger-700"
            >
              Failed to load library items.{' '}
              <button
                type="button"
                onClick={() => refetchLib()}
                className="font-semibold underline"
              >
                Retry
              </button>
            </div>
          )}

          {libLoading ? (
            <div className="space-y-3">
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : libItems.length === 0 ? (
            <EmptyState
              icon={<FolderOpen className="h-6 w-6 text-primary-700" aria-hidden="true" />}
              title="No library resources found"
              description="Uploaded trainer resources will appear here for moderation and featuring."
            />
          ) : (
            <div className="space-y-3">
              {libItems.map(item => (
                <Card key={item.id} className={item.isHidden ? 'opacity-75' : ''}>
                  <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-ink">{item.title}</span>
                        <Badge variant="primary" className="capitalize">
                          {item.type}
                        </Badge>
                        {item.isFeatured && <Badge variant="success">Featured</Badge>}
                        {item.isHidden && <Badge variant="warning">Hidden</Badge>}
                      </div>
                      {item.description && (
                        <p className="line-clamp-1 text-sm text-ink-muted">{item.description}</p>
                      )}
                      <p className="text-xs text-ink-subtle">
                        {item.subject?.name || 'Library'} · Uploaded by{' '}
                        {item.uploadedBy?.name || 'Trainer'}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant={item.isFeatured ? 'secondary' : 'outline'}
                        leftIcon={<Star className="h-3.5 w-3.5" />}
                        onClick={() =>
                          updateLibraryModeration.mutate({
                            id: item.id,
                            payload: { isFeatured: !item.isFeatured },
                          })
                        }
                      >
                        {item.isFeatured ? 'Unfeature' : 'Feature'}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        leftIcon={
                          item.isHidden ? (
                            <Eye className="h-3.5 w-3.5" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5" />
                          )
                        }
                        onClick={() =>
                          updateLibraryModeration.mutate({
                            id: item.id,
                            payload: { isHidden: !item.isHidden },
                          })
                        }
                      >
                        {item.isHidden ? 'Unhide' : 'Hide'}
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                        onClick={() => setDeleteTarget({ kind: 'library', item })}
                      >
                        Delete
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {libMeta && (
            <Pagination
              page={libMeta.page}
              totalPages={libMeta.totalPages}
              total={libMeta.total}
              limit={libMeta.limit}
              onPageChange={setLibPage}
            />
          )}
        </div>
      )}

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={
          deleteTarget?.kind === 'feedback'
            ? 'Delete trainee feedback?'
            : `Remove "${deleteTarget?.item?.title}"?`
        }
        description="This moderation action is permanent and recorded in the admin audit trail."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deleteMutation.isPending}
              onClick={() =>
                deleteMutation.mutate({
                  kind: deleteTarget.kind,
                  id: deleteTarget.item.id,
                })
              }
            >
              Confirm delete
            </Button>
          </div>
        }
      >
        <p className="text-sm text-ink-muted">
          {deleteTarget?.kind === 'feedback'
            ? 'Deleting this review recalculates course average ratings immediately.'
            : 'Soft-deleting this resource hides it from trainees and trainers.'}
        </p>
      </Modal>
    </div>
  );
}

export default ModerationPage;
