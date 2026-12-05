import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  useStartAttempt,
  useAutosave,
  useSubmitAttempt,
  useAttempt,
  useAttemptTimer,
} from './attempts.hooks.js';
import { useToast } from '../../components/index.js';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  Badge,
  Modal,
  Button as ButtonComp,
  Progress,
} from '../../components/index.js';
import {
  Loader2,
  Save,
  Send,
  ChevronLeft,
  ChevronRight,
  CheckCircle,
  Clock,
  AlertCircle,
} from 'lucide-react';

const STATUS_CONFIG = {
  in_progress: { label: 'In Progress', variant: 'warning', icon: Loader2 },
  submitted: { label: 'Submitted', variant: 'success', icon: CheckCircle },
  completed: { label: 'Completed', variant: 'success', icon: CheckCircle },
  auto_submitted: { label: 'Auto-submitted', variant: 'warning', icon: AlertCircle },
};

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

function AttemptScreen() {
  const { id: questionnaireId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [attemptId, setAttemptId] = useState(null);
  const [questions, setQuestions] = useState([]);

  const startMutation = useStartAttempt(questionnaireId);
  const autosaveMutation = useAutosave();
  const submitMutation = useSubmitAttempt();
  const { data: attemptData, isLoading: attemptLoading } = useAttempt(null, false);

  const { timeRemaining, isExpired, formattedTime } = useAttemptTimer(attemptData?.data?.expiresAt);

  const autosave = useAutosave(
    answersData => autosaveMutation.mutateAsync({ attemptId, answers: answersData }),
    [attemptId],
    10000
  );

  // Start attempt on mount
  useEffect(() => {
    if (!attemptId && !startMutation.isPending) {
      startMutation.mutate(undefined, {
        onSuccess: result => {
          setAttemptId(result.attempt.id);
          setQuestions(result.attempt.questions);
        },
        onError: err => {
          toast.error('Failed to start attempt', err.response?.data?.error?.message);
          navigate('/trainee/assessments');
        },
      });
    }
  }, [questionnaireId, startMutation, navigate, toast, attemptId]);

  // Load questions when attempt starts
  useEffect(() => {
    if (attemptData?.data?.questions) {
      setQuestions(attemptData.data.questions);
    }
  }, [attemptData]);

  // Handle auto-expiry
  useEffect(() => {
    if (isExpired && attemptId && !isSubmitting) {
      handleSubmit(true);
    }
  }, [isExpired, attemptId, isSubmitting, handleSubmit]);

  // Autosave on answer change
  useEffect(() => {
    if (attemptId && Object.keys(answers).length > 0) {
      const answersArray = Object.entries(answers).map(([questionId, selectedOptionIds]) => ({
        question: questionId,
        selectedOptionIds,
      }));
      autosave.save(answersArray);
    }
  }, [answers, attemptId, autosave]);

  // Cleanup on unmount - use refs to avoid stale closures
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

  const handleSubmit = useCallback(async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await submitMutation.mutateAsync(attemptId);
      toast.success('Submitted', 'Your attempt has been submitted');
      navigate(`/trainee/assessments/${attemptId}/result`);
    } catch (err) {
      toast.error('Failed', err.response?.data?.error?.message || 'Could not submit');
    } finally {
      setIsSubmitting(false);
    }
  }, [isSubmitting, submitMutation, attemptId, toast, navigate]);

  const goToQuestion = index => {
    if (index >= 0 && index < questions.length) {
      setCurrentQuestionIndex(index);
    }
  };

  const currentQuestion = questions[currentQuestionIndex];
  const answeredCount = Object.keys(answers).length;
  const progress = questions.length > 0 ? (answeredCount / questions.length) * 100 : 0;

  if (startMutation.isPending) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (!questions.length && !attemptLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px] text-center">
        <div className="space-y-4">
          <AlertCircle className="h-12 w-12 text-muted-foreground mx-auto" />
          <h3 className="text-lg font-medium">No questions found</h3>
          <p className="text-muted-foreground">This questionnaire has no questions yet.</p>
          <Button
            onClick={() => navigate('/trainee/assessments')}
            variant="outline"
            className="mt-4"
          >
            Back to Assessments
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-subtle">
      {/* Timer Bar */}
      <div
        className={`fixed top-0 left-0 right-0 h-3 z-50 ${isExpired ? 'bg-danger' : timeRemaining < 300 ? 'bg-warning' : 'bg-primary'}`}
      >
        <div
          className="h-full bg-current transition-all duration-1000"
          style={{
            width: `${(timeRemaining / (attemptData?.data?.expiresAt ? new Date(attemptData.data.expiresAt).getTime() - new Date(attemptData.data.startedAt).getTime() : 1)) * 100}%`,
          }}
        />
      </div>

      <div className="pt-4 pb-16 min-h-screen">
        {/* Header */}
        <header className="sticky top-0 z-40 bg-surface/95 backdrop-blur-sm border-b border-border">
          <div className="max-w-6xl mx-auto px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-4 flex-wrap">
              <h1 className="text-lg font-semibold truncate max-w-xs">
                {attemptData?.data?.questionnaire?.title || 'Assessment'}
              </h1>
              <StatusBadge status="in_progress" />
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Clock className="h-4 w-4" />
                <span
                  className={`font-mono font-medium ${isExpired ? 'text-danger' : timeRemaining < 300 ? 'text-warning' : ''}`}
                >
                  {formattedTime}
                </span>
              </div>
              <div className="hidden sm:block">
                <Progress value={progress} className="w-48 h-2" />
              </div>
              <span className="text-sm font-mono text-muted-foreground">
                {answeredCount}/{questions.length}
              </span>
            </div>
          </div>
        </header>

        <div className="max-w-6xl mx-auto px-4 py-6">
          {/* Question Navigator */}
          <div className="mb-6 p-4 bg-surface rounded-lg border border-border">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-semibold">Question Navigator</h2>
              <span className="text-sm text-muted-foreground">
                {answeredCount}/{questions.length} answered
              </span>
            </div>
            <div
              className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2"
              role="list"
              aria-label="Question navigator"
            >
              {questions.map((q, idx) => {
                const isAnswered = !!answers[q._id];
                const isCurrent = idx === currentQuestionIndex;
                return (
                  <button
                    key={q._id}
                    onClick={() => goToQuestion(idx)}
                    className={`p-2 rounded-lg border-2 transition-all text-sm font-medium ${
                      isCurrent
                        ? 'ring-2 ring-primary border-primary bg-primary/10'
                        : isAnswered
                          ? 'border-success bg-success/10 text-success'
                          : 'border-border hover:border-primary/50 hover:bg-surface-subtle'
                    }`}
                    role="listitem"
                    aria-current={isCurrent ? 'true' : 'false'}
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
          </div>

          {/* Question Content */}
          {currentQuestion && (
            <Card className="mb-6">
              <CardHeader className="border-b border-border pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-sm text-muted-foreground">
                      Question {currentQuestionIndex + 1} of {questions.length}
                    </span>
                    <Badge
                      variant={
                        currentQuestion.correctOptionIds?.length > 1 ? 'secondary' : 'outline'
                      }
                    >
                      {currentQuestion.correctOptionIds?.length > 1
                        ? 'Multiple Choice'
                        : 'Single Choice'}
                    </Badge>
                  </div>
                  <span className="text-sm font-mono text-muted-foreground">
                    {currentQuestion.marks || 1} mark{currentQuestion.marks > 1 ? 's' : ''}
                    {currentQuestion.negativeMarks > 0 &&
                      ` (negative: ${currentQuestion.negativeMarks})`}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="prose max-w-none">
                  <p className="text-lg font-medium">{currentQuestion.text}</p>
                </div>

                <div className="space-y-3" role="radiogroup" aria-label={currentQuestion.text}>
                  {currentQuestion.options.map(option => {
                    const isSelected = answers[currentQuestion._id]?.includes(option.id);
                    return (
                      <label
                        key={option.id}
                        className={`flex items-center gap-3 p-4 rounded-lg border-2 transition-all cursor-pointer ${
                          isSelected
                            ? 'ring-2 ring-primary border-primary bg-primary/5'
                            : 'border-border hover:border-primary/50 hover:bg-surface-subtle'
                        }`}
                      >
                        <input
                          type={currentQuestion.correctOptionIds?.length > 1 ? 'checkbox' : 'radio'}
                          name={`question-${currentQuestion._id}`}
                          value={option.id}
                          checked={isSelected}
                          onChange={() => {
                            const current = answers[currentQuestion._id] || [];
                            if (currentQuestion.correctOptionIds?.length > 1) {
                              // Multiple choice
                              if (isSelected) {
                                handleAnswerChange(
                                  currentQuestion._id,
                                  current.filter(id => id !== option.id)
                                );
                              } else {
                                handleAnswerChange(currentQuestion._id, [...current, option.id]);
                              }
                            } else {
                              // Single choice
                              handleAnswerChange(currentQuestion._id, [option.id]);
                            }
                          }}
                          className="h-4 w-4 text-primary focus:ring-2 focus:ring-primary focus:ring-offset-2"
                        />
                        <span className="flex-1 text-base">{option.text}</span>
                        {isSelected && <CheckCircle className="h-5 w-5 text-primary" />}
                      </label>
                    );
                  })}
                </div>

                {currentQuestion.explanation && (
                  <div className="mt-4 p-3 bg-surface-subtle rounded-lg border border-border text-sm text-muted-foreground">
                    <strong>Explanation:</strong> {currentQuestion.explanation}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Navigation & Actions */}
          <div className="fixed bottom-0 left-0 right-0 bg-surface/95 backdrop-blur-sm border-t border-border p-4 z-40">
            <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <ButtonComp
                  variant="outline"
                  onClick={() => goToQuestion(currentQuestionIndex - 1)}
                  disabled={currentQuestionIndex === 0}
                  className="whitespace-nowrap"
                >
                  <ChevronLeft className="h-4 w-4 mr-1" />
                  Previous
                </ButtonComp>
                <ButtonComp
                  variant="outline"
                  onClick={() => goToQuestion(currentQuestionIndex + 1)}
                  disabled={currentQuestionIndex === questions.length - 1}
                  className="whitespace-nowrap"
                >
                  Next
                  <ChevronRight className="h-4 w-4 ml-1" />
                </ButtonComp>
              </div>
              <div className="flex items-center gap-2">
                <ButtonComp
                  variant="outline"
                  onClick={() => autosave.flush()}
                  disabled={isSubmitting}
                >
                  <Save className="h-4 w-4 mr-1" />
                  Save Now
                </ButtonComp>
                <ButtonComp
                  variant={isSubmitting ? 'outline' : 'primary'}
                  onClick={() => {
                    setShowSubmitConfirm(true);
                  }}
                  disabled={isSubmitting}
                  className="whitespace-nowrap"
                >
                  {isSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-1" />
                  ) : (
                    <Send className="h-4 w-4 mr-1" />
                  )}
                  Submit Attempt
                </ButtonComp>
              </div>
            </div>
          </div>

          {/* Submit Confirmation Modal */}
          <Modal
            isOpen={showSubmitConfirm}
            onClose={() => setShowSubmitConfirm(false)}
            title="Submit Attempt?"
            size="md"
          >
            <div className="space-y-4">
              <p>
                Are you sure you want to submit this attempt? You won&apos;t be able to change your
                answers after submitting.
              </p>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div>
                  <span className="text-muted-foreground">Questions answered:</span>
                  <div className="font-medium">
                    {answeredCount}/{questions.length}
                  </div>
                </div>
                <div>
                  <span className="text-muted-foreground">Time remaining:</span>
                  <div className="font-medium">{formattedTime}</div>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setShowSubmitConfirm(false)}>
                  Cancel
                </Button>
                <Button onClick={handleSubmit} disabled={isSubmitting}>
                  {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : 'Submit'}
                </Button>
              </div>
            </div>
          </Modal>
        </div>
      </div>
    </div>
  );
}
export { AttemptScreen };
