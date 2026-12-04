import { beforeAll, afterAll } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { z } from 'zod';
import { PublicLayout, DashboardLayout } from '../index.js';
import { ChartCard, TrendLineChart, DistributionBarChart } from '../../components/charts/index.js';
import { LiveRegion } from '../../components/a11y/index.js';
import { Input } from '../../components/index.js';
import { useZodForm, applyServerValidationErrors } from '../../utils/form.js';
import { server } from '../../mocks/server.js';

function SampleLoginForm({ onSubmitMock, serverError }) {
  const schema = z.object({
    email: z.string().email('Enter a valid email'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
  });

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useZodForm(schema);

  const handleFormSubmit = values => {
    if (serverError) {
      applyServerValidationErrors(serverError, setError);
      return;
    }
    onSubmitMock?.(values);
  };

  return (
    <form onSubmit={handleSubmit(handleFormSubmit)} noValidate>
      <Input label="Email" error={errors.email?.message} {...register('email')} />
      <Input
        label="Password"
        type="password"
        error={errors.password?.message}
        {...register('password')}
      />
      <button type="submit">Submit Form</button>
    </form>
  );
}

describe('M3 Phase 0 Frontend Foundations', () => {
  beforeAll(() => {
    server.listen({ onUnhandledRequest: 'error' });
  });

  afterEach(() => {
    server.resetHandlers();
  });

  afterAll(() => {
    server.close();
  });

  test('PublicLayout renders skip link, navigation landmarks, and auth CTAs', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(
      <PublicLayout currentPath="/courses" onNavigate={onNavigate}>
        <h1>Catalog</h1>
      </PublicLayout>
    );

    expect(screen.getByText('Skip to main content')).toHaveAttribute('href', '#main-content');
    expect(screen.getByRole('main')).toContainElement(screen.getByText('Catalog'));
    expect(screen.getByRole('link', { name: 'Courses' })).toHaveAttribute('aria-current', 'page');

    await user.click(screen.getByRole('link', { name: 'Log in' }));
    expect(onNavigate).toHaveBeenCalledWith('/login');
  });

  test('DashboardLayout renders role-specific sidebar, unread badge, and mobile drawer', async () => {
    const user = userEvent.setup();
    const onLogout = vi.fn();

    render(
      <DashboardLayout
        user={{ name: 'Meera Admin', role: 'admin' }}
        currentPath="/admin/users"
        unreadNotifications={3}
        onLogout={onLogout}
      >
        <div>Admin Content</div>
      </DashboardLayout>
    );

    expect(screen.getByRole('link', { name: 'User Approvals' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(screen.getByText('Audit Logs')).toBeInTheDocument();
    expect(screen.getByLabelText('Notifications, 3 unread')).toBeInTheDocument();

    // Open and close mobile drawer via Escape
    await user.click(screen.getByRole('button', { name: 'Open navigation' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: 'Log out' })[0]);
    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  test('useZodForm validates fields and applyServerValidationErrors maps API details', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<SampleLoginForm />);

    await user.click(screen.getByRole('button', { name: 'Submit Form' }));
    expect(await screen.findByText('Enter a valid email')).toBeInTheDocument();
    expect(screen.getByText('Password must be at least 8 characters')).toBeInTheDocument();

    rerender(
      <SampleLoginForm
        serverError={{
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Request validation failed',
            details: [{ field: 'email', message: 'Email already registered' }],
          },
        }}
      />
    );

    await user.type(screen.getByLabelText('Email'), 'anita@org.in');
    await user.type(screen.getByLabelText('Password'), 'Str0ngPass!');
    await user.click(screen.getByRole('button', { name: 'Submit Form' }));
    expect(await screen.findByText('Email already registered')).toBeInTheDocument();
  });

  test('ChartCard handles loading, error, empty, and chart states; LiveRegion announces status', () => {
    const { rerender } = render(
      <div>
        <LiveRegion message="5 minutes remaining" />
        <ChartCard title="Enrollments" loading />
      </div>
    );
    expect(screen.getByRole('status')).toHaveTextContent('5 minutes remaining');

    rerender(<ChartCard title="Enrollments" error="Network error" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Network error');

    rerender(<ChartCard title="Enrollments" isEmpty emptyTitle="No enrollments yet" />);
    expect(screen.getByText('No enrollments yet')).toBeInTheDocument();

    rerender(
      <ChartCard title="Enrollments">
        <TrendLineChart data={[{ label: 'W1', value: 10 }]} />
        <DistributionBarChart data={[{ label: 'Pass', value: 8 }]} />
      </ChartCard>
    );
    expect(screen.getByText('Enrollments')).toBeInTheDocument();
  });

  test('MSW mock handlers match API.md envelopes for auth, notifications, and analytics', async () => {
    const pendingRes = await fetch('http://localhost:5000/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'pending@org.in', password: 'Str0ngPass!' }),
    });
    expect(pendingRes.status).toBe(403);
    const pendingJson = await pendingRes.json();
    expect(pendingJson.success).toBe(false);
    expect(pendingJson.error.code).toBe('ACCOUNT_PENDING');

    const okRes = await fetch('http://localhost:5000/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'anita@org.in', password: 'Str0ngPass!' }),
    });
    expect(okRes.status).toBe(200);
    const okJson = await okRes.json();
    expect(okJson.success).toBe(true);
    expect(okJson.data.accessToken).toBeDefined();

    const analyticsRes = await fetch('http://localhost:5000/api/v1/admin/analytics/overview');
    const analyticsJson = await analyticsRes.json();
    expect(analyticsJson.success).toBe(true);
    expect(analyticsJson.data.enrollments).toBe(3120);

    const forgotRes = await fetch('http://localhost:5000/api/v1/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'anita@org.in' }),
    });
    expect(forgotRes.status).toBe(200);

    const addSkillRes = await fetch('http://localhost:5000/api/v1/profiles/me/skills', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Python', level: 'intermediate' }),
    });
    expect(addSkillRes.status).toBe(201);
    const addedSkill = await addSkillRes.json();
    const delSkillRes = await fetch(
      `http://localhost:5000/api/v1/profiles/me/skills/${addedSkill.data.id}`,
      { method: 'DELETE' }
    );
    expect(delSkillRes.status).toBe(200);

    const trainerProfileRes = await fetch(
      'http://localhost:5000/api/v1/profiles/665f00000000000000000003'
    );
    expect(trainerProfileRes.status).toBe(200);
    const trainerProfileJson = await trainerProfileRes.json();
    expect(trainerProfileJson.data.user.role).toBe('trainer');
  });
});
