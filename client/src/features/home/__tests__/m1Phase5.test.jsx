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
const { HomePage } = await import('../HomePage.jsx');
const { CourseCatalogPage } = await import('../../courses/CourseCatalogPage.jsx');
const { CourseDetailPage } = await import('../../courses/CourseDetailPage.jsx');
const { ModerationPage } = await import('../../feedback/ModerationPage.jsx');
const { LibraryPage } = await import('../../library/LibraryPage.jsx');

const initialCourses = structuredClone(mockDb.courses);
const initialEnrollments = structuredClone(mockDb.enrollments);
const initialFeedback = structuredClone(mockDb.feedback);

const traineeAuth = {
  isAuthenticated: true,
  accessToken: 'mock-access-token',
  user: { id: '665f00000000000000000002', name: 'Anita Sharma', role: 'trainee' },
  expiresIn: 900,
  isBootstrapping: false,
};

const adminAuth = {
  isAuthenticated: true,
  accessToken: 'mock-access-token',
  user: { id: '665f00000000000000000001', name: 'Meera Admin', role: 'admin' },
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
              <Route path="/courses" element={<CourseCatalogPage />} />
              <Route path="/trainee/courses" element={<CourseCatalogPage />} />
              <Route path="/trainee/courses/:id" element={<CourseDetailPage />} />
              <Route path="/admin/moderation" element={<ModerationPage />} />
              <Route path="/trainer/library" element={<LibraryPage />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    </Provider>
  );
}

describe('M1 Phase 5 Polish: SEO, Lazy Images, CMP-4 Recommendations & WCAG a11y', () => {
  beforeAll(() => {
    server.listen({ onUnhandledRequest: 'error' });
  });

  beforeEach(() => {
    mockDb.courses.splice(0, mockDb.courses.length, ...structuredClone(initialCourses));
    mockDb.enrollments.splice(0, mockDb.enrollments.length, ...structuredClone(initialEnrollments));
    mockDb.feedback.splice(0, mockDb.feedback.length, ...structuredClone(initialFeedback));
  });

  afterEach(() => {
    server.resetHandlers();
    vi.restoreAllMocks();
  });

  afterAll(() => {
    server.close();
  });

  test('HomePage sets SEO document title/description and renders lazy course thumbnails when provided', async () => {
    let meta = document.querySelector('meta[name="description"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'description');
      document.head.appendChild(meta);
    }
    mockDb.courses[0].thumbnailUrl = 'https://cdn.example.org/courses/analytics.jpg';

    renderWithApp(['/']);

    expect(await screen.findByText('Featured Courses')).toBeInTheDocument();
    expect(document.title).toContain('Capacity Connect');
    expect(meta.getAttribute('content')).toContain('organizational capacity');

    const img = screen.getByAltText(`${mockDb.courses[0].title} course banner`);
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('decoding', 'async');
  });

  test('CourseCatalogPage renders CMP-4 skill-based recommendations strip for authenticated trainees', async () => {
    mockDb.enrollments.splice(0, 1);
    mockDb.courses[1].thumbnailUrl = 'https://cdn.example.org/courses/cyber.jpg';

    renderWithApp(['/trainee/courses'], traineeAuth);

    expect(
      await screen.findByRole('heading', { name: /Recommended for your skills/i })
    ).toBeInTheDocument();
    expect(document.title).toBe('Course Catalog — Capacity Connect');

    const img = await screen.findByAltText(`${mockDb.courses[1].title} thumbnail`);
    expect(img).toHaveAttribute('loading', 'lazy');
  });

  test('CourseDetailPage associates accessible label on inline review textarea and updates title', async () => {
    mockDb.feedback.splice(0, mockDb.feedback.length);
    const enrolledCourseId = mockDb.enrollments[0].course.id;

    renderWithApp([`/trainee/courses/${enrolledCourseId}`], traineeAuth);

    const textarea = await screen.findByLabelText(/Review comment/i);
    expect(textarea).toBeInTheDocument();
    await waitFor(() => {
      expect(document.title).toContain(mockDb.courses[0].title);
    });
  });

  test('ModerationPage supports keyboard tab switching & LibraryPage exposes aria-pressed', async () => {
    const user = userEvent.setup();
    const { unmount } = renderWithApp(['/admin/moderation'], adminAuth);

    const feedbackTab = await screen.findByRole('tab', { name: 'Feedback Moderation' });
    const libraryTab = screen.getByRole('tab', { name: 'Library Content' });
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', feedbackTab.id);

    feedbackTab.focus();
    await user.keyboard('{ArrowRight}');
    expect(libraryTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', libraryTab.id);
    unmount();

    renderWithApp(['/trainer/library'], adminAuth);
    const allBtn = await screen.findByRole('button', { name: 'All resources' });
    const mineBtn = screen.getByRole('button', { name: 'My uploads' });
    expect(allBtn).toHaveAttribute('aria-pressed', 'true');
    expect(mineBtn).toHaveAttribute('aria-pressed', 'false');
    await user.click(mineBtn);
    expect(mineBtn).toHaveAttribute('aria-pressed', 'true');
  });
});
