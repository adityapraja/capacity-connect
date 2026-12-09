import { Suspense } from 'react';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';

export const metadata = {
  title: 'Reset Password',
  description: 'Set a new password for your Capacity Connect account.',
};

export default function ResetPasswordRoute() {
  return (
    <Suspense
      fallback={<div className="mx-auto max-w-md py-6 text-sm text-ink-muted">Loading…</div>}
    >
      <ResetPasswordPage />
    </Suspense>
  );
}
