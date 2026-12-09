import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { ToastProvider } from '@/components';
import authReducer from '@/store/authSlice';
import uiReducer from '@/store/uiSlice';
import { server } from '@/mocks/server';
import { mockDb } from '@/mocks/data';
import { mockUseParams, mockUsePathname } from '@/test/setup';
import { CoursesManagerPage } from '@/features/courses';
import { LibraryPage } from '@/features/library';
import { CompetencyMatrixPage, TrainerCompetencyPage } from '../index';

const initialSubjects = structuredClone(mockDb.subjects);
const initialCourses = structuredClone(mockDb.courses);
const initialCompetencies = structuredClone(mockDb.competencies);
const initialLibraryItems = structuredClone(mockDb.libraryItems);

const adminAuth = {
  isAuthenticated: true,
  accessToken: 'mock-access-token',
  user: { id: '665f00000000000000000001', name: 'Meera Admin', role: 'admin' },
  expiresIn: 900,
  isBootstrapping: false,
  sessionExpired: false,
};

const trainerAuth = {
  isAuthenticated: true,
  accessToken: 'mock-access-token',
  user: { id: '665f00000000000000000003', name: 'Rahul Verma', role: 'trainer' },
  expiresIn: 900,
  isBootstrapping: false,
  sessionExpired: false,
};

function renderWithApp(ui, preloadedAuth = adminAuth) {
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

describe('Phase M7 Competency Matrix, Trainer Competency & Library', () => {
  beforeAll(() => {
    server.listen({ onUnhandledRequest: 'error' });
  });

  beforeEach(() => {
    mockDb.subjects.splice(0, mockDb.subjects.length, ...structuredClone(initialSubjects));
    mockDb.courses.splice(0, mockDb.courses.length, ...structuredClone(initialCourses));
    mockDb.competencies.splice(
      0,
      mockDb.competencies.length,
      ...structuredClone(initialCompetencies)
    );
    mockDb.libraryItems.splice(
      0,
      mockDb.libraryItems.length,
      ...structuredClone(initialLibraryItems)
    );
    mockUseParams.mockReturnValue({});
    mockUsePathname.mockReturnValue('/trainer/competency');
  });

  afterEach(() => {
    server.resetHandlers();
  });

  afterAll(() => {
    server.close();
  });

  test('TrainerCompetencyPage lists, declares with presigned evidence, and reflects new pending record', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('*/api/v1/competency', () => {
        const rahulId = '665f00000000000000000003';
        const items = mockDb.competencies
          .filter(c => c.trainer === rahulId)
          .map(c => ({
            ...c,
            subject: mockDb.subjects.find(s => s.id === c.subject),
          }));
        return HttpResponse.json({
          success: true,
          data: items,
          meta: { page: 1, limit: 20, total: items.length, totalPages: 1 },
        });
      })
    );

    renderWithApp(<TrainerCompetencyPage />, trainerAuth);

    expect(await screen.findByText('Data Analytics')).toBeInTheDocument();
    expect(screen.getAllByText('Verified').length).toBeGreaterThanOrEqual(2);

    await user.click(screen.getByRole('button', { name: /Declare competency/i }));
    const dialog = screen.getByRole('dialog');

    await user.selectOptions(within(dialog).getByLabelText(/Proficiency level/i), '4');
    await user.type(within(dialog).getByLabelText(/Certifications/i), 'Sec+');

    const fileInput = dialog.querySelector('input[type="file"]');
    const certFile = new File(['cert'], 'security-cert.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [certFile] } });

    expect(await within(dialog).findByText('security-cert.pdf')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /Declare competency/i }));

    expect(await screen.findByText('Cyber Security')).toBeInTheDocument();
    expect(screen.getByText('Pending review')).toBeInTheDocument();
  });

  test('CompetencyMatrixPage displays ranked matcher, coverage gaps, and verifies unverified cell', async () => {
    const user = userEvent.setup();
    mockUsePathname.mockReturnValue('/admin/competency');
    renderWithApp(<CompetencyMatrixPage />, adminAuth);

    expect(await screen.findByText('Who Can Train X?')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getAllByText('Rahul Verma').length).toBeGreaterThanOrEqual(2);
    });
    expect(screen.getByText(/Subject Coverage Gaps \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Unverified only/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Lv 3 · 4y' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Verification notes/i), 'Approved dossier');
    await user.click(within(dialog).getByRole('button', { name: /Verify competency/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  test('CoursesManagerPage displays matched trainer suggestions and 1-click assigns trainer', async () => {
    const user = userEvent.setup();
    mockUsePathname.mockReturnValue('/admin/courses');
    renderWithApp(<CoursesManagerPage />, adminAuth);

    expect(await screen.findByText('Data Analytics 101')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Create course/i }));
    const dialog = screen.getByRole('dialog');

    expect(await within(dialog).findByText(/Suggested Trainers for Subject/i)).toBeInTheDocument();
    const assignBtn = await within(dialog).findByRole('button', { name: /Assign Rahul Verma/i });
    await user.click(assignBtn);

    expect(within(dialog).getByRole('checkbox', { name: /Rahul Verma/i })).toBeChecked();
  });

  test('LibraryPage browses resources, uploads via presign, and publishes new item for trainer', async () => {
    const user = userEvent.setup();
    mockUsePathname.mockReturnValue('/trainer/library');
    renderWithApp(<LibraryPage />, trainerAuth);

    expect(await screen.findByText('Exploratory Data Analysis Workbook')).toBeInTheDocument();
    expect(screen.getByText('OWASP Endpoint Security Checklist')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Add resource/i }));
    const dialog = screen.getByRole('dialog');

    await user.type(within(dialog).getByLabelText(/Title/i), 'Week 1 Python Cheat Sheet');
    const fileInput = dialog.querySelector('input[type="file"]');
    const docFile = new File(['hello'], 'python-guide.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [docFile] } });

    expect(await within(dialog).findByText('python-guide.pdf')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /Publish resource/i }));

    expect(await screen.findByText('Week 1 Python Cheat Sheet')).toBeInTheDocument();
  });
});
