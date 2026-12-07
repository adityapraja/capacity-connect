import { describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../../../components/index.js';
import authReducer from '../../auth/authSlice.js';
import uiReducer from '../../ui/uiSlice.js';
import { AttemptScreen } from '../AttemptScreen.jsx';
import { attemptsApi } from '../attempts.api.js';
import { QuestionnaireList } from '../../questionnaires/QuestionnaireList.jsx';
import { questionnairesApi } from '../../questionnaires/api.js';

function renderWithRouter(ui, initialEntry) {
  const store = configureStore({
    reducer: { auth: authReducer, ui: uiReducer },
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <MemoryRouter initialEntries={[initialEntry]}>{ui}</MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    </Provider>
  );
}

describe('M2 Phase 5 AttemptScreen & Questionnaires UI', () => {
  test('AttemptScreen displays timer, autosave status, navigable questions, and submits via confirmation modal', async () => {
    const user = userEvent.setup();
    const expiresAt = new Date(Date.now() + 20 * 60 * 1000).toISOString();
    const startedAt = new Date().toISOString();

    const startSpy = vi.spyOn(attemptsApi, 'start').mockResolvedValue({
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

    renderWithRouter(
      <Routes>
        <Route path="/trainee/assessments/:id/attempt" element={<AttemptScreen />} />
        <Route path="/trainee/results/:id" element={<div>Attempt Result Target</div>} />
      </Routes>,
      '/trainee/assessments/qnr-1/attempt'
    );

    expect(await screen.findByText('Module 1 Quiz')).toBeInTheDocument();
    expect(screen.getByText('What is 2 + 2?')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: /Question navigator/i })).toBeInTheDocument();
    expect(screen.getByText(/Autosave ready/i)).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: '4' }));
    await user.click(screen.getByRole('button', { name: /Save Now/i }));
    await waitFor(() => expect(autosaveSpy).toHaveBeenCalled());

    await user.click(screen.getByRole('button', { name: /Next/i }));
    expect(screen.getByText('What is 5 + 5?')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Submit Attempt/i }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent(/1 of 2/i);

    await user.click(screen.getByRole('button', { name: /Confirm Submit/i }));
    expect(await screen.findByText('Attempt Result Target')).toBeInTheDocument();
    expect(submitSpy).toHaveBeenCalledWith('att-1');

    startSpy.mockRestore();
    autosaveSpy.mockRestore();
    submitSpy.mockRestore();
  });

  test('QuestionnaireList renders questionnaires and navigates to builder on Create', async () => {
    const user = userEvent.setup();
    const listSpy = vi.spyOn(questionnairesApi, 'list').mockResolvedValue({
      data: {
        success: true,
        data: [
          {
            id: 'qnr-1',
            title: 'Safety Quiz',
            status: 'published',
            maxAttempts: 2,
            course: { title: 'Workplace Safety' },
          },
        ],
        meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
      },
    });

    renderWithRouter(
      <Routes>
        <Route path="/trainer/questionnaires" element={<QuestionnaireList />} />
        <Route path="/trainer/questionnaires/create" element={<div>Builder Target</div>} />
      </Routes>,
      '/trainer/questionnaires'
    );

    expect(await screen.findByText('Safety Quiz')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Create Questionnaire/i }));
    expect(await screen.findByText('Builder Target')).toBeInTheDocument();

    listSpy.mockRestore();
  });
});
