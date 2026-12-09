import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@/components';
import authReducer from '@/store/authSlice';
import uiReducer from '@/store/uiSlice';
import { mockRouter, mockUseParams } from '@/test/setup';
import { AttemptScreen } from '../AttemptScreen';
import { attemptsApi } from '../attempts.api';

function renderWithApp(ui) {
  const store = configureStore({
    reducer: { auth: authReducer, ui: uiReducer },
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

describe('Phase M6 AttemptScreen UI', () => {
  beforeEach(() => {
    mockRouter.push.mockClear();
    mockRouter.replace.mockClear();
    mockUseParams.mockImplementation(() => ({ id: 'qnr-1' }));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('displays timer, autosave status, navigable questions, registers beforeunload guard, and submits', async () => {
    const user = userEvent.setup();
    const expiresAt = new Date(Date.now() + 20 * 60 * 1000).toISOString();
    const startedAt = new Date().toISOString();
    const addSpy = vi.spyOn(window, 'addEventListener');

    vi.spyOn(attemptsApi, 'start').mockResolvedValue({
      data: {
        success: true,
        data: {
          expiresAt,
          attempt: {
            _id: 'att-1',
            id: 'att-1',
            startedAt,
            expiresAt,
            questionnaire: { title: 'Module 1 Quiz' },
            questions: [
              {
                _id: 'q-1',
                text: 'What is 2 + 2?',
                marks: 5,
                options: [
                  { id: 'a', text: '3' },
                  { id: 'b', text: '4' },
                ],
              },
              {
                _id: 'q-2',
                text: 'What is 5 + 5?',
                marks: 5,
                options: [
                  { id: 'a', text: '10' },
                  { id: 'b', text: '12' },
                ],
              },
            ],
          },
        },
      },
    });
    const autosaveSpy = vi.spyOn(attemptsApi, 'autosave').mockResolvedValue({
      data: { success: true, data: { answers: [] } },
    });
    const submitSpy = vi.spyOn(attemptsApi, 'submit').mockResolvedValue({
      data: { success: true, data: { attempt: { passed: true, percentage: 100 } } },
    });

    renderWithApp(<AttemptScreen />);

    expect(await screen.findByText('Module 1 Quiz')).toBeInTheDocument();
    expect(screen.getByText('What is 2 + 2?')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: /Question navigator/i })).toBeInTheDocument();
    expect(screen.getByText(/Autosave ready/i)).toBeInTheDocument();
    expect(addSpy).toHaveBeenCalledWith('beforeunload', expect.any(Function));

    await user.click(screen.getByRole('radio', { name: '4' }));
    await user.click(screen.getByRole('button', { name: /Save Now/i }));
    await waitFor(() => expect(autosaveSpy).toHaveBeenCalled());

    await user.click(screen.getByRole('button', { name: /Next/i }));
    expect(screen.getByText('What is 5 + 5?')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Submit Attempt/i }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent(/1 of 2/i);

    await user.click(screen.getByRole('button', { name: /Confirm Submit/i }));
    await waitFor(() => {
      expect(submitSpy).toHaveBeenCalledWith('att-1');
      expect(mockRouter.push).toHaveBeenCalledWith('/trainee/results/att-1');
    });
  });
});
