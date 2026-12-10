'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  CircleAlert,
  CircleCheckBig,
  ChevronLeft,
  ChevronRight,
  Clock,
  LoaderCircle,
  Save,
  Send,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Modal,
  Progress,
  useToast,
} from '@/components';
import {
  useAttemptTimer,
  useAutosave as useAutosaveMutation,
  useStartAttempt,
  useSubmitAttempt,
} from './attempts.hooks';
import { useAutosave as useDebouncedAutosave } from './useAutosave';

const STATUS_CONFIG = {
  in_progress: { label: 'In Progress', variant: 'warning', icon: LoaderCircle },
  submitted: { label: 'Submitted', variant: 'success', icon: CircleCheckBig },
  completed: { label: 'Completed', variant: 'success', icon: CircleCheckBig },
  auto_submitted: { label: 'Auto-submitted', variant: 'warning', icon: CircleAlert },
};

function StatusBadge({ status }) {
  const config = STATUS_CONFIG[status] || { label: status, variant: 'default', icon: null };
  const Icon = config.icon;
  return (
    <Badge variant={config.variant} className="gap-1">
      {Icon && <Icon className="h-3 w-3" aria-hidden="true" />}
      {config.label}
    </Badge>
  );
}

export function AttemptScreen() {
  const { id: questionnaireId } = useParams();
  const router = useRouter();
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;

  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [attemptId, setAttemptId] = useState(null);
  const [attemptMeta, setAttemptMeta] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [autosaveState, setAutosaveState] = useState('idle'); // idle | saving | saved | error
  const startedRef = useRef(false);

  const startMutation = useStartAttempt(questionnaireId);
  const autosaveMutation = useAutosaveMutation(attemptId);
  const submitMutation = useSubmitAttempt(attemptId);

  const { timeRemaining, isExpired, formattedTime } = useAttemptTimer(attemptMeta?.expiresAt);

  const persistAnswers = useCallback(
    async answersData => {
      if (!attemptId) return;
      setAutosaveState('saving');
      try {
        await autosaveMutation.mutateAsync(answersData);
        setAutosaveState('saved');
      } catch {
        setAutosaveState('error');
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [attemptId, autosaveMutation.mutateAsync]
  );

  const autosave = useDebouncedAutosave(persistAnswers, [attemptId], 3000);

  const handleSubmit = useCallback(async () => {
    if (isSubmitting || !attemptId) return;
    setIsSubmitting(true);
    try {
      await autosave.flush();
      await submitMutation.mutateAsync();
      setShowSubmitConfirm(false);
      router.push(`/trainee/results/${attemptId}`);
    } catch (err) {
      toastRef.current.error(
        'Submission Failed',
        err.response?.data?.error?.message ||
          'We could not submit your attempt. Please check your connection and try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }, [isSubmitting, attemptId, autosave, submitMutation, router]);

  // Warn before accidental unload/refresh while an attempt is in progress
  useEffect(() => {
    if (!attemptId || isSubmitting || typeof window === 'undefined') return undefined;
    const handleBeforeUnload = e => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [attemptId, isSubmitting]);

  // Start attempt once on mount
  useEffect(() => {
    if (!startedRef.current && questionnaireId) {
      startedRef.current = true;
      startMutation.mutate(undefined, {
        onSuccess: response => {
          const payload = response?.data?.data ?? response?.data ?? response;
          const attempt = payload?.attempt;
          if (attempt) {
            setAttemptId(attempt.id || attempt._id);
            setQuestions(attempt.questions || []);
            setAttemptMeta({
              expiresAt: payload.expiresAt || attempt.expiresAt,
              startedAt: attempt.startedAt,
              title: attempt.questionnaire?.title || 'Assessment',
            });
          }
        },
        onError: err => {
          toastRef.current.error(
            'Unable to Start Assessment',
            err.response?.data?.error?.message ||
              'This assessment is unavailable or you have reached the maximum attempts.'
          );
          router.push('/trainee/assessments');
        },
      });
    }
  }, [questionnaireId, startMutation, router]);

  // Handle auto-expiry
  useEffect(() => {
    if (isExpired && attemptId && attemptMeta?.expiresAt && !isSubmitting) {
      handleSubmit();
    }
  }, [isExpired, attemptId, attemptMeta, isSubmitting, handleSubmit]);

  // Autosave on answer change
  useEffect(() => {
    if (attemptId && Object.keys(answers).length > 0) {
      setAutosaveState('pending');
      const answersArray = Object.entries(answers).map(([questionId, selectedOptionIds]) => ({
        question: questionId,
        selectedOptionIds,
      }));
      autosaveRef.current.save(answersArray);
    }
  }, [answers, attemptId]);

  const answersRef = useRef(answers);
  const attemptIdRef = useRef(attemptId);
  const autosaveRef = useRef(autosave);

  useEffect(() => {
    answersRef.current = answers;
    attemptIdRef.current = attemptId;
    autosaveRef.current = autosave;
  }, [answers, attemptId, autosave]);

  useEffect(() => {
    return () => {
      if (attemptIdRef.current && Object.keys(answersRef.current).length > 0) {
        autosaveRef.current.flush();
      }
    };
  }, []);

  const handleAnswerChange = (questionId, selectedOptionIds) => {
    setAnswers(prev => ({
      ...prev,
      [questionId]: selectedOptionIds,
    }));
  };

  const goToQuestion = index => {
    if (index >= 0 && index < questions.length) {
      setCurrentQuestionIndex(index);
    }
  };

  const currentQuestion = questions[currentQuestionIndex];
  const answeredCount = Object.keys(answers).filter(k => (answers[k] || []).length > 0).length;
  const progress = questions.length > 0 ? (answeredCount / questions.length) * 100 : 0;

  const totalDurationMs =
    attemptMeta?.expiresAt && attemptMeta?.startedAt
      ? Math.max(
          1,
          new Date(attemptMeta.expiresAt).getTime() - new Date(attemptMeta.startedAt).getTime()
        )
      : 1;
  const timerPercent = Math.min(100, Math.max(0, ((timeRemaining * 1000) / totalDurationMs) * 100));

  if (startMutation.isPending) {
    return (
      <div
        className="flex min-h-[400px] flex-col items-center justify-center gap-3"
        role="status"
        aria-live="polite"
      >
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary-600" />
        <p className="text-sm text-ink-muted">Preparing your assessment...</p>
      </div>
    );
  }

  if (!questions.length) {
    return (
      <div className="flex min-h-[400px] items-center justify-center px-4 text-center">
        <div className="space-y-4">
          <CircleAlert className="mx-auto h-12 w-12 text-ink-muted" aria-hidden="true" />
          <h1 className="text-lg font-semibold text-ink">No questions available</h1>
          <p className="text-sm text-ink-muted">
            This assessment does not have any published questions yet.
          </p>
          <Button
            onClick={() => router.push('/trainee/assessments')}
            variant="outline"
            className="mt-2 min-h-[44px]"
          >
            Back to Assessments
          </Button>
        </div>
      </div>
    );
  }

  const isMultipleChoice =
    currentQuestion?.type === 'multiple' || currentQuestion?.correctOptionIds?.length > 1;

  const autosaveLabel =
    autosaveState === 'saving'
      ? 'Saving...'
      : autosaveState === 'pending'
        ? 'Unsaved changes'
        : autosaveState === 'saved'
          ? 'All changes saved'
          : autosaveState === 'error'
            ? 'Save failed — tap Save Now'
            : 'Autosave ready';

  return (
    <div className="min-h-screen bg-surface-subtle pb-28 sm:pb-24">
      {/* Top Timer Progress Strip */}
      <div aria-hidden="true" className="fixed left-0 right-0 top-0 z-50 h-1.5 bg-surface-muted">
        <div
          className={`h-full transition-all duration-1000 ${
            isExpired ? 'bg-danger-600' : timeRemaining < 300 ? 'bg-warning-600' : 'bg-primary-600'
          }`}
          style={{ width: `${timerPercent}%` }}
        />
      </div>

      {/* Sticky Header with Visible Mobile Timer & Autosave Indicator */}
      <header className="sticky top-1.5 z-40 border-b border-surface-border bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <h1 className="truncate text-base font-semibold text-ink sm:text-lg">
                {attemptMeta?.title || 'Assessment'}
              </h1>
              <StatusBadge status="in_progress" />
            </div>
            {/* Mobile compact timer */}
            <div
              className={`flex items-center gap-1.5 rounded-control border px-2.5 py-1 font-mono text-sm font-semibold sm:hidden ${
                isExpired
                  ? 'border-danger-200 bg-danger-50 text-danger-700'
                  : timeRemaining < 300
                    ? 'border-warning-200 bg-warning-50 text-warning-700'
                    : 'border-surface-border bg-surface-subtle text-ink'
              }`}
              aria-label={`Time remaining: ${formattedTime}`}
            >
              <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{formattedTime}</span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 text-xs sm:justify-end sm:text-sm">
            <span
              role="status"
              aria-live="polite"
              className={`inline-flex items-center gap-1 font-medium ${
                autosaveState === 'error'
                  ? 'text-danger-700'
                  : autosaveState === 'saved'
                    ? 'text-success-700'
                    : 'text-ink-muted'
              }`}
            >
              <Save className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{autosaveLabel}</span>
            </span>

            <div className="hidden items-center gap-2 sm:flex">
              <Clock className="h-4 w-4 text-ink-muted" aria-hidden="true" />
              <span
                className={`font-mono font-semibold ${
                  isExpired
                    ? 'text-danger-700'
                    : timeRemaining < 300
                      ? 'text-warning-700'
                      : 'text-ink'
                }`}
                aria-label={`Time remaining: ${formattedTime}`}
              >
                {formattedTime}
              </span>
            </div>

            <div className="hidden w-36 md:block">
              <Progress value={progress} label="Assessment completion progress" />
            </div>

            <span className="font-mono tabular-nums text-ink-muted">
              {answeredCount}/{questions.length}
            </span>
          </div>
        </div>
      </header>

      <main id="assessment-main" className="mx-auto max-w-5xl space-y-5 px-4 py-5">
        {/* Question Navigator */}
        <nav
          aria-label="Question navigator"
          className="rounded-card border border-surface-border bg-surface p-3 sm:p-4"
        >
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Question Navigator</h2>
            <span className="text-xs text-ink-muted sm:text-sm">
              {answeredCount} of {questions.length} answered
            </span>
          </div>
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-8 md:grid-cols-10" role="list">
            {questions.map((q, idx) => {
              const isAnswered = (answers[q._id] || []).length > 0;
              const isCurrent = idx === currentQuestionIndex;
              return (
                <button
                  key={q._id}
                  type="button"
                  onClick={() => goToQuestion(idx)}
                  className={`min-h-[44px] min-w-[44px] rounded-control border-2 p-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700 focus-visible:ring-offset-1 ${
                    isCurrent
                      ? 'border-primary-700 bg-primary-50 text-primary-900'
                      : isAnswered
                        ? 'border-success-600 bg-success-50 text-success-800'
                        : 'border-surface-border bg-surface text-ink hover:border-primary-400 hover:bg-surface-subtle'
                  }`}
                  role="listitem"
                  aria-current={isCurrent ? 'step' : undefined}
                  aria-label={
                    isAnswered
                      ? `Question ${idx + 1}, answered`
                      : `Question ${idx + 1}, not answered`
                  }
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Active Question */}
        {currentQuestion && (
          <Card>
            <CardHeader className="border-b border-surface-border pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-ink-muted">
                    Question {currentQuestionIndex + 1} of {questions.length}
                  </span>
                  <Badge variant={isMultipleChoice ? 'secondary' : 'outline'}>
                    {isMultipleChoice ? 'Multiple Choice' : 'Single Choice'}
                  </Badge>
                </div>
                <span className="font-mono text-sm text-ink-muted">
                  {currentQuestion.marks || 1} mark{(currentQuestion.marks || 1) > 1 ? 's' : ''}
                  {currentQuestion.negativeMarks > 0 &&
                    ` (−${currentQuestion.negativeMarks} penalty)`}
                </span>
              </div>
            </CardHeader>
            <CardContent className="space-y-5 pt-5">
              <p className="text-base font-medium text-ink sm:text-lg">{currentQuestion.text}</p>

              <div
                className="space-y-3"
                role={isMultipleChoice ? 'group' : 'radiogroup'}
                aria-label={currentQuestion.text}
              >
                {currentQuestion.options.map(option => {
                  const isSelected = (answers[currentQuestion._id] || []).includes(option.id);
                  return (
                    <label
                      key={option.id}
                      className={`flex min-h-[48px] cursor-pointer select-none items-center gap-3 rounded-card border-2 p-3.5 transition-colors focus-within:ring-2 focus-within:ring-primary-700 sm:p-4 ${
                        isSelected
                          ? 'border-primary-700 bg-primary-50/70'
                          : 'border-surface-border bg-surface hover:border-primary-400 hover:bg-surface-subtle'
                      }`}
                    >
                      <input
                        type={isMultipleChoice ? 'checkbox' : 'radio'}
                        name={`question-${currentQuestion._id}`}
                        value={option.id}
                        checked={isSelected}
                        onChange={() => {
                          const current = answers[currentQuestion._id] || [];
                          if (isMultipleChoice) {
                            if (isSelected) {
                              handleAnswerChange(
                                currentQuestion._id,
                                current.filter(id => id !== option.id)
                              );
                            } else {
                              handleAnswerChange(currentQuestion._id, [...current, option.id]);
                            }
                          } else {
                            handleAnswerChange(currentQuestion._id, [option.id]);
                          }
                        }}
                        className="h-5 w-5 shrink-0 text-primary-700 focus:ring-2 focus:ring-primary-700"
                      />
                      <span className="flex-1 text-sm text-ink sm:text-base">{option.text}</span>
                      {isSelected && (
                        <CircleCheckBig
                          className="h-5 w-5 shrink-0 text-primary-700"
                          aria-hidden="true"
                        />
                      )}
                    </label>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}
      </main>

      {/* Touch-friendly Sticky Bottom Action Bar */}
      <footer className="fixed bottom-0 left-0 right-0 z-40 border-t border-surface-border bg-surface/95 px-4 py-3 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => goToQuestion(currentQuestionIndex - 1)}
              disabled={currentQuestionIndex === 0}
              className="min-h-[44px] whitespace-nowrap"
            >
              <ChevronLeft className="mr-1 h-4 w-4" aria-hidden="true" />
              Previous
            </Button>
            <Button
              variant="outline"
              onClick={() => goToQuestion(currentQuestionIndex + 1)}
              disabled={currentQuestionIndex === questions.length - 1}
              className="min-h-[44px] whitespace-nowrap"
            >
              Next
              <ChevronRight className="ml-1 h-4 w-4" aria-hidden="true" />
            </Button>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => autosave.flush()}
              disabled={isSubmitting || autosaveState === 'saving'}
              className="min-h-[44px] whitespace-nowrap"
            >
              <Save className="mr-1 h-4 w-4" aria-hidden="true" />
              Save Now
            </Button>
            <Button
              variant="primary"
              onClick={() => setShowSubmitConfirm(true)}
              disabled={isSubmitting}
              loading={isSubmitting}
              className="min-h-[44px] whitespace-nowrap"
            >
              <Send className="mr-1 h-4 w-4" aria-hidden="true" />
              Submit Attempt
            </Button>
          </div>
        </div>
      </footer>

      {/* Touch-friendly Submit Confirmation Modal */}
      <Modal
        isOpen={showSubmitConfirm}
        onClose={() => setShowSubmitConfirm(false)}
        title="Submit Assessment Attempt?"
        description="Once submitted, you cannot change your answers."
        size="md"
        footer={
          <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:justify-end">
            <Button
              variant="outline"
              onClick={() => setShowSubmitConfirm(false)}
              className="min-h-[44px] w-full sm:w-auto"
            >
              Review Answers
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={isSubmitting}
              loading={isSubmitting}
              className="min-h-[44px] w-full sm:w-auto"
            >
              Confirm Submit
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {answeredCount < questions.length && (
            <div
              role="alert"
              className="rounded-control border border-warning-200 bg-warning-50 p-3 text-sm text-warning-800"
            >
              You have {questions.length - answeredCount} unanswered question
              {questions.length - answeredCount > 1 ? 's' : ''}. Unanswered questions receive 0
              marks.
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div className="rounded-control bg-surface-subtle p-3">
              <span className="text-ink-muted">Questions answered</span>
              <div className="mt-0.5 font-semibold text-ink">
                {answeredCount} of {questions.length}
              </div>
            </div>
            <div className="rounded-control bg-surface-subtle p-3">
              <span className="text-ink-muted">Time remaining</span>
              <div className="mt-0.5 font-mono font-semibold text-ink">{formattedTime}</div>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default AttemptScreen;
