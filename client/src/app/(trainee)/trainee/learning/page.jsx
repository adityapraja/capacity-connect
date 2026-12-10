import { MyLearning } from '@/features/courses';

export const metadata = {
  title: 'My Learning',
};

export default function TraineeLearningPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">My Learning</h1>
        <p className="text-sm text-ink-muted">
          Track progress across all enrolled courses and training modules
        </p>
      </div>
      <MyLearning />
    </div>
  );
}
