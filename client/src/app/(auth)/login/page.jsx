import { Suspense } from 'react';
import { LoginPage } from '@/features/auth/LoginPage';

export const metadata = {
  title: 'Sign in',
  description: 'Sign in to Capacity Connect to access courses, assessments, and certificates.',
};

export default function LoginRoute() {
  return (
    <Suspense
      fallback={<div className="mx-auto max-w-md py-6 text-sm text-ink-muted">Loading…</div>}
    >
      <LoginPage />
    </Suspense>
  );
}
