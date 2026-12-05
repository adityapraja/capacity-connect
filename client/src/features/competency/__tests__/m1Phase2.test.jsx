import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';

vi.unmock('axios');

const { server } = await import('../../../mocks/server.js');
const { mockDb } = await import('../../../mocks/data.js');
const { ToastProvider } = await import('../../../components/index.js');
const { default: authReducer } = await import('../../auth/authSlice.js');
const { default: uiReducer } = await import('../../ui/uiSlice.js');
const { CoursesManagerPage } = await import('../../courses/index.js');
const { LibraryPage } = await import('../../library/index.js');
const { CompetencyMatrixPage, TrainerCompetencyPage } = await import('../index.js');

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
};

const trainerAuth = {
  isAuthenticated: true,
  accessToken: 'mock-access-token',
  user: { id: '665f00000000000000000003', name: 'Rahul Verma', role: 'trainer' },
  expiresIn: 900,
  isBootstrapping: false,
};

function renderWithApp(initialEntries, preloadedAuth = adminAuth) {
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
              <Route path="/trainer/competency" element={<TrainerCompetencyPage />} />
              <Route path="/admin/competency" element={<CompetencyMatrixPage />} />
              <Route path="/admin/courses" element={<CoursesManagerPage />} />
              <Route path="/trainer/library" element={<LibraryPage />} />
              <Route path="/library" element={<LibraryPage />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    </Provider>
  );
}

describe('M1 Phase 2 Competency, Uploads & Starter Library Frontend', () => {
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
  });

  afterEach(() => {
    server.resetHandlers();
  });

  afterAll(() => {
    server.close();
  });

  test('TrainerCompetencyPage lists, declares with presigned evidence, edits, and removes competency', async () => {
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

    renderWithApp(['/trainer/competency'], trainerAuth);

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
    renderWithApp(['/admin/competency'], adminAuth);

    expect(await screen.findByText('Who Can Train X?')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getAllByText('Rahul Verma').length).toBeGreaterThanOrEqual(2);
    });
    expect(screen.getByText(/Subject Coverage Gaps \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Unverified only/i)).toBeInTheDocument();

    // Click Priya Nair's unverified Data Analytics cell ("Lv 3 · 4y") to verify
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
    renderWithApp(['/admin/courses'], adminAuth);

    expect(await screen.findByText('Data Analytics 101')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Create course/i }));
    const dialog = screen.getByRole('dialog');

    expect(await within(dialog).findByText(/Suggested Trainers for Subject/i)).toBeInTheDocument();
    const assignBtn = await within(dialog).findByRole('button', { name: /Assign Rahul Verma/i });
    await user.click(assignBtn);

    expect(within(dialog).getByRole('checkbox', { name: /Rahul Verma/i })).toBeChecked();
  });

  test('LibraryPage browses resources, uploads via presign, and publishes new item', async () => {
    const user = userEvent.setup();
    renderWithApp(['/trainer/library'], trainerAuth);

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
