import { describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../../../components/index.js';
import authReducer from '../../auth/authSlice.js';
import uiReducer from '../../ui/uiSlice.js';
import { NotFoundPage, ServerErrorPage } from '../index.js';
import { MyCertificatesPage, CertificateVerificationPage } from '../../certificates/index.js';
import { certificatesApi } from '../../certificates/api.js';
import { TrainerDashboard } from '../../trainer-monitoring/index.js';
import { trainerMonitoringApi } from '../../trainer-monitoring/api.js';

function renderWithProviders(ui, { route = '/', authState } = {}) {
  const store = configureStore({
    reducer: { auth: authReducer, ui: uiReducer },
    ...(authState ? { preloadedState: { auth: authState } } : {}),
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    </Provider>
  );
}

describe('M2 Phase 5 Error Pages, Certificates & Trainer Dashboard Polish', () => {
  test('NotFoundPage renders friendly 404 message and supports course search navigation', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path="*" element={<NotFoundPage />} />
        <Route path="/courses" element={<div>Courses Target</div>} />
      </Routes>,
      { route: '/nonexistent-page' }
    );

    expect(screen.getByRole('heading', { name: /couldn't find that page/i })).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Search courses/i), 'React');
    await user.click(screen.getByRole('button', { name: /Search Courses/i }));
    expect(await screen.findByText('Courses Target')).toBeInTheDocument();
  });

  test('ServerErrorPage renders 500 alert, retry callback, and support link', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    renderWithProviders(<ServerErrorPage onRetry={onRetry} />);

    expect(screen.getByRole('alert')).toHaveTextContent(/Something went wrong on our end/i);
    await user.click(screen.getByRole('button', { name: /Try Again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('link', { name: /Contact Support/i })).toHaveAttribute(
      'href',
      expect.stringContaining('mailto:')
    );
  });

  test('MyCertificatesPage renders certificate list and opens verification modal', async () => {
    const user = userEvent.setup();
    const spy = vi.spyOn(certificatesApi, 'listMine').mockResolvedValue({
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

    renderWithProviders(<MyCertificatesPage />);
    expect((await screen.findAllByText('CERT-2026-000001')).length).toBeGreaterThanOrEqual(1);

    const verifyButtons = screen.getAllByRole('button', { name: /Verify/i });
    await user.click(verifyButtons[0]);
    expect(await screen.findByRole('dialog')).toHaveTextContent('AABBCCDDEEFF');

    spy.mockRestore();
  });

  test('CertificateVerificationPage validates empty input and shows valid certificate', async () => {
    const user = userEvent.setup();
    const spy = vi.spyOn(certificatesApi, 'verify').mockResolvedValue({
      success: true,
      data: {
        valid: true,
        certificate: {
          certificateNo: 'CERT-2026-000007',
          verificationCode: '112233445566',
          traineeName: 'Asha Devi',
          courseTitle: 'Public Health',
          issuedAt: '2026-12-01T00:00:00.000Z',
          scorePercent: 88,
        },
      },
    });

    renderWithProviders(<CertificateVerificationPage />);
    await user.click(screen.getByRole('button', { name: /Verify Certificate/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/12-character verification code/i);

    await user.type(screen.getByLabelText(/Verification Code/i), '112233445566');
    await user.click(screen.getByRole('button', { name: /Verify Certificate/i }));
    expect(await screen.findByText(/Certificate Valid/i)).toBeInTheDocument();
    expect(screen.getByText('Asha Devi')).toBeInTheDocument();

    spy.mockRestore();
  });

  test('TrainerDashboard renders KPI cards and questionnaire table cleanly', async () => {
    const spy = vi.spyOn(trainerMonitoringApi, 'getDashboardSummary').mockResolvedValue({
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

    renderWithProviders(<TrainerDashboard />);
    expect(await screen.findByText('Baseline Assessment')).toBeInTheDocument();
    expect(screen.getByText('Assigned Courses')).toBeInTheDocument();
    expect(screen.getByText('24')).toBeInTheDocument();

    spy.mockRestore();
  });
});
