import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import authReducer from '@/store/authSlice';
import uiReducer from '@/store/uiSlice';
import { ToastProvider } from '@/components';
import { HomeView } from '../HomeView.jsx';
import { server } from '@/mocks/server';
import { mockDb } from '@/mocks/data';

const initialCourses = structuredClone(mockDb.courses);

function renderHome(ui, preloadedAuth = {}) {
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

describe('Phase M4 Public Home (SSR + Client)', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  beforeEach(() => {
    mockDb.courses.splice(0, mockDb.courses.length, ...structuredClone(initialCourses));
  });
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  test('HomeView renders hero, stats, announcements, featured courses, achievements, and new content via API', async () => {
    mockDb.courses[0].thumbnailUrl = 'https://cdn.example.org/courses/analytics.jpg';
    renderHome(<HomeView />);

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

    const img = screen.getByAltText(`${mockDb.courses[0].title} course banner`);
    expect(img).toHaveAttribute('loading', 'lazy');
  });

  test('HomeView renders SSR initialData immediately without loading skeleton and links authenticated users to dashboard', () => {
    renderHome(
      <HomeView
        initialData={{
          pinnedAnnouncements: [
            { id: 'a1', type: 'announcement', title: 'SSR Notice Banner', pinned: true },
          ],
          announcements: [],
          featuredCourses: [],
          achievements: [],
          newContent: [],
          stats: { courses: 12, trainers: 5, learners: 99, certificates: 45 },
        }}
      />,
      {
        isAuthenticated: true,
        user: { id: 'u1', name: 'Anita', role: 'trainee' },
      }
    );

    expect(screen.getByText('SSR Notice Banner')).toBeInTheDocument();
    expect(screen.getByText('99')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open dashboard' })).toHaveAttribute(
      'href',
      '/trainee/dashboard'
    );
  });
});
