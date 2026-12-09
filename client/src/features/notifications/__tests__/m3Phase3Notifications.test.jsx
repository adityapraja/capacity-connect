import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { ToastProvider } from '@/components';
import { DashboardLayout } from '@/layouts';
import authReducer from '@/store/authSlice';
import uiReducer from '@/store/uiSlice';
import { ChangePasswordPage } from '@/features/auth';
import { mockDb } from '@/mocks/data';
import { server } from '@/mocks/server';
import { mockRouter, mockUsePathname } from '@/test/setup';
import { NotificationsPage, notificationsApi } from '../index';

function ShellTestHarness({ children }) {
  const { data } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => notificationsApi.list({ unread: true, page: 1, limit: 1 }),
  });
  const unreadNotifications = data?.meta?.unreadCount ?? data?.meta?.total ?? 0;

  return (
    <DashboardLayout
      user={{ name: 'Anita Sharma', role: 'trainee' }}
      unreadNotifications={unreadNotifications}
      currentPath="/notifications"
      onNavigate={href => mockRouter.push(href)}
      onLogout={() => {}}
    >
      {children}
    </DashboardLayout>
  );
}

function renderNotifications(ui) {
  const store = configureStore({
    reducer: { auth: authReducer, ui: uiReducer },
    preloadedState: {
      auth: {
        isAuthenticated: true,
        accessToken: 'mock-access-token',
        user: {
          id: '665f00000000000000000002',
          name: 'Anita Sharma',
          email: 'anita@org.in',
          role: 'trainee',
          status: 'approved',
          organization: 'Dept of Training',
        },
        expiresIn: 900,
        isBootstrapping: false,
        sessionExpired: false,
      },
    },
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>{ui}</ToastProvider>
      </QueryClientProvider>
    </Provider>
  );
}

describe('Phase M6 Notifications Page & Unread Bell Integration', () => {
  const initialReadStates = mockDb.notifications.map(n => n.readAt);

  beforeAll(() => {
    server.listen({ onUnhandledRequest: 'error' });
  });

  beforeEach(() => {
    mockRouter.push.mockClear();
    mockUsePathname.mockImplementation(() => '/notifications');
  });

  afterEach(() => {
    server.resetHandlers();
    mockDb.notifications.forEach((n, idx) => {
      n.readAt = initialReadStates[idx];
    });
  });

  afterAll(() => {
    server.close();
  });

  test('NotificationsPage lists items, filters unread, and marks individual notifications read', async () => {
    const user = userEvent.setup();
    renderNotifications(<NotificationsPage />);

    expect(await screen.findByText('Account approved')).toBeInTheDocument();
    expect(screen.getByText('Upcoming assessment deadline')).toBeInTheDocument();
    expect(screen.getByText('1 unread')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Unread' }));
    await waitFor(() => {
      expect(screen.queryByText('Upcoming assessment deadline')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Account approved')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Mark read/i }));
    await waitFor(() => {
      expect(screen.getByText('0 unread')).toBeInTheDocument();
      expect(screen.getByText('No unread notifications')).toBeInTheDocument();
    });
  });

  test('DashboardLayout header bell shows unread count and Mark all read clears badge', async () => {
    const user = userEvent.setup();
    renderNotifications(
      <ShellTestHarness>
        <NotificationsPage />
      </ShellTestHarness>
    );

    const bellLink = await screen.findByRole('link', { name: /Notifications, 1 unread/i });
    expect(bellLink).toHaveAttribute('href', '/notifications');

    expect(await screen.findByRole('heading', { name: 'Notifications' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Mark all read/i }));

    await waitFor(() => {
      expect(screen.getByText('0 unread')).toBeInTheDocument();
      expect(
        screen.queryByRole('link', { name: /Notifications, \d+ unread/i })
      ).not.toBeInTheDocument();
    });
    expect(screen.getAllByRole('link', { name: 'Notifications' }).length).toBeGreaterThanOrEqual(1);
  });

  test('ChangePasswordPage shows identity, profile link, and updates password', async () => {
    const user = userEvent.setup();
    renderNotifications(<ChangePasswordPage />);

    expect(await screen.findByRole('heading', { name: 'Account settings' })).toBeInTheDocument();
    expect(screen.getByText('anita@org.in')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Edit Profile/i })).toHaveAttribute('href', '/profile');

    await user.type(screen.getByLabelText(/Current password/i), 'Password1!');
    await user.type(screen.getByLabelText(/^New password/i), 'NewPass123!');
    await user.type(screen.getByLabelText(/Confirm new password/i), 'NewPass123!');
    await user.click(screen.getByRole('button', { name: /Update password/i }));

    expect(await screen.findByText(/Password updated/i)).toBeInTheDocument();
  });
});
