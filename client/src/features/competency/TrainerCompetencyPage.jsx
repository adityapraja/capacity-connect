import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { Award, CheckCircle2, Plus } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  FileUpload,
  Input,
  Modal,
  Select,
  Table,
  useToast,
} from '../../components/index.js';
import { applyServerValidationErrors, useZodForm } from '../../utils/form.js';
import { selectAuth } from '../auth/authSlice.js';
import { subjectsApi } from '../subjects/api.js';
import { uploadFileWithPresign } from '../uploads/index.js';
import { competencyApi } from './api.js';
import { competencySchema } from './schemas.js';

const PROFICIENCY_OPTIONS = [
  { value: '1', label: '1 — Awareness' },
  { value: '2', label: '2 — Foundational' },
  { value: '3', label: '3 — Practitioner' },
  { value: '4', label: '4 — Advanced' },
  { value: '5', label: '5 — Subject Expert' },
];

function splitCommaOrLines(text) {
  return String(text || '')
    .split(/[\n,]/)
    .map(s => s.trim())
    .filter(Boolean);
}

export function TrainerCompetencyPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { user } = useSelector(selectAuth);
  const [modalMode, setModalMode] = useState(null); // null | 'create' | 'edit'
  const [editingItem, setEditingItem] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [formError, setFormError] = useState('');
  const [uploadProgress, setUploadProgress] = useState(null);
  const [uploadError, setUploadError] = useState(null);
  const [uploadedFiles, setUploadedFiles] = useState([]);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['competency', 'mine', user?.id],
    queryFn: () => competencyApi.list({ ...(user?.id ? { trainer: user.id } : {}), limit: 100 }),
  });

  const { data: subjectsData } = useQuery({
    queryKey: ['subjects', 'active-options'],
    queryFn: () => subjectsApi.list({ isActive: 'true', limit: 100 }),
  });

  const items = data?.data || [];
  const activeSubjects = subjectsData?.data || [];
  const declaredSubjectIds = new Set(items.map(item => item.subject?.id || item.subject));

  const subjectOptions = activeSubjects
    .filter(
      s =>
        modalMode === 'edit' || !declaredSubjectIds.has(s.id) || s.id === editingItem?.subject?.id
    )
    .map(s => ({
      value: s.id,
      label: `${s.name} (${s.code})`,
    }));

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    formState: { errors },
  } = useZodForm(competencySchema, {
    defaultValues: {
      subject: '',
      proficiency: 3,
      yearsOfExperience: 2,
      certificationsText: '',
      evidenceUrlsText: '',
      notes: '',
    },
  });

  const evidenceUrlsText = watch('evidenceUrlsText') || '';

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['competency'] });
  };

  const saveMutation = useMutation({
    mutationFn: ({ id, payload }) =>
      id ? competencyApi.update(id, payload) : competencyApi.declare(payload),
    onSuccess: (_res, vars) => {
      toast.success(vars.id ? 'Competency updated' : 'Competency declared');
      setModalMode(null);
      setEditingItem(null);
      setFormError('');
      setUploadedFiles([]);
      setUploadProgress(null);
      invalidate();
    },
    onError: err => {
      setFormError(applyServerValidationErrors(err, setError));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: id => competencyApi.remove(id),
    onSuccess: () => {
      toast.info('Competency removed');
      setDeleteTarget(null);
      invalidate();
    },
    onError: err => {
      toast.error('Remove failed', err?.response?.data?.error?.message || 'Try again.');
    },
  });

  const openCreateModal = () => {
    const firstAvailable = activeSubjects.find(s => !declaredSubjectIds.has(s.id))?.id || '';
    setEditingItem(null);
    setFormError('');
    setUploadError(null);
    setUploadProgress(null);
    setUploadedFiles([]);
    reset({
      subject: firstAvailable,
      proficiency: 3,
      yearsOfExperience: 2,
      certificationsText: '',
      evidenceUrlsText: '',
      notes: '',
    });
    setModalMode('create');
  };

  const openEditModal = item => {
    setEditingItem(item);
    setFormError('');
    setUploadError(null);
    setUploadProgress(null);
    setUploadedFiles([]);
    reset({
      subject: item.subject?.id || item.subject || '',
      proficiency: item.proficiency || 3,
      yearsOfExperience: item.yearsOfExperience ?? 0,
      certificationsText: Array.isArray(item.certifications) ? item.certifications.join(', ') : '',
      evidenceUrlsText: Array.isArray(item.evidenceUrls) ? item.evidenceUrls.join('\n') : '',
      notes: item.notes || '',
    });
    setModalMode('edit');
  };

  const handleEvidenceFile = async selected => {
    const file = selected?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadProgress(15);
    try {
      const uploaded = await uploadFileWithPresign(file, 'certificate', setUploadProgress);
      setUploadedFiles(prev => [...prev, file]);
      const nextUrls = [...splitCommaOrLines(evidenceUrlsText), uploaded.url].join('\n');
      setValue('evidenceUrlsText', nextUrls, { shouldValidate: true });
      toast.success('Evidence uploaded', `${file.name} attached to competency.`);
    } catch (err) {
      setUploadProgress(null);
      setUploadError(err?.response?.data?.error?.message || 'Upload failed. Check file type/size.');
    }
  };

  const onSubmit = values => {
    setFormError('');
    const payload = {
      ...(modalMode === 'create' ? { subject: values.subject } : {}),
      proficiency: Number(values.proficiency),
      yearsOfExperience: Number(values.yearsOfExperience),
      certifications: String(values.certificationsText || '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean),
      evidenceUrls: splitCommaOrLines(values.evidenceUrlsText),
      ...(values.notes?.trim() ? { notes: values.notes.trim() } : {}),
    };
    saveMutation.mutate({ id: editingItem?.id, payload });
  };

  const verifiedCount = items.filter(i => i.verified).length;
  const pendingCount = items.length - verifiedCount;

  const columns = [
    {
      key: 'subject',
      header: 'Subject',
      render: row => (
        <div>
          <p className="font-medium text-ink">{row.subject?.name || 'Subject'}</p>
          {row.subject?.code && (
            <span className="font-mono text-xs text-ink-subtle">{row.subject.code}</span>
          )}
        </div>
      ),
    },
    {
      key: 'proficiency',
      header: 'Proficiency',
      render: row => (
        <div className="min-w-[110px] tabular-nums">
          <div className="mb-1 flex items-center justify-between text-xs font-medium text-ink">
            <span>Level {row.proficiency} / 5</span>
          </div>
          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-surface-muted">
            <div
              className="h-full rounded-full bg-primary-700"
              style={{ width: `${(Number(row.proficiency || 0) / 5) * 100}%` }}
            />
          </div>
        </div>
      ),
    },
    {
      key: 'yearsOfExperience',
      header: 'Experience',
      render: row => (
        <span className="tabular-nums text-ink">{row.yearsOfExperience ?? 0} yrs</span>
      ),
    },
    {
      key: 'certifications',
      header: 'Certifications',
      render: row => {
        const list = row.certifications || [];
        if (!list.length) return <span className="text-xs text-ink-subtle">None listed</span>;
        return (
          <span className="block max-w-[200px] truncate text-sm text-ink-muted">
            {list.join(', ')}
          </span>
        );
      },
    },
    {
      key: 'verified',
      header: 'Verification',
      render: row => (
        <Badge variant={row.verified ? 'success' : 'warning'} dot>
          {row.verified ? 'Verified' : 'Pending review'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: row => (
        <div className="flex justify-end gap-1.5">
          <Button size="sm" variant="outline" onClick={() => openEditModal(row)}>
            Edit
          </Button>
          <Button size="sm" variant="danger" onClick={() => setDeleteTarget(row)}>
            Remove
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">My Competencies</h1>
          <p className="text-sm text-ink-muted">
            Declare the subjects you are qualified to teach and attach supporting credentials.
          </p>
        </div>
        <Button
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={openCreateModal}
          disabled={!isLoading && activeSubjects.every(s => declaredSubjectIds.has(s.id))}
        >
          Declare competency
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between py-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-ink-subtle">
                Declared Subjects
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-ink">{items.length}</p>
            </div>
            <Award className="h-5 w-5 text-primary-700" aria-hidden="true" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between py-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-ink-subtle">
                Verified
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-success-700">
                {verifiedCount}
              </p>
            </div>
            <CheckCircle2 className="h-5 w-5 text-success-600" aria-hidden="true" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between py-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-ink-subtle">
                Pending Admin Review
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-warning-700">
                {pendingCount}
              </p>
            </div>
            <Badge variant={pendingCount ? 'warning' : 'neutral'}>
              {pendingCount ? 'In queue' : 'All reviewed'}
            </Badge>
          </CardContent>
        </Card>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-control border border-danger-100 bg-danger-50 p-4 text-sm text-danger-700"
        >
          Failed to load competencies.{' '}
          <button type="button" onClick={() => refetch()} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      <Table
        columns={columns}
        data={items}
        loading={isLoading}
        emptyTitle="No competencies declared"
        emptyDescription="Declare your subject proficiency and experience so admins can match you to upcoming courses."
        emptyAction={
          <Button size="sm" onClick={openCreateModal}>
            Declare competency
          </Button>
        }
      />

      <Modal
        isOpen={Boolean(modalMode)}
        onClose={() => setModalMode(null)}
        size="lg"
        title={
          modalMode === 'edit'
            ? `Update ${editingItem?.subject?.name || 'competency'}`
            : 'Declare subject competency'
        }
        description="Rate your mastery, teaching experience, and optional certificate evidence."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalMode(null)}>
              Cancel
            </Button>
            <Button type="submit" form="competency-form" loading={saveMutation.isPending}>
              {modalMode === 'edit' ? 'Save changes' : 'Declare competency'}
            </Button>
          </div>
        }
      >
        <form
          id="competency-form"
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

          {modalMode === 'edit' && editingItem?.verified && (
            <div className="rounded-control border border-warning-100 bg-warning-50 px-3 py-2 text-xs text-warning-700">
              Updating proficiency, experience, or certifications resets verification until an admin
              re-approves it.
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Subject"
              required
              disabled={modalMode === 'edit'}
              placeholder="Choose an active subject"
              options={subjectOptions}
              error={errors.subject?.message}
              containerClassName="sm:col-span-2"
              {...register('subject')}
            />

            <Select
              label="Proficiency level (1–5)"
              required
              options={PROFICIENCY_OPTIONS}
              error={errors.proficiency?.message}
              {...register('proficiency')}
            />

            <Input
              label="Years of experience"
              type="number"
              min="0"
              max="70"
              error={errors.yearsOfExperience?.message}
              {...register('yearsOfExperience')}
            />

            <Input
              label="Certifications"
              placeholder="AWS Solutions Architect, Google Analytics"
              helperText="Comma-separated list of credentials."
              containerClassName="sm:col-span-2"
              error={errors.certificationsText?.message}
              {...register('certificationsText')}
            />
          </div>

          <FileUpload
            label="Upload supporting certificate (optional)"
            accept=".pdf,.png,.jpg,.jpeg"
            maxSizeBytes={50 * 1024 * 1024}
            helperText="PDF, PNG, or JPEG"
            files={uploadedFiles}
            progress={uploadProgress}
            error={uploadError}
            onFilesSelected={handleEvidenceFile}
            onRemove={idx => setUploadedFiles(prev => prev.filter((_, i) => i !== idx))}
          />

          <div>
            <label htmlFor="evidence-urls" className="mb-1.5 block text-sm font-medium text-ink">
              Evidence URLs (optional)
            </label>
            <textarea
              id="evidence-urls"
              rows={2}
              placeholder="https://certs.example.org/credential-id"
              aria-invalid={Boolean(errors.evidenceUrlsText)}
              className={`block w-full rounded-control border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 ${
                errors.evidenceUrlsText
                  ? 'border-danger-600 focus:border-danger-600 focus:ring-danger-100'
                  : 'border-surface-border focus:border-primary-600 focus:ring-primary-100'
              }`}
              {...register('evidenceUrlsText')}
            />
            {errors.evidenceUrlsText?.message && (
              <p role="alert" className="mt-1 text-xs font-medium text-danger-700">
                {errors.evidenceUrlsText.message}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="competency-notes" className="mb-1.5 block text-sm font-medium text-ink">
              Notes (optional)
            </label>
            <textarea
              id="competency-notes"
              rows={2}
              placeholder="Highlight relevant workshops or cohorts delivered..."
              className="block w-full rounded-control border border-surface-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
              {...register('notes')}
            />
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Remove ${deleteTarget?.subject?.name || 'competency'}?`}
        description="You will no longer appear in trainer matches for this subject until re-declared."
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
              Confirm remove
            </Button>
          </div>
        }
      >
        <p className="text-sm text-ink-muted">
          Removing competency for <strong>{deleteTarget?.subject?.name}</strong> takes effect
          immediately.
        </p>
      </Modal>
    </div>
  );
}

export default TrainerCompetencyPage;
