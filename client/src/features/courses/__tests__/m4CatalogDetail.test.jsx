import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import authReducer from '@/store/authSlice';
import uiReducer from '@/store/uiSlice';
import { ToastProvider } from '@/components';
import { CourseCatalogView, CourseDetailView } from '../index.js';
import { server } from '@/mocks/server';
import { mockDb } from '@/mocks/data';
import { mockRouter } from '@/test/setup';

const initialCourses = structuredClone(mockDb.courses);
const initialEnrollments = structuredClone(mockDb.enrollments);
const initialFeedback = structuredClone(mockDb.feedback);

const traineeAuth = {
  isAuthenticated: true,
  accessToken: 'mock-access-token',
  user: { id: '665f00000000000000000002', name: 'Anita Sharma', role: 'trainee' },
  bootstrapped: true,
  sessionExpired: false,
};

function renderWithProviders(ui, preloadedAuth = {}) {
  const store = configureStore({
    reducer: { auth: authReducer, ui: uiReducer },
    preloadedState: {
      auth: {
        user: null,
        accessToken: null,
        isAuthenticated: false,
        bootstrapped: true,
        sessionExpired: false,
        ...preloadedAuth,
      },
    },
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>{ui}</ToastProvider>
      </QueryClientProvider>
    </Provider>
  );
}

describe('Phase M4 Public Catalog & Course Detail', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  beforeEach(() => {
    mockRouter.replace.mockClear();
    mockDb.courses.splice(0, mockDb.courses.length, ...structuredClone(initialCourses));
    mockDb.enrollments.splice(0, mockDb.enrollments.length, ...structuredClone(initialEnrollments));
    mockDb.feedback.splice(0, mockDb.feedback.length, ...structuredClone(initialFeedback));
  });
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  test('CourseCatalogView fetches public courses unauthenticated and syncs URL filters', async () => {
    const user = userEvent.setup();
    mockDb.courses.push({
      ...mockDb.courses[0],
      id: 'draft-course-1',
      title: 'Unpublished Draft Course',
      slug: 'unpublished-draft-course',
      status: 'draft',
    });
    renderWithProviders(<CourseCatalogView />);

    expect(await screen.findByText('Data Analytics 101')).toBeInTheDocument();
    expect(screen.queryByText('Unpublished Draft Course')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/Search catalog/i), 'nonexistent-topic');
    expect(await screen.findByText('No matching courses')).toBeInTheDocument();
    expect(mockRouter.replace).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /Reset filters/i }));
    expect(await screen.findByText('Data Analytics 101')).toBeInTheDocument();
  });

  test('CourseCatalogView renders CMP-4 recommendations strip for authenticated trainees', async () => {
    mockDb.enrollments.splice(0, 1);
    mockDb.courses[1].thumbnailUrl = 'https://cdn.example.org/courses/cyber.jpg';

    renderWithProviders(<CourseCatalogView />, traineeAuth);

    expect(
      await screen.findByRole('heading', { name: /Recommended for your skills/i })
    ).toBeInTheDocument();

    const img = await screen.findByAltText(`${mockDb.courses[1].title} thumbnail`);
    expect(img).toHaveAttribute('loading', 'lazy');
  });

  test('CourseDetailView shows public detail & login CTA when signed out, and inline review when signed in', async () => {
    const enrolledCourseId = mockDb.enrollments[0].course.id;
    const { unmount } = renderWithProviders(<CourseDetailView courseIdOrSlug={enrolledCourseId} />);

    expect(await screen.findByText('Assigned Trainers')).toBeInTheDocument();
    expect(screen.getByText('60% minimum')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Sign in to enroll/i })).toHaveAttribute(
      'href',
      expect.stringContaining('/login?next=')
    );
    unmount();

    mockDb.feedback.splice(0, mockDb.feedback.length);
    renderWithProviders(<CourseDetailView courseIdOrSlug={enrolledCourseId} />, traineeAuth);
    const textarea = await screen.findByLabelText(/Review comment/i);
    expect(textarea).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Submit rating/i })).toBeInTheDocument();
    });
  });

  test('CourseCatalogView shows sign-in prompt if authenticated API rejects 401', async () => {
    server.use(
      http.get('*/api/v1/courses', () =>
        HttpResponse.json(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } },
          { status: 401 }
        )
      )
    );
    renderWithProviders(<CourseCatalogView />, traineeAuth);
    expect(await screen.findByText(/Sign in to browse the course catalog/i)).toBeInTheDocument();
  });
});
