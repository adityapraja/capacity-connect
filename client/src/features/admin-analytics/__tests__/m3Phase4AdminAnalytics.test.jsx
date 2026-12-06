import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';

vi.unmock('axios');

const { server } = await import('../../../mocks/server.js');
const { ToastProvider } = await import('../../../components/index.js');
const { default: authReducer } = await import('../../auth/authSlice.js');
const { default: uiReducer } = await import('../../ui/uiSlice.js');
const { LoginPage, SignupPage } = await import('../../auth/index.js');
const { AdminDashboardPage } = await import('../index.js');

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
              <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
              <Route path="/signup" element={<SignupPage />} />
              <Route path="/login" element={<LoginPage />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    </Provider>
  );
}

describe('M3 Phase 4 Admin Analytics Dashboard & Auth UX Hardening', () => {
  const origCreateObjectURL = URL.createObjectURL;
  const origRevokeObjectURL = URL.revokeObjectURL;

  beforeAll(() => {
    server.listen({ onUnhandledRequest: 'error' });
    URL.createObjectURL = vi.fn(() => 'blob:mock-report');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    server.resetHandlers();
    vi.clearAllMocks();
  });

  afterAll(() => {
    URL.createObjectURL = origCreateObjectURL;
    URL.revokeObjectURL = origRevokeObjectURL;
    server.close();
  });

  test('AdminDashboardPage renders KPI cards, charts, feedback summary, filters, and CSV/PDF exports', async () => {
    const user = userEvent.setup();
    renderWithApp(['/admin/dashboard'], {
      isAuthenticated: true,
      accessToken: 'mock-access-token',
      user: { id: '665f00000000000000000001', name: 'Meera Admin', role: 'admin' },
      expiresIn: 900,
      isBootstrapping: false,
      sessionExpired: false,
    });

    expect(await screen.findByText('857')).toBeInTheDocument();
    expect(screen.getByText('3120')).toBeInTheDocument();
    expect(screen.getByText('540')).toBeInTheDocument();
    expect(screen.getByText('Enrollment & completion trends')).toBeInTheDocument();
    expect(screen.getByText('Certifications issued')).toBeInTheDocument();
    expect(screen.getByText('Assessment performance by subject')).toBeInTheDocument();
    expect(screen.getByText('Course participation')).toBeInTheDocument();
    expect(await screen.findByText('4.6 / 5')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/Group by/i), 'month');
    await user.selectOptions(screen.getByLabelText(/Report type/i), 'users');
    await user.click(screen.getByRole('button', { name: /Export CSV/i }));

    expect(await screen.findByText(/Exported users as CSV/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Export PDF/i }));
    expect(await screen.findByText(/Exported users as PDF/i)).toBeInTheDocument();
    expect(URL.createObjectURL).toHaveBeenCalledTimes(2);
  });

  test('SignupPage renders interactive password strength meter and LoginPage shows lockout retry details', async () => {
    const user = userEvent.setup();
    renderWithApp(['/signup']);

    const signupPasswordInput = screen.getByLabelText(/^Password/i);
    await user.type(signupPasswordInput, 'abc');
    const meter = await screen.findByRole('progressbar', { name: /Password strength/i });
    expect(meter).toHaveAttribute('aria-valuenow', '20');
    expect(screen.getByText('Weak')).toBeInTheDocument();

    await user.clear(signupPasswordInput);
    await user.type(signupPasswordInput, 'StrongPass1!');
    await waitFor(() => {
      expect(screen.getByText('Strong')).toBeInTheDocument();
    });
    expect(screen.getByRole('progressbar', { name: /Password strength/i })).toHaveAttribute(
      'aria-valuenow',
      '100'
    );

    cleanup();

    server.use(
      http.post('*/api/v1/auth/login', () =>
        HttpResponse.json(
          {
            success: false,
            error: {
              code: 'RATE_LIMITED',
              message: 'Too many failed login attempts. Please try again later.',
              details: { retryAfterSeconds: 180 },
            },
          },
          { status: 429 }
        )
      )
    );

    renderWithApp(['/login']);
    await user.type(screen.getByLabelText(/Email/i), 'lock@org.in');
    await user.type(screen.getByLabelText(/Password/i), 'Password1!');
    await user.click(screen.getByRole('button', { name: /Sign in/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Retry in about 3 minutes/i);
  });
});
