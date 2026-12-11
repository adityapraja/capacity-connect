import { SkeletonCard } from '@/components';

export default function CoursesLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto grid max-w-7xl grid-cols-1 gap-5 py-6 md:grid-cols-2 lg:grid-cols-3"
    >
      <SkeletonCard />
      <SkeletonCard />
      <SkeletonCard />
    </div>
  );
}
