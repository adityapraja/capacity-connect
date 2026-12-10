import { SkeletonCard } from '@/components';

export default function GlobalLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto max-w-5xl space-y-4 px-4 py-10 sm:px-6"
    >
      <SkeletonCard />
      <SkeletonCard />
    </div>
  );
}
