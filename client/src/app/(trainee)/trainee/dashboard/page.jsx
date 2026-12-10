import { MyLearning } from '@/features/courses';

export const metadata = {
  title: 'My Learning Dashboard',
};

export default function TraineeDashboardPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">My Learning Dashboard</h1>
        <p className="text-sm text-ink-muted">
          Track your active courses, upcoming assessments, and earned certificates
        </p>
      </div>
      <MyLearning />
    </div>
  );
}
