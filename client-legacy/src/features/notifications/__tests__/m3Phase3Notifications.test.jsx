import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';

vi.unmock('axios');

const { server } = await import('../../../mocks/server.js');
const { mockDb } = await import('../../../mocks/data.js');
const { ToastProvider } = await import('../../../components/index.js');
const { DashboardLayout } = await import('../../../layouts/index.js');
const { default: authReducer } = await import('../../auth/authSlice.js');
const { default: uiReducer } = await import('../../ui/uiSlice.js');
const { AccountSettingsPage } = await import('../../auth/index.js');
const { NotificationsPage, notificationsApi } = await import('../index.js');

function ShellTestHarness({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { data } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => notificationsApi.list({ unread: true, page: 1, limit: 1 }),
  });
  const unreadNotifications = data?.meta?.unreadCount ?? data?.meta?.total ?? 0;

  return (
    <DashboardLayout
      user={{ name: 'Anita Sharma', role: 'trainee' }}
      unreadNotifications={unreadNotifications}
      currentPath={location.pathname}
      onNavigate={href => navigate(href)}
      onLogout={() => {}}
    >
      {children}
    </DashboardLayout>
  );
}

function renderNotifications(initialEntries = ['/notifications']) {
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
        <ToastProvider>
          <MemoryRouter initialEntries={initialEntries}>
            <Routes>
              <Route
                path="/trainee/dashboard"
                element={
                  <ShellTestHarness>
                    <div>Trainee Dashboard Target</div>
                  </ShellTestHarness>
                }
              />
              <Route
                path="/notifications"
                element={
                  <ShellTestHarness>
                    <NotificationsPage />
                  </ShellTestHarness>
                }
              />
              <Route
                path="/settings"
                element={
                  <ShellTestHarness>
                    <AccountSettingsPage />
                  </ShellTestHarness>
                }
              />
              <Route path="/profile" element={<div>Profile Route Target</div>} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    </Provider>
  );
}

describe('M3 Phase 3 Notifications Page & Unread Bell Integration', () => {
  const initialReadStates = mockDb.notifications.map(n => n.readAt);

  beforeAll(() => {
    server.listen({ onUnhandledRequest: 'error' });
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
    renderNotifications(['/notifications']);

    expect(await screen.findByText('Account approved')).toBeInTheDocument();
    expect(screen.getByText('Upcoming assessment deadline')).toBeInTheDocument();
    expect(screen.getByText('1 unread')).toBeInTheDocument();

    // Filter to unread only
    await user.click(screen.getByRole('button', { name: 'Unread' }));
    await waitFor(() => {
      expect(screen.queryByText('Upcoming assessment deadline')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Account approved')).toBeInTheDocument();

    // Mark single unread notification read
    await user.click(screen.getByRole('button', { name: /Mark read/i }));
    await waitFor(() => {
      expect(screen.getByText('0 unread')).toBeInTheDocument();
      expect(screen.getByText('No unread notifications')).toBeInTheDocument();
    });
  });

  test('DashboardLayout header bell shows unread count, navigates to /notifications, and Mark all read clears badge', async () => {
    const user = userEvent.setup();
    renderNotifications(['/trainee/dashboard']);

    expect(await screen.findByText('Trainee Dashboard Target')).toBeInTheDocument();
    const bellLink = await screen.findByRole('link', { name: /Notifications, 1 unread/i });
    await user.click(bellLink);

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

  test('AccountSettingsPage shows identity, session window, profile link, and updates password', async () => {
    const user = userEvent.setup();
    renderNotifications(['/settings']);

    expect(await screen.findByRole('heading', { name: 'Account settings' })).toBeInTheDocument();
    expect(screen.getByText('anita@org.in')).toBeInTheDocument();
    expect(screen.getByText(/15 min token window/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Edit Profile/i })).toHaveAttribute('href', '/profile');

    await user.type(screen.getByLabelText(/Current password/i), 'Password1!');
    await user.type(screen.getByLabelText(/^New password/i), 'NewPass123!');
    await user.type(screen.getByLabelText(/Confirm new password/i), 'NewPass123!');
    await user.click(screen.getByRole('button', { name: /Update password/i }));

    expect(await screen.findByText(/Password updated/i)).toBeInTheDocument();
  });
});
