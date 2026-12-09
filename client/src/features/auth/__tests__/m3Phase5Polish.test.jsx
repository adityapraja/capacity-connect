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
import { mockUseSearchParams } from '@/test/setup';
import { AccountSettingsPage, VerifyEmailPage } from '../index.js';

function renderWithApp(ui, preloadedAuth) {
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

describe('Phase M5 Email Verification & Account Settings', () => {
  beforeAll(() => {
    server.listen({ onUnhandledRequest: 'error' });
  });

  beforeEach(() => {
    mockUseSearchParams.mockImplementation(() => new URLSearchParams());
  });

  afterEach(() => {
    server.resetHandlers();
  });

  afterAll(() => {
    server.close();
  });

  test('VerifyEmailPage auto-verifies query token and handles invalid manual token submission', async () => {
    mockUseSearchParams.mockImplementation(() => new URLSearchParams('token=valid-token-123'));
    renderWithApp(<VerifyEmailPage />);
    expect(await screen.findByText(/Your email address is now verified/i)).toBeInTheDocument();

    cleanup();
    const user = userEvent.setup();
    mockUseSearchParams.mockImplementation(() => new URLSearchParams());
    renderWithApp(<VerifyEmailPage />);
    await user.type(screen.getByLabelText(/Verification token/i), 'invalid-token');
    await user.click(screen.getByRole('button', { name: /Verify email/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Invalid or expired email verification token/i
    );
  });

  test('AccountSettingsPage shows unverified badge and resends verification email, or verified badge when verified', async () => {
    const user = userEvent.setup();
    renderWithApp(<AccountSettingsPage />, {
      isAuthenticated: true,
      accessToken: 'mock-access-token',
      user: {
        id: '665f00000000000000000002',
        name: 'Anita Sharma',
        email: 'anita@org.in',
        role: 'trainee',
        status: 'approved',
        emailVerified: false,
      },
      expiresIn: 900,
      isBootstrapping: false,
      sessionExpired: false,
    });

    expect(screen.getByText('Email unverified')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Resend verification email/i }));
    expect(await screen.findByText(/Verification link sent/i)).toBeInTheDocument();

    cleanup();
    renderWithApp(<AccountSettingsPage />, {
      isAuthenticated: true,
      accessToken: 'mock-access-token',
      user: {
        id: '665f00000000000000000001',
        name: 'Meera Admin',
        email: 'admin@capacity-connect.local',
        role: 'admin',
        status: 'approved',
        emailVerified: true,
      },
      expiresIn: 900,
      isBootstrapping: false,
      sessionExpired: false,
    });

    await waitFor(() => {
      expect(screen.getByText('Email verified')).toBeInTheDocument();
    });
  });
});
