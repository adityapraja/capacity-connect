import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@/components';
import authReducer from '@/store/authSlice';
import uiReducer from '@/store/uiSlice';
import { server } from '@/mocks/server';
import { mockRouter, mockUseSearchParams } from '@/test/setup';
import {
  ForgotPasswordPage,
  LoginPage,
  PendingApprovalPage,
  ResetPasswordPage,
  SignupPage,
} from '../index.js';

function renderWithApp(ui, preloadedAuth) {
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
          <ToastProvider>{ui}</ToastProvider>
        </QueryClientProvider>
      </Provider>
    ),
  };
}

describe('Phase M5 Auth Screens', () => {
  beforeAll(() => {
    server.listen({ onUnhandledRequest: 'error' });
  });

  beforeEach(() => {
    mockRouter.replace.mockClear();
    mockRouter.push.mockClear();
    mockUseSearchParams.mockImplementation(() => new URLSearchParams());
  });

  afterEach(() => {
    server.resetHandlers();
  });

  afterAll(() => {
    server.close();
  });

  test('Signup submits registration and redirects to pending-approval with email query', async () => {
    const user = userEvent.setup();
    renderWithApp(<SignupPage />);

    await user.type(screen.getByLabelText(/Full name/i), 'New Learner');
    await user.type(screen.getByLabelText(/Email/i), 'newlearner@org.in');
    await user.type(screen.getByLabelText(/Organization/i), 'Field Ops');
    await user.selectOptions(screen.getByLabelText(/Requested role/i), 'trainer');
    await user.type(screen.getByLabelText(/Password/i), 'Password1!');
    await user.click(screen.getByRole('button', { name: /Submit registration/i }));

    await waitFor(() => {
      expect(mockRouter.replace).toHaveBeenCalledWith(
        '/pending-approval?email=newlearner%40org.in'
      );
    });

    cleanup();
    mockUseSearchParams.mockImplementation(() => new URLSearchParams('email=newlearner%40org.in'));
    renderWithApp(<PendingApprovalPage />);
    expect(screen.getByText(/Registration received/i)).toBeInTheDocument();
    expect(screen.getByText(/newlearner@org.in/i)).toBeInTheDocument();
  });

  test('Login shows ACCOUNT_PENDING alert for pending user and redirects approved user by role', async () => {
    const user = userEvent.setup();
    const { store } = renderWithApp(<LoginPage />);

    await user.type(screen.getByLabelText(/Email/i), 'pending@org.in');
    await user.type(screen.getByLabelText(/Password/i), 'Password1!');
    await user.click(screen.getByRole('button', { name: /Sign in/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/awaiting approval/i);
    expect(store.getState().auth.isAuthenticated).toBe(false);

    await user.clear(screen.getByLabelText(/Email/i));
    await user.type(screen.getByLabelText(/Email/i), 'anita@org.in');
    await user.click(screen.getByRole('button', { name: /Sign in/i }));

    await waitFor(() => {
      expect(mockRouter.replace).toHaveBeenCalledWith('/trainee/dashboard');
    });
    expect(store.getState().auth.isAuthenticated).toBe(true);
    expect(store.getState().auth.accessToken).toBe('mock-access-token');
  });

  test('Login enforces open-redirect safety on next search param', async () => {
    const user = userEvent.setup();
    mockUseSearchParams.mockImplementation(() => new URLSearchParams('next=//evil.example.com'));
    renderWithApp(<LoginPage />);

    await user.type(screen.getByLabelText(/Email/i), 'anita@org.in');
    await user.type(screen.getByLabelText(/Password/i), 'Password1!');
    await user.click(screen.getByRole('button', { name: /Sign in/i }));

    await waitFor(() => {
      expect(mockRouter.replace).toHaveBeenCalledWith('/trainee/dashboard');
    });

    cleanup();
    mockRouter.replace.mockClear();
    mockUseSearchParams.mockImplementation(() => new URLSearchParams('next=/trainee/learning'));
    renderWithApp(<LoginPage />);

    await user.type(screen.getByLabelText(/Email/i), 'anita@org.in');
    await user.type(screen.getByLabelText(/Password/i), 'Password1!');
    await user.click(screen.getByRole('button', { name: /Sign in/i }));

    await waitFor(() => {
      expect(mockRouter.replace).toHaveBeenCalledWith('/trainee/learning');
    });
  });

  test('Forgot and reset password pages submit cleanly', async () => {
    const user = userEvent.setup();
    renderWithApp(<ForgotPasswordPage />);

    await user.type(screen.getByLabelText(/Email/i), 'anita@org.in');
    await user.click(screen.getByRole('button', { name: /Send reset link/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/reset link has been sent/i);

    cleanup();
    mockUseSearchParams.mockImplementation(() => new URLSearchParams('token=abc123'));
    renderWithApp(<ResetPasswordPage />);
    await user.type(screen.getByLabelText(/New password/i), 'Password2!');
    await user.click(screen.getByRole('button', { name: /Reset password/i }));
    await waitFor(() => {
      expect(mockRouter.replace).toHaveBeenCalledWith('/login');
    });
  });
});
