import { http, HttpResponse } from 'msw';

const delay = (ms = 200) => new Promise((r) => setTimeout(r, ms));

const success = (data, message = 'Success', status = 200) =>
  HttpResponse.json({ success: true, message, data }, { status });

const error = (code, message, status = 400, details = null) =>
  HttpResponse.json({ success: false, error: { code, message, details } }, { status });

export const handlers = [
  http.get('/api/v1/health', async () => {
    await delay();
    return success({ status: 'ok', service: 'capacity-connect-api', uptime: 123 });
  }),

  http.post('/api/v1/auth/login', async ({ request }) => {
    await delay();
    const body = await request.json();
    if (body.email === 'admin@test.com' && body.password === 'password') {
      return success({
        accessToken: 'mock-access-token',
        expiresIn: 900,
        user: { id: '1', name: 'Admin User', role: 'admin', status: 'approved' },
      });
    }
    if (body.email === 'trainer@test.com' && body.password === 'password') {
      return success({
        accessToken: 'mock-access-token',
        expiresIn: 900,
        user: { id: '2', name: 'Trainer User', role: 'trainer', status: 'approved' },
      });
    }
    if (body.email === 'trainee@test.com' && body.password === 'password') {
      return success({
        accessToken: 'mock-access-token',
        expiresIn: 900,
        user: { id: '3', name: 'Trainee User', role: 'trainee', status: 'approved' },
      });
    }
    return error('INVALID_CREDENTIALS', 'Invalid email or password', 401);
  }),

  http.post('/api/v1/auth/register', async () => {
    await delay();
    return success({ id: 'new-user', status: 'pending' }, 'Registration successful. Awaiting admin approval.', 201);
  }),

  http.post('/api/v1/auth/refresh', async () => {
    await delay();
    return success({ accessToken: 'new-mock-access-token', expiresIn: 900, user: { id: '1', role: 'admin' } });
  }),

  http.get('/api/v1/auth/me', async ({ request }) => {
    await delay();
    const auth = request.headers.get('authorization');
    if (!auth) return error('UNAUTHENTICATED', 'Access token required', 401);
    return success({ id: '1', name: 'Test User', role: 'admin', status: 'approved' });
  }),

  http.get('/api/v1/courses', async ({ request }) => {
    await delay();
    const url = new URL(request.url);
    const page = Number(url.searchParams.get('page') || 1);
    const limit = Number(url.searchParams.get('limit') || 20);
    return success(
      Array.from({ length: 5 }, (_, i) => ({
        id: `course-${i}`,
        title: `Course ${i + 1}`,
        slug: `course-${i + 1}`,
        description: `Description for course ${i + 1}`,
        subject: { id: 'sub-1', name: 'Test Subject' },
        level: 'beginner',
        status: 'published',
        thumbnailUrl: null,
      })),
      'Success',
      200,
      { page, limit, total: 5, totalPages: 1, hasNext: false, hasPrev: false }
    );
  }),

  http.get('/api/v1/courses/:id', async ({ params }) => {
    await delay();
    return success({
      id: params.id,
      title: 'Test Course',
      description: 'Test course description',
      subject: { id: 'sub-1', name: 'Test Subject' },
      level: 'beginner',
      status: 'published',
      trainers: [{ id: 'trainer-1', name: 'Trainer Name' }],
    });
  }),

  http.get('/api/v1/enrollments/me', async () => {
    await delay();
    return success([
      { id: 'enr-1', course: { id: 'course-1', title: 'Course 1' }, status: 'enrolled', progressPercent: 30 },
    ]);
  }),

  http.post('/api/v1/courses/:courseId/enrollments', async () => {
    await delay();
    return success({ id: 'enr-new', status: 'enrolled' }, 'Enrolled successfully', 201);
  }),

  http.get('/api/v1/questionnaires', async () => {
    await delay();
    return success([
      { id: 'q-1', title: 'Quiz 1', course: 'course-1', status: 'published', opensAt: new Date().toISOString(), deadline: new Date(Date.now() + 86400000).toISOString() },
    ]);
  }),

  http.post('/api/v1/questionnaires/:id/attempts', async () => {
    await delay();
    return success({
      id: 'attempt-1',
      questionnaire: 'q-1',
      questions: [
        { id: 'q1', text: 'Question 1?', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }] },
        { id: 'q2', text: 'Question 2?', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }] },
      ],
      expiresAt: new Date(Date.now() + 1800000).toISOString(),
    });
  }),

  http.get('/api/v1/trainer/dashboard', async () => {
    await delay();
    return success({
      courses: 3,
      trainees: 45,
      pendingQuestionnaires: 2,
      avgScore: 72.5,
    });
  }),

  http.get('/api/v1/admin/analytics/overview', async () => {
    await delay();
    return success({
      users: { trainee: 100, trainer: 10, admin: 2, pending: 5 },
      courses: { published: 20, draft: 5 },
      enrollments: 500,
      assessments: { conducted: 30, avgScore: 68.4, passRate: 0.74 },
      certificates: 120,
      participationRate: 0.82,
    });
  }),
];