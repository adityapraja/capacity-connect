import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.unmock('axios');

const { server } = await import('../../../mocks/server.js');
const { ToastProvider } = await import('../../../components/index.js');
const { default: authReducer } = await import('../../auth/authSlice.js');
const { default: uiReducer } = await import('../../ui/uiSlice.js');
const { AccountSettingsPage, VerifyEmailPage } = await import('../index.js');

function renderWithApp(initialEntries, preloadedAuth) {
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
        <ToastProvider>
          <MemoryRouter initialEntries={initialEntries}>
            <Routes>
              <Route path="/verify-email" element={<VerifyEmailPage />} />
              <Route path="/settings" element={<AccountSettingsPage />} />
              <Route path="/profile" element={<div>Profile Target</div>} />
              <Route path="/notifications" element={<div>Notifications Target</div>} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    </Provider>
  );
}

describe('M3 Phase 5 Email Verification & UX Polish', () => {
  beforeAll(() => {
    server.listen({ onUnhandledRequest: 'error' });
  });

  afterEach(() => {
    server.resetHandlers();
  });

  afterAll(() => {
    server.close();
  });

  test('VerifyEmailPage auto-verifies query token and handles invalid manual token submission', async () => {
    renderWithApp(['/verify-email?token=valid-token-123']);
    expect(await screen.findByText(/Your email address is now verified/i)).toBeInTheDocument();

    cleanup();
    const user = userEvent.setup();
    renderWithApp(['/verify-email']);
    await user.type(screen.getByLabelText(/Verification token/i), 'invalid-token');
    await user.click(screen.getByRole('button', { name: /Verify email/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Invalid or expired email verification token/i
    );
  });

  test('AccountSettingsPage shows unverified badge and resends verification email, or verified badge when verified', async () => {
    const user = userEvent.setup();
    renderWithApp(['/settings'], {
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
    renderWithApp(['/settings'], {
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
