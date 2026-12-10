import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@/components';
import authReducer from '@/store/authSlice';
import uiReducer from '@/store/uiSlice';
import { FeedbackPage } from '@/features/feedback';
import { LibraryPage } from '@/features/library';
import { MyLearning } from '@/features/courses';
import { mockDb } from '@/mocks/data';
import { server } from '@/mocks/server';
import { MyCertificatesPage, certificatesApi } from '../index';

const initialFeedback = structuredClone(mockDb.feedback);
const initialLibraryItems = structuredClone(mockDb.libraryItems);

const traineeAuth = {
  isAuthenticated: true,
  accessToken: 'mock-access-token',
  user: { id: '665f00000000000000000002', name: 'Anita Sharma', role: 'trainee' },
  expiresIn: 900,
  isBootstrapping: false,
  sessionExpired: false,
};

function renderTraineeView(ui) {
  const store = configureStore({
    reducer: { auth: authReducer, ui: uiReducer },
    preloadedState: { auth: traineeAuth },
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

describe('Trainee Certificates & Feedback Views', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  afterEach(() => {
    server.resetHandlers();
    vi.restoreAllMocks();
  });
  afterAll(() => server.close());

  beforeEach(() => {
    mockDb.feedback.splice(0, mockDb.feedback.length, ...structuredClone(initialFeedback));
    mockDb.libraryItems.splice(
      0,
      mockDb.libraryItems.length,
      ...structuredClone(initialLibraryItems)
    );
  });

  test('MyCertificatesPage renders certificate list and opens verification modal', async () => {
    const user = userEvent.setup();
    vi.spyOn(certificatesApi, 'listMine').mockResolvedValue({
      success: true,
      data: [
        {
          id: 'cert-1',
          certificateNo: 'CERT-2026-000001',
          verificationCode: 'AABBCCDDEEFF',
          issuedAt: '2026-12-01T00:00:00.000Z',
          scorePercent: 92.5,
          course: { title: 'Digital Literacy' },
        },
      ],
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });

    renderTraineeView(<MyCertificatesPage />);
    expect((await screen.findAllByText('CERT-2026-000001')).length).toBeGreaterThanOrEqual(1);

    const verifyButtons = screen.getAllByRole('button', { name: /Verify/i });
    await user.click(verifyButtons[0]);
    expect(await screen.findByRole('dialog')).toHaveTextContent('AABBCCDDEEFF');
  });

  test('FeedbackPage displays trainee reviews and submits a new course review', async () => {
    const user = userEvent.setup();
    renderTraineeView(<FeedbackPage />);

    expect(
      await screen.findByText(/Clear case studies and hands-on SQL exercises/i)
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Edit review/i }).length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /Submit feedback/i }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    await screen.findByRole('option', { name: 'Cyber Hygiene Essentials' });
    await user.selectOptions(screen.getByLabelText(/Course/i), '665c00000000000000000002');
    await user.type(
      screen.getByPlaceholderText(/Share what worked well/i),
      'Great phishing scenario drills!'
    );
    await user.click(screen.getByRole('button', { name: /Submit review/i }));

    await waitFor(() => {
      expect(screen.getByText(/Great phishing scenario drills!/i)).toBeInTheDocument();
    });
  });

  test('LibraryPage lists resources and opens detail viewer modal', async () => {
    const user = userEvent.setup();
    renderTraineeView(<LibraryPage />);

    expect(await screen.findByText('Exploratory Data Analysis Workbook')).toBeInTheDocument();
    const viewButtons = screen.getAllByRole('button', { name: /^View$/i });
    await user.click(viewButtons[0]);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  test('MyLearning renders enrolled courses list for trainee', async () => {
    renderTraineeView(<MyLearning />);
    expect(await screen.findByRole('heading', { name: /Data Analytics 101/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Cyber Hygiene Essentials/i })).toBeInTheDocument();
  });
});
