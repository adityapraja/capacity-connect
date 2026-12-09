import { ParticipationPage, TraineeResultsPage } from '@/features/trainer-monitoring';

export const metadata = {
  title: 'Monitor Assessment',
};

export default function QuestionnaireMonitorPage() {
  return (
    <div className="space-y-6">
      <ParticipationPage />
      <TraineeResultsPage />
    </div>
  );
}
