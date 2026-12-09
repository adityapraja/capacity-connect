import { Suspense } from 'react';
import { VerifyEmailPage } from '@/features/auth/VerifyEmailPage';

export const metadata = {
  title: 'Verify Email',
  description: 'Verify your Capacity Connect account email address.',
};

export default function VerifyEmailRoute() {
  return (
    <Suspense
      fallback={<div className="mx-auto max-w-md py-6 text-sm text-ink-muted">Loading…</div>}
    >
      <VerifyEmailPage />
    </Suspense>
  );
}
