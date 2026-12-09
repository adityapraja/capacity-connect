'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useSelector } from 'react-redux';
import { getDashboardPathForRole } from '@/lib/redirect';
import { selectAuth } from '@/store/authSlice';

export default function RoleGuard({ children, roles = [] }) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, user, isBootstrapping } = useSelector(selectAuth);

  const authorized =
    isAuthenticated && (!roles.length || (user?.role && roles.includes(user.role)));

  useEffect(() => {
    if (isBootstrapping) return;
    if (!isAuthenticated) {
      const nextParam = pathname ? `?next=${encodeURIComponent(pathname)}` : '';
      router.replace(`/login${nextParam}`);
      return;
    }
    if (roles.length && !roles.includes(user?.role)) {
      router.replace(getDashboardPathForRole(user?.role));
    }
  }, [isBootstrapping, isAuthenticated, user?.role, roles, pathname, router]);

  if (isBootstrapping || !authorized) {
    return (
      <div role="status" aria-live="polite" className="mx-auto max-w-4xl space-y-4 p-6">
        <div className="h-32 animate-pulse rounded-card border border-surface-border bg-surface p-6" />
        <div className="h-48 animate-pulse rounded-card border border-surface-border bg-surface p-6" />
      </div>
    );
  }

  return children;
}
