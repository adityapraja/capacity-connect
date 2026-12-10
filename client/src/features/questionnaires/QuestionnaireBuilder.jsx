'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Select,
  SkeletonCard,
  Table,
  useToast,
} from '@/components';
import {
  Plus,
  Save,
  X,
  CircleCheckBig,
  CircleX,
  SquarePen,
  Trash2,
  Send,
  FileText,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { questionnairesApi, questionsApi } from './api';
import { coursesApi } from '@/features/courses';
import { QuestionEditor } from './QuestionEditor';
import { CertificateImportDialog } from '@/features/certificates';

const questionnaireSchema = z
  .object({
    title: z.string().min(3, 'Title must be at least 3 characters').max(200),
    course: z.string().min(1, 'Course is required'),
    subject: z.string().optional(),
    instructions: z.string().max(5000).optional(),
    durationMinutes: z.coerce.number().int().positive('Duration must be positive'),
    passMarks: z.coerce.number().int().min(0, 'Pass marks cannot be negative'),
    opensAt: z.string().min(1, 'Open date is required'),
    deadline: z.string().min(1, 'Deadline is required'),
    maxAttempts: z.coerce.number().int().positive().default(1),
    shuffleQuestions: z.boolean().default(false),
    shuffleOptions: z.boolean().default(false),
    showAnswersAfter: z.enum(['never', 'submission', 'deadline']).default('never'),
  })
  .refine(data => new Date(data.deadline) > new Date(data.opensAt), {
    message: 'Deadline must be after open date',
    path: ['deadline'],
  });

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

export function QuestionnaireBuilder() {
  const router = useRouter();
  const params = useParams();
  const id = params?.id;
  const isEditing = Boolean(id);
  const queryClient = useQueryClient();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState('details');
  const [questions, setQuestions] = useState([]);
  const [questionToEdit, setQuestionToEdit] = useState(null);
  const [questionIndexToEdit, setQuestionIndexToEdit] = useState(null);
  const [showQuestionEditor, setShowQuestionEditor] = useState(false);

  const coursesQuery = useQuery({
    queryKey: ['courses', 'builder-list'],
    queryFn: () => coursesApi.list({ limit: 100 }),
  });

  const courses = useMemo(() => {
    const rawCourses = coursesQuery.data?.data;
    return Array.isArray(rawCourses) ? rawCourses : rawCourses?.items || [];
  }, [coursesQuery.data]);

  const qnrQuery = useQuery({
    queryKey: ['questionnaire', id],
    queryFn: async () => {
      const res = await questionnairesApi.getById(id);
      return res?.data?.data ?? res?.data ?? res;
    },
    enabled: isEditing,
  });

  const questionsQuery = useQuery({
    queryKey: ['questionnaire-questions', id],
    queryFn: async () => {
      const res = await questionnairesApi.getQuestions(id);
      return res?.data?.data ?? res?.data ?? [];
    },
    enabled: isEditing,
  });

  const existingQuestionnaire = qnrQuery.data;

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(questionnaireSchema),
    defaultValues: {
      title: '',
      course: '',
      subject: '',
      instructions: '',
      durationMinutes: 30,
      passMarks: 0,
      opensAt: '',
      deadline: '',
      maxAttempts: 1,
      shuffleQuestions: false,
      shuffleOptions: false,
      showAnswersAfter: 'never',
    },
    mode: 'onChange',
  });

  useEffect(() => {
    if (!isEditing) {
      setValue('opensAt', new Date(Date.now() + 86400000).toISOString().slice(0, 16));
      setValue('deadline', new Date(Date.now() + 172800000).toISOString().slice(0, 16));
    }
  }, [isEditing, setValue]);

  useEffect(() => {
    if (existingQuestionnaire) {
      reset({
        title: existingQuestionnaire.title || '',
        course:
          existingQuestionnaire.course?.id ||
          existingQuestionnaire.course?._id ||
          existingQuestionnaire.course ||
          '',
        subject:
          existingQuestionnaire.subject?.id ||
          existingQuestionnaire.subject?._id ||
          existingQuestionnaire.subject ||
          '',
        instructions: existingQuestionnaire.instructions || '',
        durationMinutes: existingQuestionnaire.durationMinutes || 30,
        passMarks: existingQuestionnaire.passMarks ?? 0,
        opensAt: existingQuestionnaire.opensAt
          ? new Date(existingQuestionnaire.opensAt).toISOString().slice(0, 16)
          : '',
        deadline: existingQuestionnaire.deadline
          ? new Date(existingQuestionnaire.deadline).toISOString().slice(0, 16)
          : '',
        maxAttempts: existingQuestionnaire.maxAttempts || 1,
        shuffleQuestions: Boolean(existingQuestionnaire.shuffleQuestions),
        shuffleOptions: Boolean(existingQuestionnaire.shuffleOptions),
        showAnswersAfter: existingQuestionnaire.showAnswersAfter || 'never',
      });
    }
  }, [existingQuestionnaire, reset]);

  useEffect(() => {
    if (Array.isArray(questionsQuery.data)) {
      setQuestions(questionsQuery.data);
    }
  }, [questionsQuery.data]);

  const selectedCourseId = watch('course');
  useEffect(() => {
    const matched = courses.find(c => (c.id || c._id) === selectedCourseId);
    if (matched?.subject) {
      setValue('subject', matched.subject.id || matched.subject._id || matched.subject);
    }
  }, [selectedCourseId, courses, setValue]);

  const createMutation = useMutation({
    mutationFn: payload => questionnairesApi.create(payload),
    onSuccess: res => {
      const created = res?.data?.data ?? res?.data ?? res;
      toast.success('Questionnaire Created', 'Draft saved. You can now add questions.');
      queryClient.invalidateQueries({ queryKey: ['questionnaires'] });
      if (created?.id || created?._id) {
        router.push(`/trainer/questionnaires/${created.id || created._id}/edit`);
      }
    },
    onError: err =>
      toast.error(
        'Creation Failed',
        err.response?.data?.error?.message || 'Could not create questionnaire.'
      ),
  });

  const updateMutation = useMutation({
    mutationFn: ({ qnrId, payload }) => questionnairesApi.update(qnrId, payload),
    onSuccess: () => {
      toast.success('Changes Saved', 'Questionnaire details updated.');
      queryClient.invalidateQueries({ queryKey: ['questionnaires'] });
      queryClient.invalidateQueries({ queryKey: ['questionnaire', id] });
    },
    onError: err =>
      toast.error(
        'Save Failed',
        err.response?.data?.error?.message || 'Could not update questionnaire.'
      ),
  });

  const publishMutation = useMutation({
    mutationFn: qnrId => questionnairesApi.updateStatus(qnrId, 'published'),
    onSuccess: () => {
      toast.success('Published', 'Questionnaire is now live for enrolled trainees.');
      queryClient.invalidateQueries({ queryKey: ['questionnaires'] });
      queryClient.invalidateQueries({ queryKey: ['questionnaire', id] });
    },
    onError: err =>
      toast.error(
        'Publish Failed',
        err.response?.data?.error?.message || 'Could not publish questionnaire.'
      ),
  });

  const closeMutation = useMutation({
    mutationFn: qnrId => questionnairesApi.updateStatus(qnrId, 'closed'),
    onSuccess: () => {
      toast.success('Closed', 'Questionnaire is no longer accepting new attempts.');
      queryClient.invalidateQueries({ queryKey: ['questionnaires'] });
      queryClient.invalidateQueries({ queryKey: ['questionnaire', id] });
    },
    onError: err =>
      toast.error(
        'Close Failed',
        err.response?.data?.error?.message || 'Could not close questionnaire.'
      ),
  });

  const saveQuestion = useCallback(
    async questionData => {
      if (isEditing && id) {
        try {
          if (questionToEdit?.id || questionToEdit?._id) {
            const qId = questionToEdit.id || questionToEdit._id;
            const updatedRes = await questionsApi.update(id, qId, questionData);
            const updatedQ = updatedRes?.data?.data ?? updatedRes?.data;
            setQuestions(prev =>
              prev.map((q, idx) => (idx === questionIndexToEdit ? updatedQ : q))
            );
            toast.success('Question Updated', 'Question saved.');
          } else {
            const res = await questionsApi.create(id, questionData);
            const createdQ = res?.data?.data ?? res?.data;
            setQuestions(prev => [...prev, createdQ]);
            toast.success('Question Added', 'Question added to questionnaire.');
          }
          queryClient.invalidateQueries({ queryKey: ['questionnaire-questions', id] });
        } catch (err) {
          toast.error(
            'Question Save Failed',
            err.response?.data?.error?.message || 'Could not save question.'
          );
          return;
        }
      } else if (questionIndexToEdit !== null) {
        setQuestions(prev =>
          prev.map((q, idx) => (idx === questionIndexToEdit ? { ...q, ...questionData } : q))
        );
      } else {
        setQuestions(prev => [...prev, { ...questionData, id: `temp-${Date.now()}` }]);
      }
      setShowQuestionEditor(false);
      setQuestionToEdit(null);
      setQuestionIndexToEdit(null);
    },
    [isEditing, id, questionToEdit, questionIndexToEdit, toast, queryClient]
  );

  const deleteQuestion = useCallback(
    async idx => {
      const target = questions[idx];
      if (
        isEditing &&
        id &&
        (target?.id || target?._id) &&
        !String(target.id).startsWith('temp-')
      ) {
        try {
          await questionsApi.delete(id, target.id || target._id);
          toast.success('Question Deleted', 'Question removed.');
        } catch (err) {
          toast.error(
            'Delete Failed',
            err.response?.data?.error?.message || 'Could not delete question.'
          );
          return;
        }
      }
      setQuestions(prev => prev.filter((_, i) => i !== idx));
    },
    [questions, isEditing, id, toast]
  );

  const moveQuestion = async (index, direction) => {
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= questions.length) return;
    const reordered = [...questions];
    const [item] = reordered.splice(index, 1);
    reordered.splice(nextIdx, 0, item);
    setQuestions(reordered);

    if (isEditing && id) {
      const orderIds = reordered.map(q => q.id || q._id).filter(Boolean);
      if (orderIds.length === reordered.length) {
        await questionsApi.reorder(id, orderIds).catch(() => {});
      }
    }
  };

  const onSaveDetails = formData => {
    const payload = {
      ...formData,
      opensAt: new Date(formData.opensAt).toISOString(),
      deadline: new Date(formData.deadline).toISOString(),
    };
    if (!payload.subject) delete payload.subject;
    if (isEditing) {
      updateMutation.mutate({ qnrId: id, payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const totalMarks = questions.reduce((sum, q) => sum + (Number(q.marks) || 1), 0);
  const totalPassMarks = Number(watch('passMarks')) || 0;

  if (isEditing && qnrQuery.isLoading) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading questionnaire builder">
        <SkeletonCard className="h-24" />
        <SkeletonCard className="h-80" />
      </div>
    );
  }

  const questionColumns = [
    {
      key: 'order',
      header: '#',
      render: (_, idx) => <span className="text-ink-muted">{idx + 1}</span>,
    },
    {
      key: 'text',
      header: 'Question',
      render: q => (
        <div className="max-w-xs">
          <p className="font-medium text-ink truncate">{q.text}</p>
          <p className="text-xs text-ink-muted truncate">{q.explanation || 'No explanation'}</p>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      render: q => (
        <Badge variant={q.correctOptionIds?.length > 1 ? 'neutral' : 'outline'}>
          {q.correctOptionIds?.length > 1 ? 'Multiple' : 'Single'}
        </Badge>
      ),
    },
    {
      key: 'marks',
      header: 'Marks',
      align: 'right',
      render: q => q.marks || 1,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (q, idx) => (
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => moveQuestion(idx, -1)}
            disabled={idx === 0}
            aria-label={`Move question ${idx + 1} up`}
            className="p-1.5 text-ink-muted hover:text-ink disabled:opacity-40"
          >
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => moveQuestion(idx, 1)}
            disabled={idx === questions.length - 1}
            aria-label={`Move question ${idx + 1} down`}
            className="p-1.5 text-ink-muted hover:text-ink disabled:opacity-40"
          >
            <ArrowDown className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              setQuestionToEdit(q);
              setQuestionIndexToEdit(idx);
              setShowQuestionEditor(true);
            }}
            aria-label={`Edit question ${idx + 1}`}
            className="p-1.5 text-ink-muted hover:text-primary-700"
          >
            <SquarePen className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => deleteQuestion(idx)}
            aria-label={`Delete question ${idx + 1}`}
            className="p-1.5 text-ink-muted hover:text-danger-700"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold text-ink">
              {isEditing ? 'Edit Questionnaire' : 'Create Questionnaire'}
            </h1>
            <p className="text-sm text-ink-muted">
              {isEditing
                ? 'Update questionnaire settings and manage questions'
                : 'Configure assessment details, timing, and grading rules'}
            </p>
          </div>
          {existingQuestionnaire?.status && <StatusBadge status={existingQuestionnaire.status} />}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => router.push('/trainer/questionnaires')}
            leftIcon={<X className="h-4 w-4" />}
            className="min-h-[44px]"
          >
            Back
          </Button>
          {isEditing && existingQuestionnaire?.status === 'draft' && (
            <Button
              variant="primary"
              onClick={() => publishMutation.mutate(id)}
              loading={publishMutation.isPending}
              leftIcon={<Send className="h-4 w-4" />}
              className="min-h-[44px]"
            >
              Publish
            </Button>
          )}
          {isEditing && existingQuestionnaire?.status === 'published' && (
            <Button
              variant="danger"
              onClick={() => closeMutation.mutate(id)}
              loading={closeMutation.isPending}
              leftIcon={<CircleX className="h-4 w-4" />}
              className="min-h-[44px]"
            >
              Close
            </Button>
          )}
        </div>
      </div>

      {/* Accessible Tabs */}
      <div
        role="tablist"
        aria-label="Questionnaire sections"
        className="grid grid-cols-2 gap-2 rounded-card border border-surface-border bg-surface p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'details'}
          onClick={() => setActiveTab('details')}
          className={`min-h-[44px] rounded-control px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === 'details'
              ? 'bg-primary-700 text-white'
              : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
          }`}
        >
          Details &amp; Timing
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'questions'}
          onClick={() => setActiveTab('questions')}
          className={`min-h-[44px] rounded-control px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === 'questions'
              ? 'bg-primary-700 text-white'
              : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
          }`}
        >
          Questions ({questions.length})
        </button>
      </div>

      {activeTab === 'details' && (
        <div role="tabpanel" aria-label="Details and timing">
          <form onSubmit={handleSubmit(onSaveDetails)} className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Basic Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Input
                  label="Title"
                  required
                  placeholder="e.g., Module 1 Assessment"
                  error={errors.title?.message}
                  {...register('title')}
                />

                <Select
                  label="Course"
                  required
                  placeholder="Select a course"
                  options={courses.map(c => ({ value: c.id || c._id, label: c.title }))}
                  error={errors.course?.message}
                  {...register('course')}
                />

                <div>
                  <label
                    htmlFor="instructions"
                    className="mb-1.5 block text-sm font-medium text-ink"
                  >
                    Instructions
                  </label>
                  <textarea
                    id="instructions"
                    rows={3}
                    placeholder="Optional instructions shown before the trainee starts..."
                    className="block w-full rounded-control border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                    {...register('instructions')}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Timing &amp; Scoring</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="Duration (minutes)"
                  required
                  type="number"
                  min={1}
                  error={errors.durationMinutes?.message}
                  {...register('durationMinutes')}
                />
                <Input
                  label="Pass Marks"
                  required
                  type="number"
                  min={0}
                  helperText={`Total question marks: ${totalMarks}`}
                  error={errors.passMarks?.message}
                  {...register('passMarks')}
                />
                <Input
                  label="Max Attempts"
                  required
                  type="number"
                  min={1}
                  error={errors.maxAttempts?.message}
                  {...register('maxAttempts')}
                />
                <Select
                  label="Show Answers After"
                  options={[
                    { value: 'never', label: 'Never' },
                    { value: 'submission', label: 'After submission' },
                    { value: 'deadline', label: 'After deadline' },
                  ]}
                  {...register('showAnswersAfter')}
                />
                <Input
                  label="Opens At"
                  required
                  type="datetime-local"
                  error={errors.opensAt?.message}
                  {...register('opensAt')}
                />
                <Input
                  label="Deadline"
                  required
                  type="datetime-local"
                  error={errors.deadline?.message}
                  {...register('deadline')}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Display Options</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col sm:flex-row gap-4">
                <label className="flex items-center gap-2 cursor-pointer min-h-[44px]">
                  <input
                    type="checkbox"
                    {...register('shuffleQuestions')}
                    className="h-4 w-4 rounded border-surface-border text-primary-700"
                  />
                  <span className="text-sm text-ink">Shuffle question order</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer min-h-[44px]">
                  <input
                    type="checkbox"
                    {...register('shuffleOptions')}
                    className="h-4 w-4 rounded border-surface-border text-primary-700"
                  />
                  <span className="text-sm text-ink">Shuffle option order</span>
                </label>
              </CardContent>
            </Card>

            <div className="flex justify-end gap-3 pt-2">
              <Button
                type="submit"
                loading={isSubmitting || createMutation.isPending || updateMutation.isPending}
                leftIcon={<Save className="h-4 w-4" />}
                className="min-h-[44px]"
              >
                {isEditing ? 'Save Changes' : 'Save Draft'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {activeTab === 'questions' && (
        <div role="tabpanel" aria-label="Questions" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-ink">Questions ({questions.length})</h2>
              <p className="text-sm text-ink-muted">
                Total marks: {totalMarks} | Pass marks: {totalPassMarks}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {isEditing && id && (
                <CertificateImportDialog
                  questionnaireId={id}
                  onImported={() =>
                    queryClient.invalidateQueries({ queryKey: ['questionnaire-questions', id] })
                  }
                />
              )}
              <Button
                onClick={() => {
                  setQuestionToEdit(null);
                  setQuestionIndexToEdit(null);
                  setShowQuestionEditor(true);
                }}
                leftIcon={<Plus className="h-4 w-4" />}
                className="min-h-[44px]"
              >
                Add Question
              </Button>
            </div>
          </div>

          {questions.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-8 w-8" aria-hidden="true" />}
              title="No questions yet"
              description="Add questions manually or import them from a CSV file."
              action={
                <Button
                  onClick={() => {
                    setQuestionToEdit(null);
                    setQuestionIndexToEdit(null);
                    setShowQuestionEditor(true);
                  }}
                  leftIcon={<Plus className="h-4 w-4" />}
                  className="min-h-[44px]"
                >
                  Add First Question
                </Button>
              }
            />
          ) : (
            <Table
              columns={questionColumns}
              data={questions}
              keyField="id"
              stickyHeader
              ariaLabel="Questionnaire questions"
            />
          )}
        </div>
      )}

      {showQuestionEditor && (
        <QuestionEditor
          question={questionToEdit}
          isEditing={questionIndexToEdit !== null}
          index={questionIndexToEdit ?? questions.length}
          onSave={saveQuestion}
          onCancel={() => {
            setShowQuestionEditor(false);
            setQuestionToEdit(null);
            setQuestionIndexToEdit(null);
          }}
        />
      )}
    </div>
  );
}

export default QuestionnaireBuilder;
