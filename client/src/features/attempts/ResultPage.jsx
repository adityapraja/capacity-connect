import { useNavigate, useParams } from 'react-router-dom';
import { useAttempt } from './attempts.hooks.js';
import { Card, CardContent, CardHeader, CardTitle, Badge, Button } from '../../components/index.js';
import { formatDistanceToNow } from 'date-fns';
import { AlertCircle, XCircle, CheckCircle2, ArrowLeft } from 'lucide-react';

function ResultPage() {
  const { id: attemptId } = useParams();
  const navigate = useNavigate();

  const { data: attempt, isLoading, error, refetch } = useAttempt(attemptId);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12 text-center">
        <AlertCircle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
        <h2 className="text-xl font-semibold mb-2">Failed to load result</h2>
        <p className="text-muted-foreground mb-6">Please try again later.</p>
        <Button onClick={refetch} variant="outline">
          Retry
        </Button>
      </div>
    );
  }

  if (!attempt?.data) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12 text-center">
        <AlertCircle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
        <h2 className="text-xl font-semibold mb-2">Result not found</h2>
        <p className="text-muted-foreground mb-6">This attempt result could not be found.</p>
        <Button onClick={() => navigate('/trainee/assessments')}>Back to Assessments</Button>
      </div>
    );
  }

  const a = attempt.data;
  const isPassed = a.passed;
  const percentage = a.percentage ?? 0;
  const score = a.score ?? 0;
  const totalMarks = a.totalMarks ?? 0;

  return (
    <div className="min-h-screen bg-surface-subtle py-8 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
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
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
              <div className="text-center">
                <div className="text-5xl font-bold text-primary mb-2">{percentage.toFixed(1)}%</div>
                <div className="text-sm text-muted-foreground">
                  {isPassed ? 'Passed' : 'Failed'} · {isPassed ? 'Congratulations!' : 'Keep trying'}
                </div>
              </div>
              <div className="border-x border-border mx-4 my-4 md:mx-8 md:my-0" />
              <div className="text-center">
                <div className="text-3xl font-bold text-muted-foreground mb-1">
                  {score} / {totalMarks}
                </div>
                <div className="text-sm text-muted-foreground">Score / Total Marks</div>
              </div>
              <div className="text-center">
                <div className="text-3xl font-bold text-muted-foreground mb-1">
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
                    <div key={question._id} className="border border-border rounded-lg p-4">
                      <div className="flex items-start justify-between gap-4 mb-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-medium text-lg">Q{idx + 1}</span>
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
                              className={`flex items-center gap-3 p-3 rounded-lg border transition-colors ${
                                isCorrectOption
                                  ? 'bg-success/5 border-success'
                                  : isSelected && !isCorrectOption
                                    ? 'bg-danger/5 border-danger'
                                    : 'border-border hover:bg-surface-subtle'
                              }`}
                            >
                              <input
                                type={question.correctOptionIds?.length > 1 ? 'checkbox' : 'radio'}
                                checked={isSelected || isCorrectOption}
                                disabled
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
        <div className="flex flex-col sm:flex-row justify-center gap-3 pt-4">
          <Button
            variant="outline"
            onClick={() => navigate('/trainee/assessments')}
            className="min-h-[44px]"
          >
            <ArrowLeft className="h-4 w-4 mr-1" aria-hidden="true" />
            Back to Assessments
          </Button>
          <Button onClick={() => navigate('/trainee/results')} className="min-h-[44px]">
            View All Results
          </Button>
        </div>
      </div>
    </div>
  );
}

export { ResultPage };
