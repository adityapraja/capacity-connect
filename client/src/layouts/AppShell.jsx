'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDispatch, useSelector } from 'react-redux';
import { authApi } from '@/features/auth/api';
import { notificationsApi } from '@/features/notifications/api';
import { clearAuth, selectAuth } from '@/store/authSlice';
import DashboardLayout from './DashboardLayout';
import PublicLayout from './PublicLayout';

const STRICT_PUBLIC_PATHS = [
  '/',
  '/login',
  '/signup',
  '/pending-approval',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
];

export function AppShell({ children, forcePublic = false }) {
  const dispatch = useDispatch();
  const router = useRouter();
  const pathname = usePathname() || '/';
  const queryClient = useQueryClient();
  const { isAuthenticated, user } = useSelector(selectAuth);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const { data: unreadData } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => notificationsApi.list({ unread: true, page: 1, limit: 1 }),
    enabled: Boolean(mounted && isAuthenticated),
    refetchInterval: 60000,
  });
  const unreadNotifications = unreadData?.meta?.unreadCount ?? unreadData?.meta?.total ?? 0;

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear client state regardless of server logout errors.
    }
    queryClient.removeQueries({ queryKey: ['notifications'] });
    dispatch(clearAuth());
    router.replace('/login');
  };

  const isPublicOnlyPath =
    forcePublic ||
    STRICT_PUBLIC_PATHS.includes(pathname) ||
    pathname.startsWith('/certificates/verify');

  if (mounted && isAuthenticated && !isPublicOnlyPath) {
    return (
      <DashboardLayout
        user={user}
        unreadNotifications={unreadNotifications}
        currentPath={pathname}
        onLogout={handleLogout}
      >
        {children}
      </DashboardLayout>
    );
  }

  return <PublicLayout currentPath={pathname}>{children}</PublicLayout>;
}

export default AppShell;
