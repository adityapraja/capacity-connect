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
import { mockUseParams } from '@/test/setup';
import { ProfileBuilderPage, PublicProfilePage } from '../index';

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

describe('Phase M6 Profile Builder & Public Trainer Profile', () => {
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
    renderWithApp(<ProfileBuilderPage />, {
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
    mockUseParams.mockImplementation(() => ({ userId: '665f00000000000000000003' }));
    renderWithApp(<PublicProfilePage />, {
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
});
