import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@/components';
import authReducer from '@/store/authSlice';
import uiReducer from '@/store/uiSlice';
import { mockRouter } from '@/test/setup';
import { QuestionnaireList, questionnairesApi } from '@/features/questionnaires';
import { TrainerDashboard, trainerMonitoringApi } from '../index';

const trainerAuth = {
  isAuthenticated: true,
  accessToken: 'mock-access-token',
  user: { id: '665f00000000000000000003', name: 'Rahul Verma', role: 'trainer' },
  expiresIn: 900,
  isBootstrapping: false,
  sessionExpired: false,
};

function renderWithApp(ui, preloadedAuth = trainerAuth) {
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

describe('Phase M7 Trainer Dashboard & Questionnaires', () => {
  beforeEach(() => {
    mockRouter.push.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('TrainerDashboard renders KPI cards and questionnaire table cleanly', async () => {
    vi.spyOn(trainerMonitoringApi, 'getDashboardSummary').mockResolvedValue({
      success: true,
      data: {
        courses: 3,
        trainees: 24,
        publishedQuestionnaires: 2,
        pendingQuestionnaires: 1,
        avgScore: 81.5,
        questionnaires: [
          {
            id: 'qnr-1',
            title: 'Baseline Assessment',
            courseTitle: 'Governance 101',
            status: 'published',
            attemptCount: 18,
            avgScore: 81.5,
          },
        ],
      },
    });

    renderWithApp(<TrainerDashboard />);

    expect(await screen.findByText('Baseline Assessment')).toBeInTheDocument();
    expect(screen.getByText('Assigned Courses')).toBeInTheDocument();
    expect(screen.getByText('24')).toBeInTheDocument();
  });

  test('QuestionnaireList renders questionnaires and navigates on Create button click', async () => {
    const user = userEvent.setup();
    vi.spyOn(questionnairesApi, 'list').mockResolvedValue({
      data: {
        data: [
          {
            id: 'qnr-1',
            title: 'Midterm Quiz',
            course: { title: 'Data Analytics 101' },
            status: 'published',
            durationMinutes: 30,
            questionCount: 10,
            opensAt: '2026-12-01T09:00:00.000Z',
            deadline: '2026-12-20T18:00:00.000Z',
          },
        ],
        meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
      },
    });

    renderWithApp(<QuestionnaireList />);

    expect(await screen.findByText('Midterm Quiz')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Create Questionnaire/i }));
    expect(mockRouter.push).toHaveBeenCalledWith('/trainer/questionnaires/create');
  });
});
