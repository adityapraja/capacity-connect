import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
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
const { FeedbackPage, TrainerFeedbackPage, ModerationPage } = await import('../index.js');
const { CourseDetailPage, CoursesManagerPage } = await import('../../courses/index.js');
const { AnnouncementsManagerPage } = await import('../../announcements/index.js');

const initialCourses = structuredClone(mockDb.courses);
const initialFeedback = structuredClone(mockDb.feedback);
const initialLibraryItems = structuredClone(mockDb.libraryItems);
const initialAnnouncements = structuredClone(mockDb.announcements);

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
              <Route path="/trainee/feedback" element={<FeedbackPage />} />
              <Route path="/trainer/feedback" element={<TrainerFeedbackPage />} />
              <Route path="/admin/moderation" element={<ModerationPage />} />
              <Route path="/courses/:id" element={<CourseDetailPage />} />
              <Route path="/admin/courses" element={<CoursesManagerPage />} />
              <Route path="/admin/announcements" element={<AnnouncementsManagerPage />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    </Provider>
  );
}

describe('M1 Phase 4 Frontend Feedback, Moderation, Featured & ADM-6', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  beforeEach(() => {
    mockDb.courses.splice(0, mockDb.courses.length, ...structuredClone(initialCourses));
    mockDb.feedback.splice(0, mockDb.feedback.length, ...structuredClone(initialFeedback));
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
  });

  test('Trainee FeedbackPage displays submitted reviews, handles 7-day edit window, and submits new review', async () => {
    const user = userEvent.setup();
    renderWithApp(['/trainee/feedback'], traineeAuth);

    expect(
      await screen.findByText(/Clear case studies and hands-on SQL exercises/i)
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Edit review/i }).length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /Submit feedback/i }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    await screen.findByRole('option', { name: 'Cyber Hygiene Essentials' });
    const selectTarget = screen.getByLabelText(/Course/i);
    await user.selectOptions(selectTarget, '665c00000000000000000002');
    await user.type(
      screen.getByPlaceholderText(/Share what worked well/i),
      'Great phishing scenario drills!'
    );
    await user.click(screen.getByRole('button', { name: /Submit review/i }));

    await waitFor(() => {
      expect(screen.getByText(/Great phishing scenario drills!/i)).toBeInTheDocument();
    });
  });

  test('TrainerFeedbackPage displays KPI summary, rating distribution, and masks anonymous trainee', async () => {
    renderWithApp(['/trainer/feedback'], trainerAuth);

    expect(await screen.findByText('Feedback & Ratings')).toBeInTheDocument();
    expect(await screen.findByText('Rating Distribution')).toBeInTheDocument();
    const anonBadges = await screen.findAllByText(/Anonymous trainee/i);
    expect(anonBadges.length).toBeGreaterThan(0);
  });

  test('ModerationPage supports hiding feedback and switching to Library moderation tab', async () => {
    const user = userEvent.setup();
    renderWithApp(['/admin/moderation'], adminAuth);

    expect(await screen.findByText('Feedback & Content Moderation')).toBeInTheDocument();
    expect(await screen.findByText(/Clear case studies/i)).toBeInTheDocument();

    const hideButtons = screen.getAllByRole('button', { name: /^Hide$/i });
    await user.click(hideButtons[0]);

    await waitFor(() => {
      expect(mockDb.feedback[0].isHidden).toBe(true);
    });

    await user.click(screen.getByRole('tab', { name: /Library Content/i }));
    expect(await screen.findByText('Exploratory Data Analysis Workbook')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /Feature/i })[0]);
  });

  test('CourseDetailPage shows rating summary badge and AnnouncementsManagerPage approves ADM-6 suggestion', async () => {
    const user = userEvent.setup();
    renderWithApp(['/courses/665c00000000000000000001'], traineeAuth);

    expect(await screen.findByText(/4\.5 \(2\)/)).toBeInTheDocument();

    renderWithApp(['/admin/announcements'], adminAuth);
    expect(await screen.findByText('Suggested')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Approve/i }));

    await waitFor(() => {
      const target = mockDb.announcements.find(a => a.id === '665b00000000000000000005');
      expect(target.isPublished).toBe(true);
    });
  });
});
