import { Suspense } from 'react';
import { PendingApprovalPage } from '@/features/auth/PendingApprovalPage';

export const metadata = {
  title: 'Pending Approval',
  description: 'Your Capacity Connect registration is awaiting administrator approval.',
};

export default function PendingApprovalRoute() {
  return (
    <Suspense
      fallback={<div className="mx-auto max-w-md py-10 text-sm text-ink-muted">Loading…</div>}
    >
      <PendingApprovalPage />
    </Suspense>
  );
}
