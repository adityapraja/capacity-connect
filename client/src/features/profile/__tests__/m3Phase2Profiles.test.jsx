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
const { default: authReducer } = await import('../../auth/authSlice.js');
const { default: uiReducer } = await import('../../ui/uiSlice.js');
const { LoginPage } = await import('../../auth/index.js');
const { ProfileBuilderPage, PublicProfilePage } = await import('../index.js');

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
              <Route path="/login" element={<LoginPage />} />
              <Route path="/profile" element={<ProfileBuilderPage />} />
              <Route path="/profiles/:userId" element={<PublicProfilePage />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    </Provider>
  );
}

describe('M3 Phase 2 Profile Builder, Public Trainer Profile & Session Expiry UX', () => {
  beforeAll(() => {
    server.listen({ onUnhandledRequest: 'error' });
  });

  afterEach(() => {
    server.resetHandlers();
  });

  afterAll(() => {
    server.close();
  });

  test('ProfileBuilderPage displays completeness bar, saves overview, and adds a skill', async () => {
    const user = userEvent.setup();
    renderWithApp(['/profile'], {
      isAuthenticated: true,
      accessToken: 'mock-access-token',
      user: { id: '665f00000000000000000002', name: 'Anita Sharma', role: 'trainee' },
      expiresIn: 900,
      isBootstrapping: false,
      sessionExpired: false,
    });

    const bar = await screen.findByRole('progressbar', { name: /Profile completeness/i });
    expect(bar).toHaveAttribute('aria-valuenow', '80');

    const headlineInput = screen.getByLabelText(/Headline/i);
    await user.clear(headlineInput);
    await user.type(headlineInput, 'Lead Policy Analyst');
    await user.click(screen.getByRole('button', { name: /Save overview/i }));

    expect(await screen.findByText(/Profile saved/i)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Skills/i }));
    await user.type(screen.getByLabelText(/Skill name/i), 'Tableau');
    await user.click(screen.getByRole('button', { name: /Add skill/i }));

    await waitFor(() => {
      expect(screen.getByText('Tableau')).toBeInTheDocument();
    });
  });

  test('PublicProfilePage renders trainer details and teaching competencies', async () => {
    renderWithApp(['/profiles/665f00000000000000000003'], {
      isAuthenticated: true,
      accessToken: 'mock-access-token',
      user: { id: '665f00000000000000000002', name: 'Anita Sharma', role: 'trainee' },
      expiresIn: 900,
      isBootstrapping: false,
      sessionExpired: false,
    });

    expect(await screen.findByText('Rahul Verma')).toBeInTheDocument();
    expect(screen.getByText('Teaching Competencies')).toBeInTheDocument();
    expect(screen.getByText('Data Analytics')).toBeInTheDocument();
    expect(screen.getByText('Verified')).toBeInTheDocument();
  });

  test('LoginPage shows session expired message when sessionExpired flag is set', () => {
    renderWithApp(['/login'], {
      isAuthenticated: false,
      accessToken: null,
      user: null,
      expiresIn: 0,
      isBootstrapping: false,
      sessionExpired: true,
    });

    expect(screen.getByRole('status')).toHaveTextContent(/session has expired/i);
  });
});
