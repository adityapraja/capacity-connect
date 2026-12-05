import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import {
  ExternalLink,
  FileText,
  Film,
  FolderOpen,
  Link2,
  Plus,
  Presentation,
  Search,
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

export function LibraryPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { user } = useSelector(selectAuth);
  const canManage = user?.role === 'trainer' || user?.role === 'admin';

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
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
    queryKey: ['library', queryParams],
    queryFn: () => libraryApi.list(queryParams),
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

  const items = data?.data || [];
  const meta = data?.meta;
  const subjectOptions = (subjectsData?.data || []).map(s => ({
    value: s.id,
    label: `${s.name} (${s.code})`,
  }));
  const courseOptions = (coursesData?.data || []).map(c => ({
    value: c.id,
    label: c.title,
  }));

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
    },
  });

  const watchedType = watch('type');
  const sourceMode = watchedType === 'link' ? 'external' : watch('sourceMode');

  const createMutation = useMutation({
    mutationFn: payload => libraryApi.create(payload),
    onSuccess: () => {
      toast.success('Library item published');
      setModalOpen(false);
      setFormError('');
      setUploadedFileMeta(null);
      setSelectedFiles([]);
      setUploadProgress(null);
      queryClient.invalidateQueries({ queryKey: ['library'] });
    },
    onError: err => {
      setFormError(applyServerValidationErrors(err, setError));
    },
  });

  const openModal = () => {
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
      ...(values.description?.trim() ? { description: values.description.trim() } : {}),
      type: values.type,
      subject: values.subject,
      ...(values.course ? { course: values.course } : {}),
      visibility: values.visibility,
      tags,
      ...(useExternal ? { externalUrl: values.externalUrl.trim() } : { file: uploadedFileMeta }),
    };

    createMutation.mutate(payload);
  };

  const hasFilters = Boolean(search.trim() || subjectFilter || typeFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">Trainer Library</h1>
          <p className="text-sm text-ink-muted">
            Shared reading guides, slide decks, reference videos, and curated course resources.
          </p>
        </div>
        {canManage && (
          <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openModal}>
            Add resource
          </Button>
        )}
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
          title="No library resources found"
          description={
            hasFilters
              ? 'Try clearing your search or changing the subject/type filter.'
              : 'Resources shared by trainers will appear here.'
          }
          action={
            canManage ? (
              <Button size="sm" onClick={openModal}>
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
            return (
              <Card key={item.id} className="flex flex-col justify-between">
                <CardContent className="space-y-3 pt-5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-control bg-primary-50 px-2.5 py-1 text-xs font-medium text-primary-800">
                      <TypeIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      {typeMeta.label}
                    </span>
                    <Badge variant={item.visibility === 'all_trainees' ? 'primary' : 'neutral'}>
                      {item.visibility === 'all_trainees' ? 'All trainees' : 'Enrolled only'}
                    </Badge>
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
                </CardContent>

                <div className="flex items-center justify-between border-t border-surface-border bg-surface-subtle px-5 py-3 text-xs text-ink-muted rounded-b-card">
                  <span className="truncate">
                    {item.uploadedBy?.name || 'Trainer'}
                    {item.file?.sizeBytes ? ` · ${formatFileSize(item.file.sizeBytes)}` : ''}
                  </span>
                  {item.externalUrl ? (
                    <a
                      href={item.externalUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 font-semibold text-primary-700 hover:underline"
                    >
                      Open
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  ) : (
                    <span className="shrink-0 font-mono text-[11px] text-ink-subtle">
                      {item.file?.originalName || 'Uploaded file'}
                    </span>
                  )}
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

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        size="lg"
        title="Add library resource"
        description="Upload study material via presigned storage or link an approved external reference."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="library-form" loading={createMutation.isPending}>
              Publish resource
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
        </form>
      </Modal>
    </div>
  );
}

export default LibraryPage;
