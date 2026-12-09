import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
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
import { mockRouter, mockUseParams, mockUsePathname } from '@/test/setup';
import { SubjectsManagerPage } from '@/features/subjects';
import { CoursesManagerPage } from '../index';

const initialSubjects = structuredClone(mockDb.subjects);
const initialCourses = structuredClone(mockDb.courses);

const adminAuth = {
  isAuthenticated: true,
  accessToken: 'mock-access-token',
  user: { id: '665f00000000000000000001', name: 'Meera Admin', role: 'admin' },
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

describe('Phase M7 Admin Subjects & Courses Manager', () => {
  beforeAll(() => {
    server.listen({ onUnhandledRequest: 'error' });
  });

  beforeEach(() => {
    mockDb.subjects.splice(0, mockDb.subjects.length, ...structuredClone(initialSubjects));
    mockDb.courses.splice(0, mockDb.courses.length, ...structuredClone(initialCourses));
    mockRouter.push.mockClear();
    mockRouter.replace.mockClear();
    mockUseParams.mockReturnValue({});
    mockUsePathname.mockReturnValue('/admin/courses');
  });

  afterEach(() => {
    server.resetHandlers();
  });

  afterAll(() => {
    server.close();
  });

  test('SubjectsManagerPage lists subjects, validates & creates a new subject, and handles 409 deactivate conflict', async () => {
    const user = userEvent.setup();
    renderWithApp(<SubjectsManagerPage />);

    expect(await screen.findByText('Data Analytics')).toBeInTheDocument();
    expect(screen.getByText('DATA101')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /New subject/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /Create subject/i }));

    expect(
      await screen.findByText(/Subject name must be at least 2 characters/i)
    ).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText(/Subject name/i), 'Cloud Governance');
    await user.type(within(dialog).getByLabelText(/Subject code/i), 'cld201');
    await user.click(within(dialog).getByRole('button', { name: /Create subject/i }));

    expect(await screen.findByText('Cloud Governance')).toBeInTheDocument();
    expect(screen.getByText('CLD201')).toBeInTheDocument();

    server.use(
      http.delete('*/api/v1/subjects/:id', () =>
        HttpResponse.json(
          {
            success: false,
            error: {
              code: 'CONFLICT',
              message: 'Cannot deactivate subject linked to active course(s).',
            },
          },
          { status: 409 }
        )
      )
    );

    const deactivateButtons = screen.getAllByRole('button', { name: 'Deactivate' });
    await user.click(deactivateButtons[0]);
    await user.click(screen.getByRole('button', { name: /Confirm deactivate/i }));

    expect(
      await screen.findByText(/Cannot deactivate subject linked to active course/i)
    ).toBeInTheDocument();
  });

  test('CoursesManagerPage creates a course with date recovery & trainer assignment, and publishes a draft', async () => {
    const user = userEvent.setup();
    renderWithApp(<CoursesManagerPage />);

    expect(await screen.findByText('Data Analytics 101')).toBeInTheDocument();
    expect(screen.getByText('Cyber Hygiene Essentials')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Create course/i }));
    const dialog = screen.getByRole('dialog');

    await user.type(within(dialog).getByLabelText(/Course title/i), 'Applied Policy Modeling');
    await user.type(within(dialog).getByLabelText(/Start date/i), '2027-04-10');
    await user.type(within(dialog).getByLabelText(/End date/i), '2027-04-01');
    await user.type(
      within(dialog).getByLabelText(/Description/i),
      'Hands-on quantitative modeling for public programs.'
    );
    await user.click(within(dialog).getByRole('checkbox', { name: /Rahul Verma/i }));

    await user.click(within(dialog).getByRole('button', { name: 'Create course' }));
    expect(
      await within(dialog).findByText(/End date must be on or after the start date/i)
    ).toBeInTheDocument();

    await user.clear(within(dialog).getByLabelText(/End date/i));
    await user.type(within(dialog).getByLabelText(/End date/i), '2027-04-20');
    await user.click(within(dialog).getByRole('button', { name: 'Create course' }));

    expect(await screen.findByText('Applied Policy Modeling')).toBeInTheDocument();

    const publishButtons = screen.getAllByRole('button', { name: 'Publish' });
    await user.click(publishButtons[0]);

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Archive' }).length).toBeGreaterThanOrEqual(2);
    });
  });
});
