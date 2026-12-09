import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@/components';
import authReducer from '@/store/authSlice';
import uiReducer from '@/store/uiSlice';
import { server } from '@/mocks/server';
import { AuditLogViewerPage } from '@/features/audit';
import { PendingApprovalsPage, UserManagementPage } from '../index';

const adminAuth = {
  isAuthenticated: true,
  accessToken: 'mock-access-token',
  user: { id: '665f00000000000000000001', name: 'Meera Admin', role: 'admin' },
  expiresIn: 900,
  isBootstrapping: false,
  sessionExpired: false,
};

function renderWithApp(ui, preloadedAuth = adminAuth) {
  const store = configureStore({
    reducer: { auth: authReducer, ui: uiReducer },
    ...(preloadedAuth ? { preloadedState: { auth: preloadedAuth } } : {}),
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

describe('Phase M7 Admin Users & Audit Logs', () => {
  beforeAll(() => {
    server.listen({ onUnhandledRequest: 'error' });
  });

  afterEach(() => {
    server.resetHandlers();
  });

  afterAll(() => {
    server.close();
  });

  test('PendingApprovalsPage renders queue and approves a pending user', async () => {
    const user = userEvent.setup();
    renderWithApp(<PendingApprovalsPage />);

    expect(await screen.findByText('Pending User')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Approve' }));

    await waitFor(() => {
      expect(screen.queryByText('Pending User')).not.toBeInTheDocument();
    });
  });

  test('UserManagementPage filters users by role', async () => {
    const user = userEvent.setup();
    renderWithApp(<UserManagementPage />);

    expect(await screen.findByText('Anita Sharma')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Role'), 'trainer');

    await waitFor(() => {
      expect(screen.getByText('Rahul Verma')).toBeInTheDocument();
      expect(screen.queryByText('Anita Sharma')).not.toBeInTheDocument();
    });
  });

  test('AuditLogViewerPage renders audit entries and filters', async () => {
    renderWithApp(<AuditLogViewerPage />);

    expect(await screen.findByText('Audit Logs')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/e\.g\. announcement\.create/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Entity type/i)).toBeInTheDocument();
  });
});
