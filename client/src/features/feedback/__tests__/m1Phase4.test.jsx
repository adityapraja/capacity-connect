import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@/components';
import authReducer from '@/store/authSlice';
import uiReducer from '@/store/uiSlice';
import { server } from '@/mocks/server';
import { mockDb } from '@/mocks/data';
import { mockUseParams, mockUsePathname } from '@/test/setup';
import { CourseDetailView } from '@/features/courses';
import { AnnouncementsManagerPage } from '@/features/announcements';
import { ModerationPage, TrainerFeedbackPage } from '../index';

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

const traineeAuth = {
  isAuthenticated: true,
  accessToken: 'mock-access-token',
  user: { id: '665f00000000000000000002', name: 'Anita Sharma', role: 'trainee' },
  expiresIn: 900,
  isBootstrapping: false,
  sessionExpired: false,
};

function renderWithApp(ui, preloadedAuth = null) {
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

describe('Phase M7 Trainer Feedback, Moderation & ADM-6 Announcements', () => {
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
    mockUseParams.mockReturnValue({});
    mockUsePathname.mockReturnValue('/trainer/feedback');
  });

  test('TrainerFeedbackPage displays KPI summary, rating distribution, and masks anonymous trainee', async () => {
    renderWithApp(<TrainerFeedbackPage />, trainerAuth);

    expect(await screen.findByText('Feedback & Ratings')).toBeInTheDocument();
    expect(await screen.findByText('Rating Distribution')).toBeInTheDocument();
    const anonBadges = await screen.findAllByText(/Anonymous trainee/i);
    expect(anonBadges.length).toBeGreaterThan(0);
  });

  test('ModerationPage supports hiding feedback and switching to Library moderation tab', async () => {
    const user = userEvent.setup();
    mockUsePathname.mockReturnValue('/admin/moderation');
    renderWithApp(<ModerationPage />, adminAuth);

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

  test('CourseDetailView shows rating summary badge and AnnouncementsManagerPage approves ADM-6 suggestion', async () => {
    const user = userEvent.setup();
    mockUseParams.mockReturnValue({ id: '665c00000000000000000001' });
    mockUsePathname.mockReturnValue('/courses/665c00000000000000000001');
    renderWithApp(<CourseDetailView />, traineeAuth);

    expect(await screen.findByText(/4\.5 \(2\)/)).toBeInTheDocument();

    mockUsePathname.mockReturnValue('/admin/announcements');
    renderWithApp(<AnnouncementsManagerPage />, adminAuth);
    expect(await screen.findByText('Suggested')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Approve/i }));

    await waitFor(() => {
      const target = mockDb.announcements.find(a => a.id === '665b00000000000000000005');
      expect(target.isPublished).toBe(true);
    });
  });
});
