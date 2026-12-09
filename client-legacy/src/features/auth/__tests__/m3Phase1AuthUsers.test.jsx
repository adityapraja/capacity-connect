import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.unmock('axios');

const { server } = await import('../../../mocks/server.js');
const { ToastProvider } = await import('../../../components/index.js');
const { default: authReducer } = await import('../authSlice.js');
const { default: uiReducer } = await import('../../ui/uiSlice.js');
const { LoginPage, SignupPage, PendingApprovalPage, ForgotPasswordPage, ResetPasswordPage } =
  await import('../index.js');
const { PendingApprovalsPage, UserManagementPage } = await import('../../admin-users/index.js');

function renderWithApp(initialEntries = ['/login'], preloadedAuth = undefined) {
  const store = configureStore({
    reducer: { auth: authReducer, ui: uiReducer },
    ...(preloadedAuth ? { preloadedState: { auth: preloadedAuth } } : {}),
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return {
    store,
    ...render(
      <Provider store={store}>
        <QueryClientProvider client={queryClient}>
          <ToastProvider>
            <MemoryRouter initialEntries={initialEntries}>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/signup" element={<SignupPage />} />
                <Route path="/pending-approval" element={<PendingApprovalPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/trainee/dashboard" element={<div>Trainee Dashboard View</div>} />
                <Route path="/admin/dashboard" element={<div>Admin Dashboard View</div>} />
                <Route path="/admin/users" element={<UserManagementPage />} />
                <Route path="/admin/users/pending" element={<PendingApprovalsPage />} />
              </Routes>
            </MemoryRouter>
          </ToastProvider>
        </QueryClientProvider>
      </Provider>
    ),
  };
}

describe('M3 Phase 1 Auth & Admin Users Frontend', () => {
  beforeAll(() => {
    server.listen({ onUnhandledRequest: 'error' });
  });

  afterEach(() => {
    server.resetHandlers();
  });

  afterAll(() => {
    server.close();
  });

  test('Signup submits registration and navigates to pending approval page', async () => {
    const user = userEvent.setup();
    renderWithApp(['/signup']);

    await user.type(screen.getByLabelText(/Full name/i), 'New Learner');
    await user.type(screen.getByLabelText(/Email/i), 'newlearner@org.in');
    await user.type(screen.getByLabelText(/Organization/i), 'Field Ops');
    await user.selectOptions(screen.getByLabelText(/Requested role/i), 'trainer');
    await user.type(screen.getByLabelText(/Password/i), 'Password1!');
    await user.click(screen.getByRole('button', { name: /Submit registration/i }));

    expect(await screen.findByText(/Registration received/i)).toBeInTheDocument();
    expect(screen.getByText(/newlearner@org.in/i)).toBeInTheDocument();
  });

  test('Login shows ACCOUNT_PENDING alert for pending user and redirects approved user by role', async () => {
    const user = userEvent.setup();
    const { store } = renderWithApp(['/login']);

    await user.type(screen.getByLabelText(/Email/i), 'pending@org.in');
    await user.type(screen.getByLabelText(/Password/i), 'Password1!');
    await user.click(screen.getByRole('button', { name: /Sign in/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/awaiting approval/i);
    expect(store.getState().auth.isAuthenticated).toBe(false);

    await user.clear(screen.getByLabelText(/Email/i));
    await user.type(screen.getByLabelText(/Email/i), 'anita@org.in');
    await user.click(screen.getByRole('button', { name: /Sign in/i }));

    expect(await screen.findByText('Trainee Dashboard View')).toBeInTheDocument();
    expect(store.getState().auth.isAuthenticated).toBe(true);
    expect(store.getState().auth.accessToken).toBe('mock-access-token');
  });

  test('Forgot and reset password pages submit cleanly', async () => {
    const user = userEvent.setup();
    renderWithApp(['/forgot-password']);

    await user.type(screen.getByLabelText(/Email/i), 'anita@org.in');
    await user.click(screen.getByRole('button', { name: /Send reset link/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/reset link has been sent/i);

    renderWithApp(['/reset-password?token=abc123']);
    await user.type(screen.getByLabelText(/New password/i), 'Password2!');
    await user.click(screen.getByRole('button', { name: /Reset password/i }));
    expect(await screen.findByText(/Sign in to Capacity Connect/i)).toBeInTheDocument();
  });

  test('PendingApprovalsPage renders queue and approves a pending user', async () => {
    const user = userEvent.setup();
    renderWithApp(['/admin/users/pending'], {
      isAuthenticated: true,
      accessToken: 'mock-access-token',
      user: { id: '665f00000000000000000001', name: 'Meera Admin', role: 'admin' },
      expiresIn: 900,
      isBootstrapping: false,
    });

    expect(await screen.findByText('Pending User')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Approve' }));

    await waitFor(() => {
      expect(screen.queryByText('Pending User')).not.toBeInTheDocument();
    });
  });

  test('UserManagementPage filters users by role', async () => {
    const user = userEvent.setup();
    renderWithApp(['/admin/users'], {
      isAuthenticated: true,
      accessToken: 'mock-access-token',
      user: { id: '665f00000000000000000001', name: 'Meera Admin', role: 'admin' },
      expiresIn: 900,
      isBootstrapping: false,
    });

    expect(await screen.findByText('Anita Sharma')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Role'), 'trainer');

    await waitFor(() => {
      expect(screen.getByText('Rahul Verma')).toBeInTheDocument();
      expect(screen.queryByText('Anita Sharma')).not.toBeInTheDocument();
    });
  });
});
