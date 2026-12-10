import { AssessmentList } from '@/features/attempts';

export const metadata = {
  title: 'My Assessments',
};

export default function TraineeAssessmentsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">My Assessments</h1>
        <p className="text-sm text-ink-muted">
          Launch open questionnaires and review your completed attempts
        </p>
      </div>
      <AssessmentList />
    </div>
  );
}
