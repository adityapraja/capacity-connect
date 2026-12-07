import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Film,
  FolderOpen,
  Link2,
  Pencil,
  Plus,
  Presentation,
  Search,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  FileUpload,
  Input,
  Modal,
  Pagination,
  Select,
  SkeletonCard,
  useToast,
} from '../../components/index.js';
import { applyServerValidationErrors, useZodForm } from '../../utils/form.js';
import { selectAuth } from '../auth/authSlice.js';
import { coursesApi } from '../courses/index.js';
import { enrollmentsApi } from '../courses/enrollments.api.js';
import { subjectsApi } from '../subjects/index.js';
import { uploadFileWithPresign } from '../uploads/index.js';
import { libraryApi } from './api.js';
import { LIBRARY_TYPE_OPTIONS, VISIBILITY_OPTIONS, libraryItemSchema } from './schemas.js';

const TYPE_META = {
  document: { label: 'Document', Icon: FileText },
  presentation: { label: 'Slides', Icon: Presentation },
  video: { label: 'Video', Icon: Film },
  link: { label: 'Link', Icon: Link2 },
};

function formatFileSize(bytes) {
  if (!bytes) return '';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

function getPreviewUrl(item, downloadUrl) {
  const url = downloadUrl || item?.file?.url || item?.externalUrl || '';
  if (!url || url.includes('storage.local.stub')) return '';
  return url;
}

export function LibraryPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { user } = useSelector(selectAuth);
  const canManage = user?.role === 'trainer' || user?.role === 'admin';
  const isTrainee = user?.role === 'trainee';

  const [scope, setScope] = useState('all'); // 'all' | 'mine'
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [viewerItem, setViewerItem] = useState(null);
  const [viewerDownloadUrl, setViewerDownloadUrl] = useState('');
  const [formError, setFormError] = useState('');
  const [uploadedFileMeta, setUploadedFileMeta] = useState(null);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [uploadError, setUploadError] = useState(null);

  const queryParams = {
    page,
    limit: 12,
    ...(search.trim() ? { q: search.trim() } : {}),
    ...(subjectFilter ? { subject: subjectFilter } : {}),
    ...(typeFilter ? { type: typeFilter } : {}),
  };

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['library', scope, queryParams],
    queryFn: () => (scope === 'mine' ? libraryApi.mine(queryParams) : libraryApi.list(queryParams)),
  });

  const { data: subjectsData } = useQuery({
    queryKey: ['subjects', 'active-options'],
    queryFn: () => subjectsApi.list({ isActive: 'true', limit: 100 }),
  });

  const { data: coursesData } = useQuery({
    queryKey: ['courses', 'library-options'],
    queryFn: () => coursesApi.list({ limit: 100 }),
    enabled: canManage && modalOpen,
  });

  const { data: enrollmentsData } = useQuery({
    queryKey: ['enrollments', 'me', 'library'],
    queryFn: () => enrollmentsApi.getMyEnrollments({ limit: 100 }).then(r => r.data),
    enabled: isTrainee,
  });

  const items = data?.data || [];
  const meta = data?.meta;
  const enrollments = enrollmentsData?.data || [];
  const subjectOptions = (subjectsData?.data || []).map(s => ({
    value: s.id,
    label: `${s.name} (${s.code})`,
  }));
  const courseOptions = (coursesData?.data || []).map(c => ({
    value: c.id,
    label: c.title,
  }));

  const completedResourceIds = new Set(
    enrollments.flatMap(e => (e.completedResources || []).map(String))
  );
  const enrolledCourseIds = new Set(
    enrollments
      .filter(e => ['enrolled', 'in_progress', 'completed'].includes(e.status))
      .map(e => String(e.course?.id || e.course?._id || e.course))
  );

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    formState: { errors },
  } = useZodForm(libraryItemSchema, {
    defaultValues: {
      title: '',
      description: '',
      type: 'document',
      subject: '',
      course: '',
      visibility: 'all_trainees',
      sourceMode: 'upload',
      externalUrl: '',
      tagsText: '',
      isFeatured: false,
    },
  });

  const watchedType = watch('type');
  const sourceMode = watchedType === 'link' ? 'external' : watch('sourceMode');

  const invalidateLibrary = () => {
    queryClient.invalidateQueries({ queryKey: ['library'] });
  };

  const saveMutation = useMutation({
    mutationFn: ({ id, payload }) =>
      id ? libraryApi.update(id, payload) : libraryApi.create(payload),
    onSuccess: (_res, vars) => {
      toast.success(vars.id ? 'Library item updated' : 'Library item published');
      setModalOpen(false);
      setEditingItem(null);
      setFormError('');
      setUploadedFileMeta(null);
      setSelectedFiles([]);
      setUploadProgress(null);
      invalidateLibrary();
    },
    onError: err => {
      setFormError(applyServerValidationErrors(err, setError));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: id => libraryApi.remove(id),
    onSuccess: () => {
      toast.success('Library item deleted');
      setDeleteTarget(null);
      if (viewerItem?.id === deleteTarget?.id) {
        setViewerItem(null);
      }
      invalidateLibrary();
    },
    onError: err => {
      toast.error(
        'Delete failed',
        err?.response?.data?.error?.message || 'Unable to delete library item.'
      );
    },
  });

  const downloadMutation = useMutation({
    mutationFn: id => libraryApi.download(id),
    onSuccess: res => {
      const payload = res?.data;
      if (payload?.url) {
        setViewerDownloadUrl(payload.url);
        if (viewerItem) {
          setViewerItem(prev =>
            prev ? { ...prev, downloads: payload.downloads ?? prev.downloads + 1 } : prev
          );
        }
        window.open(payload.url, '_blank', 'noopener,noreferrer');
      }
      invalidateLibrary();
    },
    onError: err => {
      toast.error(
        'Download failed',
        err?.response?.data?.error?.message || 'Unable to generate download link.'
      );
    },
  });

  const completeMutation = useMutation({
    mutationFn: id => libraryApi.complete(id),
    onSuccess: () => {
      toast.success('Resource marked as complete');
      queryClient.invalidateQueries({ queryKey: ['enrollments'] });
    },
    onError: err => {
      toast.error(
        'Could not update progress',
        err?.response?.data?.error?.message || 'Unable to mark resource complete.'
      );
    },
  });

  const openViewer = async item => {
    setViewerItem(item);
    setViewerDownloadUrl('');
    try {
      const res = await libraryApi.getById(item.id);
      if (res?.data) {
        setViewerItem(res.data);
      }
      invalidateLibrary();
    } catch {
      // Keep card snapshot open; user can still inspect or retry
    }
  };

  const openCreateModal = () => {
    setEditingItem(null);
    setFormError('');
    setUploadError(null);
    setUploadProgress(null);
    setUploadedFileMeta(null);
    setSelectedFiles([]);
    reset({
      title: '',
      description: '',
      type: 'document',
      subject: subjectOptions[0]?.value || '',
      course: '',
      visibility: 'all_trainees',
      sourceMode: 'upload',
      externalUrl: '',
      tagsText: '',
      isFeatured: false,
    });
    setModalOpen(true);
  };

  const openEditModal = item => {
    setEditingItem(item);
    setFormError('');
    setUploadError(null);
    setUploadProgress(null);
    setSelectedFiles([]);
    const hasFile = Boolean(item.file?.key || item.file?.url);
    setUploadedFileMeta(hasFile ? item.file : null);
    reset({
      title: item.title || '',
      description: item.description || '',
      type: item.type || 'document',
      subject: item.subject?.id || item.subject || '',
      course: item.course?.id || item.course || '',
      visibility: item.visibility || 'enrolled',
      sourceMode: item.type === 'link' || !hasFile ? 'external' : 'upload',
      externalUrl: item.externalUrl || '',
      tagsText: (item.tags || []).join(', '),
      isFeatured: Boolean(item.isFeatured),
    });
    setModalOpen(true);
  };

  const handleFileSelected = async incoming => {
    const file = incoming?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadProgress(10);
    try {
      const uploaded = await uploadFileWithPresign(file, 'library', setUploadProgress);
      setSelectedFiles([file]);
      setUploadedFileMeta({
        key: uploaded.key,
        url: uploaded.url,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        originalName: uploaded.originalName,
      });
    } catch (err) {
      setUploadProgress(null);
      setUploadedFileMeta(null);
      setUploadError(err?.response?.data?.error?.message || 'File upload failed.');
    }
  };

  const onSubmit = values => {
    setFormError('');
    const useExternal = values.type === 'link' || values.sourceMode === 'external';
    if (!useExternal && !uploadedFileMeta) {
      setUploadError('Please upload a file before saving this resource.');
      return;
    }

    const tags = String(values.tagsText || '')
      .split(',')
      .map(t => t.trim())
      .filter(Boolean);

    const payload = {
      title: values.title,
      ...(values.description?.trim()
        ? { description: values.description.trim() }
        : editingItem
          ? { description: null }
          : {}),
      type: values.type,
      subject: values.subject,
      ...(values.course ? { course: values.course } : editingItem ? { course: null } : {}),
      visibility: values.visibility,
      tags,
      ...(user?.role === 'admin' ? { isFeatured: Boolean(values.isFeatured) } : {}),
      ...(useExternal ? { externalUrl: values.externalUrl.trim() } : { file: uploadedFileMeta }),
    };

    saveMutation.mutate({ id: editingItem?.id, payload });
  };

  const canModifyItem = item =>
    user?.role === 'admin' ||
    (user?.role === 'trainer' &&
      String(item.uploadedBy?.id || item.uploadedBy?._id || item.uploadedBy) === String(user?.id));

  const hasFilters = Boolean(search.trim() || subjectFilter || typeFilter);
  const viewerCourseId = String(
    viewerItem?.course?.id || viewerItem?.course?._id || viewerItem?.course || ''
  );
  const canMarkViewerComplete =
    isTrainee && Boolean(viewerCourseId) && enrolledCourseIds.has(viewerCourseId);
  const isViewerCompleted = Boolean(viewerItem && completedResourceIds.has(String(viewerItem.id)));
  const viewerPreviewUrl = getPreviewUrl(viewerItem, viewerDownloadUrl);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">Trainer Library</h1>
          <p className="text-sm text-ink-muted">
            Shared reading guides, slide decks, reference videos, and curated course resources.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <div className="inline-flex rounded-control border border-surface-border bg-surface p-0.5">
              <button
                type="button"
                aria-pressed={scope === 'all'}
                onClick={() => {
                  setScope('all');
                  setPage(1);
                }}
                className={`rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-primary-600 ${
                  scope === 'all' ? 'bg-primary-600 text-white' : 'text-ink-muted hover:text-ink'
                }`}
              >
                All resources
              </button>
              <button
                type="button"
                aria-pressed={scope === 'mine'}
                onClick={() => {
                  setScope('mine');
                  setPage(1);
                }}
                className={`rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-primary-600 ${
                  scope === 'mine' ? 'bg-primary-600 text-white' : 'text-ink-muted hover:text-ink'
                }`}
              >
                My uploads
              </button>
            </div>
          )}
          {canManage && (
            <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openCreateModal}>
              Add resource
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Input
          label="Search resources"
          placeholder="Search title, topic, or tag..."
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
          label="Resource type"
          placeholder="All types"
          options={LIBRARY_TYPE_OPTIONS}
          value={typeFilter}
          onChange={e => {
            setTypeFilter(e.target.value);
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
              setTypeFilter('');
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
          Failed to load library resources.{' '}
          <button type="button" onClick={() => refetch()} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<FolderOpen className="h-6 w-6 text-primary-700" aria-hidden="true" />}
          title={
            scope === 'mine'
              ? 'You have not uploaded any resources yet'
              : 'No library resources found'
          }
          description={
            hasFilters
              ? 'Try clearing your search or changing the subject/type filter.'
              : 'Resources shared by trainers will appear here.'
          }
          action={
            canManage ? (
              <Button size="sm" onClick={openCreateModal}>
                Add resource
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map(item => {
            const typeMeta = TYPE_META[item.type] || TYPE_META.document;
            const TypeIcon = typeMeta.Icon;
            const ownerControls = canModifyItem(item);
            const itemDone = completedResourceIds.has(String(item.id));
            return (
              <Card key={item.id} className="flex flex-col justify-between">
                <CardContent className="space-y-3 pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-control bg-primary-50 px-2.5 py-1 text-xs font-medium text-primary-800">
                      <TypeIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      {typeMeta.label}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {item.isFeatured && <Badge variant="success">Featured</Badge>}
                      {itemDone && <Badge variant="success">Completed</Badge>}
                      <Badge variant={item.visibility === 'all_trainees' ? 'primary' : 'neutral'}>
                        {item.visibility === 'all_trainees' ? 'All trainees' : 'Enrolled only'}
                      </Badge>
                    </div>
                  </div>

                  <div>
                    <h2 className="line-clamp-2 text-base font-semibold text-ink">{item.title}</h2>
                    {item.description && (
                      <p className="mt-1 line-clamp-2 text-sm text-ink-muted">{item.description}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-ink-subtle">
                    {item.subject?.name && (
                      <span className="font-medium text-ink-muted">{item.subject.name}</span>
                    )}
                    {item.course?.title && <span>· {item.course.title}</span>}
                  </div>

                  <div className="flex items-center gap-4 text-xs text-ink-subtle">
                    <span className="inline-flex items-center gap-1">
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.views ?? 0} views
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.downloads ?? 0} downloads
                    </span>
                  </div>
                </CardContent>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-b-card border-t border-surface-border bg-surface-subtle px-5 py-3 text-xs text-ink-muted">
                  <span className="truncate">
                    {item.uploadedBy?.name || 'Trainer'}
                    {item.file?.sizeBytes ? ` · ${formatFileSize(item.file.sizeBytes)}` : ''}
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button size="sm" variant="ghost" onClick={() => openViewer(item)}>
                      View
                    </Button>
                    {ownerControls && (
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Edit ${item.title}`}
                          onClick={() => openEditModal(item)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Delete ${item.title}`}
                          onClick={() => setDeleteTarget(item)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-danger-600" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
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

      {/* Resource Viewer Modal */}
      <Modal
        isOpen={Boolean(viewerItem)}
        onClose={() => {
          setViewerItem(null);
          setViewerDownloadUrl('');
        }}
        size="lg"
        title={viewerItem?.title || 'Resource details'}
        description={
          viewerItem
            ? `${TYPE_META[viewerItem.type]?.label || viewerItem.type} · ${viewerItem.subject?.name || 'Library'}`
            : ''
        }
        footer={
          viewerItem && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                {canMarkViewerComplete && (
                  <Button
                    size="sm"
                    variant={isViewerCompleted ? 'secondary' : 'primary'}
                    leftIcon={<CheckCircle2 className="h-4 w-4" />}
                    disabled={isViewerCompleted}
                    loading={completeMutation.isPending}
                    onClick={() => completeMutation.mutate(viewerItem.id)}
                  >
                    {isViewerCompleted ? 'Completed' : 'Mark complete'}
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-2">
                {viewerItem.externalUrl ? (
                  <a
                    href={viewerItem.externalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-control bg-primary-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-primary-700"
                  >
                    Open resource
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                ) : (
                  <Button
                    leftIcon={<Download className="h-4 w-4" />}
                    loading={downloadMutation.isPending}
                    onClick={() => downloadMutation.mutate(viewerItem.id)}
                  >
                    Download file
                  </Button>
                )}
                <Button
                  variant="secondary"
                  onClick={() => {
                    setViewerItem(null);
                    setViewerDownloadUrl('');
                  }}
                >
                  Close
                </Button>
              </div>
            </div>
          )
        }
      >
        {viewerItem && (
          <div className="space-y-4">
            {viewerItem.description && (
              <p className="text-sm leading-6 text-ink-muted">{viewerItem.description}</p>
            )}

            {viewerItem.type === 'video' && viewerPreviewUrl ? (
              <video
                controls
                className="aspect-video w-full rounded-control border border-surface-border bg-black"
                src={viewerPreviewUrl}
              >
                Your browser does not support embedded video playback.
              </video>
            ) : viewerItem.file?.mimeType === 'application/pdf' && viewerPreviewUrl ? (
              <iframe
                title={viewerItem.title}
                src={viewerPreviewUrl}
                className="h-80 w-full rounded-control border border-surface-border"
              />
            ) : (
              <div className="rounded-control border border-surface-border bg-surface-subtle p-4 text-sm">
                {viewerItem.externalUrl ? (
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate font-mono text-xs text-ink-muted">
                      {viewerItem.externalUrl}
                    </span>
                    <ExternalLink className="h-4 w-4 shrink-0 text-primary-700" />
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-ink">
                        {viewerItem.file?.originalName || 'Uploaded resource'}
                      </p>
                      <p className="text-xs text-ink-subtle">
                        {viewerItem.file?.mimeType || 'Document'}
                        {viewerItem.file?.sizeBytes
                          ? ` · ${formatFileSize(viewerItem.file.sizeBytes)}`
                          : ''}
                      </p>
                    </div>
                    <Badge variant="neutral">Ready to download</Badge>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-subtle">
              <span>
                Uploaded by {viewerItem.uploadedBy?.name || 'Trainer'}
                {viewerItem.course?.title ? ` · Linked to ${viewerItem.course.title}` : ''}
              </span>
              <span>
                {viewerItem.views ?? 0} views · {viewerItem.downloads ?? 0} downloads
              </span>
            </div>

            {(viewerItem.tags || []).length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {viewerItem.tags.map(tag => (
                  <Badge key={tag} variant="neutral">
                    #{tag}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Add / Edit Resource Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingItem(null);
        }}
        size="lg"
        title={editingItem ? 'Edit library resource' : 'Add library resource'}
        description="Upload study material via presigned storage or link an approved external reference."
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setModalOpen(false);
                setEditingItem(null);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" form="library-form" loading={saveMutation.isPending}>
              {editingItem ? 'Save changes' : 'Publish resource'}
            </Button>
          </div>
        }
      >
        <form id="library-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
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
              placeholder="e.g. SQL Analytical Functions Guide"
              error={errors.title?.message}
              containerClassName="sm:col-span-2"
              {...register('title')}
            />

            <Select
              label="Type"
              options={LIBRARY_TYPE_OPTIONS}
              error={errors.type?.message}
              {...register('type')}
            />

            <Select
              label="Subject"
              required
              placeholder="Choose an active subject"
              options={subjectOptions}
              error={errors.subject?.message}
              {...register('subject')}
            />

            <Select
              label="Visibility"
              options={VISIBILITY_OPTIONS}
              error={errors.visibility?.message}
              {...register('visibility')}
            />

            <Select
              label="Linked course (optional)"
              placeholder="All courses in subject"
              options={courseOptions}
              error={errors.course?.message}
              {...register('course')}
            />
          </div>

          {watchedType !== 'link' && (
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={sourceMode === 'upload' ? 'primary' : 'outline'}
                onClick={() => setValue('sourceMode', 'upload')}
              >
                Upload file
              </Button>
              <Button
                type="button"
                size="sm"
                variant={sourceMode === 'external' ? 'primary' : 'outline'}
                onClick={() => setValue('sourceMode', 'external')}
              >
                External URL
              </Button>
            </div>
          )}

          {sourceMode === 'upload' && watchedType !== 'link' ? (
            <div className="space-y-2">
              {editingItem && uploadedFileMeta && !selectedFiles.length && (
                <p className="text-xs text-ink-muted">
                  Current file:{' '}
                  <span className="font-mono">
                    {uploadedFileMeta.originalName || uploadedFileMeta.key}
                  </span>
                  . Upload a new file below to replace it.
                </p>
              )}
              <FileUpload
                label="Resource file"
                maxSizeBytes={watchedType === 'video' ? 1024 * 1024 * 1024 : 50 * 1024 * 1024}
                helperText={
                  watchedType === 'video' ? 'MP4 video up to 1 GB' : 'PDF, PPT/PPTX, or DOC/DOCX'
                }
                files={selectedFiles}
                progress={uploadProgress}
                error={uploadError}
                onFilesSelected={handleFileSelected}
                onRemove={() => {
                  setSelectedFiles([]);
                  setUploadedFileMeta(null);
                  setUploadProgress(null);
                }}
              />
            </div>
          ) : (
            <Input
              label="External URL"
              required
              placeholder="https://docs.example.org/resource"
              error={errors.externalUrl?.message}
              {...register('externalUrl')}
            />
          )}

          <Input
            label="Tags (optional)"
            placeholder="sql, analytics, cheat-sheet"
            helperText="Comma-separated keywords."
            error={errors.tagsText?.message}
            {...register('tagsText')}
          />

          <div>
            <label htmlFor="library-desc" className="mb-1.5 block text-sm font-medium text-ink">
              Description (optional)
            </label>
            <textarea
              id="library-desc"
              rows={2}
              placeholder="Briefly explain what learners will take away..."
              className="block w-full rounded-control border border-surface-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
              {...register('description')}
            />
          </div>

          {user?.role === 'admin' && (
            <label className="inline-flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-surface-border text-primary-600 focus:ring-primary-600"
                {...register('isFeatured')}
              />
              Feature on portal highlights
            </label>
          )}
        </form>
      </Modal>

      {/* Delete confirmation modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete library resource?"
        description={`Remove "${deleteTarget?.title || ''}" from the Trainer Library?`}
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
          Trainers and learners will no longer be able to view or download this item.
        </p>
      </Modal>
    </div>
  );
}

export default LibraryPage;
