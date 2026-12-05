import { useState, useEffect, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { useToast } from '../../components/index.js';
import {
  Button,
  Input,
  Select,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Label,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Badge,
} from '../../components/index.js';
import {
  Plus,
  Save,
  X,
  Loader2,
  CheckCircle,
  XCircle,
  ChevronUp,
  ChevronDown,
  Edit,
  Trash2,
  Send,
  FileText,
} from 'lucide-react';
import { questionnairesApi } from './api.js';
// eslint-disable-next-line no-unused-vars
import { QuestionEditor } from './QuestionEditor.jsx';

const questionnaireSchema = z
  .object({
    title: z.string().min(3, 'Title must be at least 3 characters').max(200),
    course: z.string().min(1, 'Course is required'),
    subject: z.string().optional(),
    instructions: z.string().max(5000).optional(),
    durationMinutes: z.number().int().positive('Duration must be positive'),
    passMarks: z.number().int().min(0, 'Pass marks cannot be negative'),
    opensAt: z.string().min(1, 'Open date is required'),
    deadline: z.string().min(1, 'Deadline is required'),
    maxAttempts: z.number().int().positive().default(1),
    shuffleQuestions: z.boolean().default(false),
    shuffleOptions: z.boolean().default(false),
    showAnswersAfter: z.enum(['never', 'submission', 'deadline']).default('never'),
  })
  .refine(data => new Date(data.deadline) > new Date(data.opensAt), {
    message: 'Deadline must be after open date',
    path: ['deadline'],
  });

const STATUS_CONFIG = {
  draft: { label: 'Draft', variant: 'secondary', icon: FileText },
  published: { label: 'Published', variant: 'success', icon: CheckCircle },
  closed: { label: 'Closed', variant: 'danger', icon: XCircle },
};

// eslint-disable-next-line no-unused-vars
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

export function QuestionnaireBuilder() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEditing = Boolean(id);
  const queryClient = useQueryClient();
  const toast = useToast();
  const [activeTab, setActiveTab] = useState('details');
  const [questions, setQuestions] = useState([]);
  const [_questionToEdit, _setQuestionToEdit] = useState(null);
  const [_questionIndexToEdit, _setQuestionIndexToEdit] = useState(null);
  const [_showQuestionEditor, _setShowQuestionEditor] = useState(false);
  const [_previewMode, _setPreviewMode] = useState(false);

  const { data: courses } = useQuery({
    queryKey: ['courses'],
    queryFn: () =>
      questionnairesApi
        .list({ course: '', status: 'published' })
        .then(r => r.data.map(q => q.course).filter(Boolean)),
  });

  const { data: existingQuestionnaire } = useQuery({
    queryKey: ['questionnaire', id],
    queryFn: () => questionnairesApi.getById(id),
    enabled: isEditing,
  });

  useEffect(() => {
    if (existingQuestionnaire) {
      const q = existingQuestionnaire;
      if (q.questions && Array.isArray(q.questions)) {
        setQuestions(q.questions);
      }
    }
  }, [existingQuestionnaire]);

  const {
    register,
    handleSubmit,
    watch,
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
      opensAt: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
      deadline: new Date(Date.now() + 172800000).toISOString().slice(0, 16),
      maxAttempts: 1,
      shuffleQuestions: false,
      shuffleOptions: false,
      showAnswersAfter: 'never',
    },
    mode: 'onChange',
  });

  const createMutation = useMutation({
    mutationFn: data => questionnairesApi.create(data),
    onSuccess: newQ => {
      toast.success('Created', 'Questionnaire created successfully');
      queryClient.invalidateQueries({ queryKey: ['questionnaires'] });
      navigate(`/trainer/questionnaires/${newQ.id}`);
    },
    onError: err =>
      toast.error('Failed', err.response?.data?.error?.message || 'Could not create questionnaire'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => questionnairesApi.update(id, data),
    onSuccess: () => {
      toast.success('Saved', 'Questionnaire updated successfully');
      queryClient.invalidateQueries({ queryKey: ['questionnaires'] });
    },
    onError: err =>
      toast.error('Failed', err.response?.data?.error?.message || 'Could not update questionnaire'),
  });

  const publishMutation = useMutation({
    mutationFn: id => questionnairesApi.updateStatus(id, 'published'),
    onSuccess: () => {
      toast.success('Published', 'Questionnaire is now live for trainees');
      queryClient.invalidateQueries({ queryKey: ['questionnaires', 'questionnaire', id] });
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
      queryClient.invalidateQueries({ queryKey: ['questionnaires', 'questionnaire', id] });
    },
    onError: err =>
      toast.error('Failed', err.response?.data?.error?.message || 'Could not close questionnaire'),
  });

  const _addQuestion = useCallback(questionData => {
    setQuestions(prev => [...prev, { ...questionData, id: `temp-${Date.now()}` }]);
    _setShowQuestionEditor(false);
    setActiveTab('questions');
  }, []);

  const _updateQuestion = useCallback((questionData, index) => {
    setQuestions(prev => prev.map((q, i) => (i === index ? { ...q, ...questionData } : q)));
    _setShowQuestionEditor(false);
  }, []);

  const _deleteQuestion = useCallback(index => {
    setQuestions(prev => prev.filter((_, i) => i !== index));
  }, []);

  const _reorderQuestions = useCallback(newOrder => {
    setQuestions(newOrder);
  }, []);

  const handleSaveDraft = data => {
    if (isEditing) {
      updateMutation.mutate({ id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const handlePublish = () => {
    if (!id) {
      handleSaveDraft({ ...watch(), status: 'published' });
    } else {
      publishMutation.mutate(id);
    }
  };

  const handleClose = () => {
    closeMutation.mutate(id);
  };

  const totalMarks = questions.reduce((sum, q) => sum + (q.marks || 1), 0);
  const totalPassMarks = watch('passMarks');
  const isPassMarksValid = totalPassMarks <= totalMarks;

  if (isEditing && !existingQuestionnaire && !questions.length) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">
            {isEditing ? 'Edit Questionnaire' : 'Create Questionnaire'}
          </h1>
          <p className="text-muted-foreground">
            {isEditing
              ? 'Update questionnaire details and questions'
              : 'Build your assessment questionnaire'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => navigate(-1)}>
            <X className="h-4 w-4 mr-1" />
            Back
          </Button>
          {!isEditing && (
            <Button
              onClick={e => {
                e.preventDefault();
                handleSaveDraft(watch());
              }}
              disabled={isSubmitting}
            >
              <Save className="h-4 w-4 mr-1" />
              Save Draft
            </Button>
          )}
          {isEditing && existingQuestionnaire?.status === 'draft' && (
            <Button
              variant="secondary"
              onClick={handlePublish}
              disabled={publishMutation.isPending}
            >
              <Send className="h-4 w-4 mr-1" />
              {publishMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Publish'}
            </Button>
          )}
          {isEditing && existingQuestionnaire?.status === 'published' && (
            <Button variant="destructive" onClick={handleClose} disabled={closeMutation.isPending}>
              <XCircle className="h-4 w-4 mr-1" />
              {closeMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Close'}
            </Button>
          )}
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="questions">Questions ({questions.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="details">
          <form onSubmit={handleSubmit(handleSaveDraft)} className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Basic Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="title">Title *</Label>
                  <Input
                    {...register('title')}
                    placeholder="e.g., Module 1 Quiz"
                    error={errors.title?.message}
                    className="mt-1"
                  />
                  {errors.title && (
                    <p className="text-sm text-danger mt-1" role="alert">
                      {errors.title.message}
                    </p>
                  )}
                </div>

                <div>
                  <Label htmlFor="course">Course *</Label>
                  <Select
                    {...register('course')}
                    options={courses?.map(c => ({ value: c.id, label: c.title })) || []}
                    placeholder="Select a course"
                    error={errors.course?.message}
                    className="mt-1"
                  />
                  {errors.course && (
                    <p className="text-sm text-danger mt-1" role="alert">
                      {errors.course.message}
                    </p>
                  )}
                </div>

                <div>
                  <Label htmlFor="subject">Subject</Label>
                  <Input
                    {...register('subject')}
                    placeholder="Auto-filled from course"
                    className="mt-1"
                    readOnly
                  />
                </div>

                <div>
                  <Label htmlFor="instructions">Instructions</Label>
                  <Input
                    {...register('instructions')}
                    as="textarea"
                    rows={3}
                    placeholder="Optional instructions for trainees..."
                    className="mt-1"
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Timing & Scoring</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="durationMinutes">Duration (minutes) *</Label>
                  <Input
                    {...register('durationMinutes', { valueAsNumber: true })}
                    type="number"
                    min={1}
                    error={errors.durationMinutes?.message}
                    className="mt-1"
                  />
                </div>

                <div>
                  <Label htmlFor="passMarks">Pass Marks *</Label>
                  <Input
                    {...register('passMarks', { valueAsNumber: true })}
                    type="number"
                    min={0}
                    max={totalMarks || 100}
                    error={
                      errors.passMarks?.message ||
                      (!isPassMarksValid ? 'Pass marks cannot exceed total marks' : undefined)
                    }
                    className="mt-1"
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    Total available marks: {totalMarks}
                  </p>
                </div>

                <div>
                  <Label htmlFor="maxAttempts">Max Attempts *</Label>
                  <Input
                    {...register('maxAttempts', { valueAsNumber: true })}
                    type="number"
                    min={1}
                    error={errors.maxAttempts?.message}
                    className="mt-1"
                  />
                </div>

                <div>
                  <Label htmlFor="opensAt">Opens At *</Label>
                  <Input
                    {...register('opensAt')}
                    type="datetime-local"
                    error={errors.opensAt?.message}
                    className="mt-1"
                  />
                </div>

                <div>
                  <Label htmlFor="deadline">Deadline *</Label>
                  <Input
                    {...register('deadline')}
                    type="datetime-local"
                    error={errors.deadline?.message}
                    className="mt-1"
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Settings</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-col sm:flex-row gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      {...register('shuffleQuestions')}
                      className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                    />
                    <span>Shuffle question order</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      {...register('shuffleOptions')}
                      className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                    />
                    <span>Shuffle option order</span>
                  </label>
                </div>

                <div>
                  <Label htmlFor="showAnswersAfter">Show Answers After</Label>
                  <Select
                    {...register('showAnswersAfter')}
                    options={[
                      { value: 'never', label: 'Never' },
                      { value: 'submission', label: 'After submission' },
                      { value: 'deadline', label: 'After deadline' },
                    ]}
                    className="mt-1"
                  />
                </div>
              </CardContent>
            </Card>

            <div className="flex justify-end gap-3 pt-4 border-t border-border">
              <Button type="submit" disabled={isSubmitting}>
                <Save className="h-4 w-4 mr-1" />
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : 'Save Draft'}
              </Button>
              {isEditing && existingQuestionnaire?.status === 'draft' && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handlePublish}
                  disabled={publishMutation.isPending}
                >
                  <Send className="h-4 w-4 mr-1" />
                  {publishMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-1" />
                  ) : (
                    'Publish'
                  )}
                </Button>
              )}
            </div>
          </form>
        </TabsContent>

        <TabsContent value="questions">
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold">Questions ({questions.length})</h3>
                <p className="text-sm text-muted-foreground">
                  Total marks: {totalMarks} | Pass marks: {totalPassMarks}
                </p>
              </div>
              <Button
                onClick={() => {
                  _setQuestionToEdit(null);
                  _setQuestionIndexToEdit(null);
                  _setShowQuestionEditor(true);
                }}
              >
                <Plus className="h-4 w-4 mr-1" />
                Add Question
              </Button>
            </div>

            {questions.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <FileText className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h4 className="text-lg font-medium mb-2">No questions yet</h4>
                  <p className="text-muted-foreground mb-4">
                    Add your first question to start building the assessment
                  </p>
                  <Button
                    onClick={() => {
                      _setQuestionToEdit(null);
                      _setQuestionIndexToEdit(null);
                      _setShowQuestionEditor(true);
                    }}
                  >
                    <Plus className="h-4 w-4 mr-1" />
                    Add First Question
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="p-0">
                  <table className="w-full" role="table">
                    <thead>
                      <tr className="border-b border-border">
                        <th className="text-left p-3 font-medium text-sm">#</th>
                        <th className="text-left p-3 font-medium text-sm">Question</th>
                        <th className="text-left p-3 font-medium text-sm">Type</th>
                        <th className="text-left p-3 font-medium text-sm">Marks</th>
                        <th className="text-left p-3 font-medium text-sm">Correct</th>
                        <th className="text-right p-3 font-medium text-sm">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {questions.map((q, idx) => (
                        <tr
                          key={q.id}
                          className="border-b border-border/50 hover:bg-surface-subtle/50"
                        >
                          <td className="p-3 text-sm text-muted-foreground">{idx + 1}</td>
                          <td className="p-3">
                            <p className="font-medium truncate max-w-xs">{q.text}</p>
                            <p className="text-xs text-muted-foreground truncate max-w-xs">
                              {q.explanation || 'No explanation'}
                            </p>
                          </td>
                          <td className="p-3 text-sm">
                            <Badge
                              variant={q.correctOptionIds?.length > 1 ? 'secondary' : 'outline'}
                            >
                              {q.correctOptionIds?.length > 1 ? 'Multiple' : 'Single'}
                            </Badge>
                          </td>
                          <td className="p-3 text-sm text-muted-foreground">{q.marks || 1}</td>
                          <td className="p-3 text-sm">
                            <span className="font-mono text-primary">
                              {q.correctOptionIds?.map(id => id.toUpperCase()).join(', ') || '—'}
                            </span>
                          </td>
                          <td className="p-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                onClick={() => {
                                  _setQuestionToEdit(q);
                                  _setQuestionIndexToEdit(idx);
                                  _setShowQuestionEditor(true);
                                }}
                                className="p-1 text-muted-foreground hover:text-primary transition-colors"
                                aria-label="Edit question"
                              >
                                <Edit className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => _deleteQuestion(idx)}
                                className="p-1 text-muted-foreground hover:text-danger transition-colors"
                                aria-label="Delete question"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            )}

            {questions.length > 1 && (
              <div className="flex items-center justify-between pt-4 border-t border-border">
                <span className="text-sm text-muted-foreground">Drag to reorder (use handle)</span>
                <Button variant="outline" onClick={() => {}}>
                  <ChevronUp className="h-4 w-4 mr-1" />
                  Move Up
                </Button>
                <Button variant="outline" onClick={() => {}}>
                  <ChevronDown className="h-4 w-4 mr-1" />
                  Move Down
                </Button>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default QuestionnaireBuilder;
