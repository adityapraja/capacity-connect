import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@/components';
import authReducer from '@/store/authSlice';
import uiReducer from '@/store/uiSlice';
import { server } from '@/mocks/server';
import { AdminDashboardPage } from '../index';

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

describe('Phase M7 Admin Analytics Dashboard', () => {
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
    renderWithApp(<AdminDashboardPage />, {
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
});
