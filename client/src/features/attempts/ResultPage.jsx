'use client';

import { useParams, useRouter } from 'next/navigation';
import { formatDistanceToNow } from 'date-fns';
import { AlertCircle, ArrowLeft, CheckCircle2, XCircle } from 'lucide-react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from '@/components';
import { useAttempt } from './attempts.hooks';

export function ResultPage() {
  const { id: attemptId } = useParams();
  const router = useRouter();

  const { data: attempt, isLoading, error, refetch } = useAttempt(attemptId);

  if (isLoading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 text-center">
        <AlertCircle className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
        <h2 className="mb-2 text-xl font-semibold">Failed to load result</h2>
        <p className="mb-6 text-muted-foreground">Please try again later.</p>
        <Button onClick={refetch} variant="outline">
          Retry
        </Button>
      </div>
    );
  }

  if (!attempt?.data) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 text-center">
        <AlertCircle className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
        <h2 className="mb-2 text-xl font-semibold">Result not found</h2>
        <p className="mb-6 text-muted-foreground">This attempt result could not be found.</p>
        <Button onClick={() => router.push('/trainee/assessments')}>Back to Assessments</Button>
      </div>
    );
  }

  const a = attempt.data;
  const isPassed = a.passed;
  const percentage = a.percentage ?? 0;
  const score = a.score ?? 0;
  const totalMarks = a.totalMarks ?? 0;

  return (
    <div className="min-h-screen bg-surface-subtle px-4 py-8">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Header */}
        <div className="space-y-2 text-center">
          <div className="flex items-center justify-center gap-2">
            <h1 className="text-3xl font-bold">{a.questionnaire?.title || 'Assessment Result'}</h1>
            <Badge variant={a.status === 'auto_submitted' ? 'warning' : 'default'}>
              {a.status === 'auto_submitted' ? 'Auto-submitted' : a.status}
            </Badge>
          </div>
          <p className="text-muted-foreground">
            {a.questionnaire?.course?.title || 'Course'} · Completed{' '}
            {a.submittedAt
              ? formatDistanceToNow(new Date(a.submittedAt), { addSuffix: true })
              : 'recently'}
          </p>
        </div>

        {/* Score Summary */}
        <Card className={`${isPassed ? 'ring-2 ring-success' : 'ring-2 ring-danger'}`}>
          <CardContent className="p-8">
            <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-3">
              <div className="text-center">
                <div className="mb-2 text-5xl font-bold text-primary">{percentage.toFixed(1)}%</div>
                <div className="text-sm text-muted-foreground">
                  {isPassed ? 'Passed' : 'Failed'} · {isPassed ? 'Congratulations!' : 'Keep trying'}
                </div>
              </div>
              <div className="mx-4 my-4 border-x border-border md:mx-8 md:my-0" />
              <div className="text-center">
                <div className="mb-1 text-3xl font-bold text-muted-foreground">
                  {score} / {totalMarks}
                </div>
                <div className="text-sm text-muted-foreground">Score / Total Marks</div>
              </div>
              <div className="text-center">
                <div className="mb-1 text-3xl font-bold text-muted-foreground">
                  {a.attemptNo || 1}
                </div>
                <div className="text-sm text-muted-foreground">Attempt Number</div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Question Breakdown */}
        {a.answers && a.answers.length > 0 && (
          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle className="flex items-center justify-between">
                Question Breakdown
                <Badge variant="outline">{a.answers.length} questions</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {a.answers.map((ans, idx) => {
                  const question = a.questionnaire?.questions?.find(q => q._id === ans.question);
                  if (!question) return null;

                  const isCorrect = ans.isCorrect;
                  const correctIds = question.correctOptionIds || [];

                  return (
                    <div key={question._id} className="rounded-lg border border-border p-4">
                      <div className="mb-3 flex items-start justify-between gap-4">
                        <div className="flex-1">
                          <div className="mb-1 flex items-center gap-2">
                            <span className="text-lg font-medium">Q{idx + 1}</span>
                            <Badge variant={isCorrect ? 'success' : 'danger'}>
                              {isCorrect ? 'Correct' : 'Incorrect'}
                            </Badge>
                            <span className="text-sm text-muted-foreground">
                              {question.marks || 1} mark{question.marks > 1 ? 's' : ''}
                              {ans.marksAwarded < 0 && ` (negative: ${Math.abs(ans.marksAwarded)})`}
                            </span>
                          </div>
                          <p className="text-base">{question.text}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono font-semibold ${isCorrect ? 'text-success' : 'text-danger'}`}
                          >
                            {isCorrect
                              ? `+${ans.marksAwarded || question.marks}`
                              : `${ans.marksAwarded || 0}`}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {question.options.map(opt => {
                          const isSelected =
                            question.correctOptionIds?.length > 1
                              ? (ans.selectedOptionIds || []).includes(opt.id)
                              : (ans.selectedOptionIds || [])[0] === opt.id;
                          const isCorrectOption = correctIds.includes(opt.id);

                          return (
                            <label
                              key={opt.id}
                              className={`flex items-center gap-3 rounded-lg border p-3 transition-colors ${
                                isCorrectOption
                                  ? 'border-success bg-success/5'
                                  : isSelected && !isCorrectOption
                                    ? 'border-danger bg-danger/5'
                                    : 'border-border hover:bg-surface-subtle'
                              }`}
                            >
                              <input
                                type={question.correctOptionIds?.length > 1 ? 'checkbox' : 'radio'}
                                checked={isSelected || isCorrectOption}
                                disabled
                                readOnly
                                className="h-4 w-4 text-primary"
                              />
                              <span className="flex-1">{opt.text}</span>
                              {isCorrectOption && <CheckCircle2 className="h-5 w-5 text-success" />}
                              {isSelected && !isCorrectOption && (
                                <XCircle className="h-5 w-5 text-danger" />
                              )}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Actions */}
        <div className="flex flex-col justify-center gap-3 pt-4 sm:flex-row">
          <Button
            variant="outline"
            onClick={() => router.push('/trainee/assessments')}
            className="min-h-[44px]"
          >
            <ArrowLeft className="mr-1 h-4 w-4" aria-hidden="true" />
            Back to Assessments
          </Button>
          <Button onClick={() => router.push('/trainee/results')} className="min-h-[44px]">
            View All Results
          </Button>
        </div>
      </div>
    </div>
  );
}

export default ResultPage;
