import { SkeletonCard } from '@/components';

export default function PublicLoading() {
  return (
    <div role="status" aria-live="polite" className="mx-auto max-w-5xl space-y-4 py-8">
      <SkeletonCard />
      <SkeletonCard />
    </div>
  );
}
