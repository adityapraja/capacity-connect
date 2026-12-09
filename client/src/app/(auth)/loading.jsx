import { SkeletonCard } from '@/components';

export default function AuthLoading() {
  return (
    <div role="status" aria-live="polite" className="mx-auto w-full max-w-md py-6">
      <SkeletonCard />
    </div>
  );
}
