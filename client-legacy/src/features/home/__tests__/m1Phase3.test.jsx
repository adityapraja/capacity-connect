import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.unmock('axios');

const { server } = await import('../../../mocks/server.js');
const { mockDb } = await import('../../../mocks/data.js');
const { ToastProvider } = await import('../../../components/index.js');
const { default: authReducer } = await import('../../auth/authSlice.js');
const { default: uiReducer } = await import('../../ui/uiSlice.js');
const { HomePage } = await import('../index.js');
const { LibraryPage } = await import('../../library/index.js');
const { AnnouncementsManagerPage } = await import('../../announcements/index.js');
const { AuditLogViewerPage } = await import('../../audit/index.js');

const initialSubjects = structuredClone(mockDb.subjects);
const initialCourses = structuredClone(mockDb.courses);
const initialLibraryItems = structuredClone(mockDb.libraryItems);
const initialAnnouncements = structuredClone(mockDb.announcements);
const initialAuditLogs = structuredClone(mockDb.auditLogs);
const initialEnrollments = structuredClone(mockDb.enrollments);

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

const traineeAuth = {
  isAuthenticated: true,
  accessToken: 'mock-access-token',
  user: { id: '665f00000000000000000002', name: 'Anita Sharma', role: 'trainee' },
  expiresIn: 900,
  isBootstrapping: false,
};

function renderWithApp(initialEntries, preloadedAuth = null) {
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
              <Route path="/" element={<HomePage />} />
              <Route path="/library" element={<LibraryPage />} />
              <Route path="/trainer/library" element={<LibraryPage />} />
              <Route path="/admin/announcements" element={<AnnouncementsManagerPage />} />
              <Route path="/admin/audit-logs" element={<AuditLogViewerPage />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    </Provider>
  );
}

describe('M1 Phase 3 Homepage, Library Complete, Announcements & Audit Viewer', () => {
  beforeAll(() => {
    server.listen({ onUnhandledRequest: 'error' });
  });

  beforeEach(() => {
    mockDb.subjects.splice(0, mockDb.subjects.length, ...structuredClone(initialSubjects));
    mockDb.courses.splice(0, mockDb.courses.length, ...structuredClone(initialCourses));
    mockDb.libraryItems.splice(
      0,
      mockDb.libraryItems.length,
      ...structuredClone(initialLibraryItems)
    );
    mockDb.announcements.splice(
      0,
      mockDb.announcements.length,
      ...structuredClone(initialAnnouncements)
    );
    mockDb.auditLogs.splice(0, mockDb.auditLogs.length, ...structuredClone(initialAuditLogs));
    mockDb.enrollments.splice(0, mockDb.enrollments.length, ...structuredClone(initialEnrollments));
  });

  afterEach(() => {
    server.resetHandlers();
    vi.restoreAllMocks();
  });

  afterAll(() => {
    server.close();
  });

  test('HomePage renders hero, stats, pinned announcements, featured courses, achievements, and new content', async () => {
    renderWithApp(['/']);

    expect(
      await screen.findByRole('heading', {
        name: /Build organizational capacity with structured courses/i,
      })
    ).toBeInTheDocument();

    expect(await screen.findByText('Q1 Capacity Building Cohort Open')).toBeInTheDocument();
    expect(screen.getByText('Data Analytics 101')).toBeInTheDocument();
    expect(
      screen.getAllByText('500 Officers Certified in Applied Analytics').length
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('New Exploratory Data Analysis Workbook')).toBeInTheDocument();
    expect(screen.getByText('820')).toBeInTheDocument();
  });

  test('LibraryPage supports viewer modal, signed download, completion marking, my uploads, edit, and delete', async () => {
    const user = userEvent.setup();
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    // Trainee flow: View -> Download -> Mark complete
    const { unmount } = renderWithApp(['/library'], traineeAuth);
    expect(await screen.findByText('Exploratory Data Analysis Workbook')).toBeInTheDocument();

    const viewButtons = screen.getAllByRole('button', { name: 'View' });
    await user.click(viewButtons[0]);

    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /Download file/i }));
    await waitFor(() => expect(openSpy).toHaveBeenCalled());

    const completeBtn = await within(dialog).findByRole('button', { name: /Mark complete/i });
    await user.click(completeBtn);
    await within(dialog).findByRole('button', { name: /Completed/i });
    unmount();

    // Trainer flow: My uploads -> Edit -> Delete
    renderWithApp(['/trainer/library'], trainerAuth);
    expect(await screen.findByText('OWASP Endpoint Security Checklist')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'My uploads' }));
    await waitFor(() => {
      expect(screen.queryByText('OWASP Endpoint Security Checklist')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Exploratory Data Analysis Workbook')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Edit Exploratory Data Analysis Workbook' })
    );
    const editDialog = await screen.findByRole('dialog');
    const titleInput = within(editDialog).getByLabelText(/Title/i);
    await user.clear(titleInput);
    await user.type(titleInput, 'Exploratory Data Analysis Workbook v2');
    await user.click(within(editDialog).getByRole('button', { name: /Save changes/i }));

    expect(await screen.findByText('Exploratory Data Analysis Workbook v2')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Delete Exploratory Data Analysis Workbook v2' })
    );
    const confirmDialog = await screen.findByRole('dialog');
    await user.click(within(confirmDialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(screen.queryByText('Exploratory Data Analysis Workbook v2')).not.toBeInTheDocument();
    });
  });

  test('AnnouncementsManagerPage lists scheduled items, creates new announcement, toggles pin, and deletes', async () => {
    const user = userEvent.setup();
    renderWithApp(['/admin/announcements'], adminAuth);

    expect(await screen.findByText('Scheduled Assessment Window Maintenance')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /New announcement/i }));
    const modal = await screen.findByRole('dialog');
    await user.type(within(modal).getByLabelText(/Title/i), 'Annual Capacity Summit');
    await user.type(
      within(modal).getByLabelText(/Message body/i),
      'Join department heads on Friday.'
    );
    await user.click(within(modal).getByRole('button', { name: /Publish announcement/i }));

    expect(await screen.findByText('Annual Capacity Summit')).toBeInTheDocument();

    const row = screen.getByText('Annual Capacity Summit').closest('tr');
    await user.click(within(row).getByRole('button', { name: 'Pin' }));
    await within(row).findByRole('button', { name: 'Unpin' });

    await user.click(within(row).getByRole('button', { name: 'Delete' }));
    const deleteModal = await screen.findByRole('dialog');
    await user.click(within(deleteModal).getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(screen.queryByText('Annual Capacity Summit')).not.toBeInTheDocument();
    });
  });

  test('AuditLogViewerPage filters by entityType and inspects before/after diff', async () => {
    const user = userEvent.setup();
    renderWithApp(['/admin/audit-logs'], adminAuth);

    expect(await screen.findByText('announcement.create')).toBeInTheDocument();
    expect(screen.getByText('course.publish')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/Entity type/i), 'announcement');
    await waitFor(() => {
      expect(screen.queryByText('course.publish')).not.toBeInTheDocument();
    });
    expect(screen.getByText('announcement.create')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /View diff/i }));
    const diffModal = await screen.findByRole('dialog');
    expect(within(diffModal).getByText(/Before/i)).toBeInTheDocument();
    expect(within(diffModal).getByText(/After/i)).toBeInTheDocument();
    expect(
      within(diffModal).getByText(/500 Officers Certified in Applied Analytics/)
    ).toBeInTheDocument();
  });
});
