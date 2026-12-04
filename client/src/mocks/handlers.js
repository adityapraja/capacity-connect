import { http, HttpResponse } from 'msw';
import { mockDb } from './data.js';

const API_BASE = '*/api/v1';

const delay = (ms = 200) => new Promise(resolve => setTimeout(resolve, ms));

function ok(data, message, status = 200) {
  const body = { success: true, data };
  if (message) body.message = message;
  return HttpResponse.json(body, { status });
}

function paginated(items, page = 1, limit = 20) {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const slice = items.slice((page - 1) * limit, page * limit);
  return HttpResponse.json({
    success: true,
    data: slice,
    meta: {
      page,
      limit,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
  });
}

function fail(status, code, message, details) {
  return HttpResponse.json(
    {
      success: false,
      error: {
        code,
        message,
        ...(details ? { details } : {}),
        requestId: 'msw-req-1',
      },
    },
    { status }
  );
}

function findUser(id) {
  return mockDb.users.find(u => u.id === id && !u.isDeleted);
}

function profileSubresourceHandlers(section) {
  const base = `${API_BASE}/profiles/me/${section}`;
  return [
    http.post(base, async ({ request }) => {
      const body = await request.json();
      const profile = mockDb.profiles[mockDb.users[1].id];
      const item = { id: `${section[0]}${Date.now()}`, ...body };
      profile[section] = [...(profile[section] || []), item];
      return ok(item, `${section} item added`, 201);
    }),
    http.patch(`${base}/:itemId`, async ({ params, request }) => {
      const body = await request.json();
      const profile = mockDb.profiles[mockDb.users[1].id];
      const list = profile[section] || [];
      const idx = list.findIndex(item => item.id === params.itemId);
      if (idx === -1) return fail(404, 'NOT_FOUND', 'Profile item not found');
      list[idx] = { ...list[idx], ...body };
      return ok(list[idx], `${section} item updated`);
    }),
    http.delete(`${base}/:itemId`, ({ params }) => {
      const profile = mockDb.profiles[mockDb.users[1].id];
      const list = profile[section] || [];
      const idx = list.findIndex(item => item.id === params.itemId);
      if (idx === -1) return fail(404, 'NOT_FOUND', 'Profile item not found');
      list.splice(idx, 1);
      return ok({ deleted: true }, `${section} item removed`);
    }),
  ];
}

export const handlers = [
  // Auth (§13)
  http.post(`${API_BASE}/auth/register`, async ({ request }) => {
    const body = await request.json();
    const exists = mockDb.users.some(u => u.email === body.email?.toLowerCase());
    if (exists) {
      return fail(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
    }
    return ok(
      { id: '665f00000000000000000099', status: 'pending' },
      'Registration successful. Awaiting admin approval.',
      201
    );
  }),

  http.post(`${API_BASE}/auth/login`, async ({ request }) => {
    const body = await request.json();
    const user = mockDb.users.find(u => u.email === body.email?.toLowerCase());
    if (!user) {
      return fail(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }
    if (user.status === 'pending') {
      return fail(403, 'ACCOUNT_PENDING', 'Your account is awaiting approval.');
    }
    if (user.status === 'rejected') {
      return fail(403, 'ACCOUNT_REJECTED', 'Your account registration was rejected.');
    }
    if (user.status === 'suspended') {
      return fail(403, 'ACCOUNT_SUSPENDED', 'Your account has been suspended.');
    }
    return ok({
      accessToken: 'mock-access-token',
      expiresIn: 900,
      user,
    });
  }),

  http.post(`${API_BASE}/auth/refresh`, () =>
    ok({ accessToken: 'mock-refreshed-access-token', expiresIn: 900 })
  ),

  http.post(`${API_BASE}/auth/logout`, () => ok({ loggedOut: true }, 'Logged out successfully')),

  http.post(`${API_BASE}/auth/forgot-password`, () =>
    ok({ sent: true }, 'If the email exists, a reset link has been sent.')
  ),

  http.post(`${API_BASE}/auth/reset-password`, () =>
    ok({ reset: true }, 'Password has been reset successfully.')
  ),

  http.patch(`${API_BASE}/auth/change-password`, () =>
    ok({ changed: true }, 'Password changed successfully.')
  ),

  http.get(`${API_BASE}/auth/me`, () => ok(mockDb.users[1])),

  // Profiles (§14)
  http.get(`${API_BASE}/profiles/me`, () => ok(mockDb.profiles[mockDb.users[1].id])),

  http.put(`${API_BASE}/profiles/me`, async ({ request }) => {
    const body = await request.json();
    const updated = { ...mockDb.profiles[mockDb.users[1].id], ...body };
    mockDb.profiles[mockDb.users[1].id] = updated;
    return ok(updated, 'Profile updated successfully');
  }),

  http.patch(`${API_BASE}/profiles/me/avatar`, () => {
    const profile = mockDb.profiles[mockDb.users[1].id];
    profile.avatarUrl = 'https://cdn.example.org/avatars/mock-avatar.png';
    return ok(profile, 'Avatar updated successfully');
  }),

  ...profileSubresourceHandlers('qualifications'),
  ...profileSubresourceHandlers('experience'),
  ...profileSubresourceHandlers('skills'),
  ...profileSubresourceHandlers('certificates'),

  http.get(`${API_BASE}/profiles/:userId`, ({ params }) => {
    const user = findUser(params.userId);
    const profile = mockDb.profiles[params.userId];
    if (!user || !profile) return fail(404, 'NOT_FOUND', 'Profile not found');
    return ok({ ...profile, user: { id: user.id, name: user.name, role: user.role } });
  }),

  // Admin Users (§15)
  http.get(`${API_BASE}/admin/users`, ({ request }) => {
    const url = new URL(request.url);
    const status = url.searchParams.get('status');
    const role = url.searchParams.get('role');
    let filtered = mockDb.users.filter(u => !u.isDeleted);
    if (status) filtered = filtered.filter(u => u.status === status);
    if (role) filtered = filtered.filter(u => u.role === role);
    return paginated(filtered);
  }),

  http.get(`${API_BASE}/admin/users/pending`, () =>
    paginated(mockDb.users.filter(u => !u.isDeleted && u.status === 'pending'))
  ),

  http.get(`${API_BASE}/admin/users/:id`, ({ params }) => {
    const user = findUser(params.id);
    if (!user) return fail(404, 'NOT_FOUND', 'User not found');
    return ok(user);
  }),

  http.post(`${API_BASE}/admin/users/bulk-approve`, async ({ request }) => {
    const { ids = [] } = await request.json();
    let approvedCount = 0;
    for (const id of ids) {
      const user = findUser(id);
      if (user) {
        user.status = 'approved';
        approvedCount += 1;
      }
    }
    return ok({ approvedCount }, 'Users approved successfully');
  }),

  http.patch(`${API_BASE}/admin/users/:id/approve`, ({ params }) => {
    const user = findUser(params.id);
    if (!user) return fail(404, 'NOT_FOUND', 'User not found');
    user.status = 'approved';
    return ok(user, 'User approved successfully');
  }),

  http.patch(`${API_BASE}/admin/users/:id/reject`, async ({ params, request }) => {
    const user = findUser(params.id);
    if (!user) return fail(404, 'NOT_FOUND', 'User not found');
    const body = await request.json().catch(() => ({}));
    user.status = 'rejected';
    user.rejectionReason = body.reason || null;
    return ok(user, 'User rejected');
  }),

  http.patch(`${API_BASE}/admin/users/:id/role`, async ({ params, request }) => {
    const user = findUser(params.id);
    if (!user) return fail(404, 'NOT_FOUND', 'User not found');
    const { role } = await request.json();
    user.role = role;
    return ok(user, 'Role updated successfully');
  }),

  http.patch(`${API_BASE}/admin/users/:id/status`, async ({ params, request }) => {
    const user = findUser(params.id);
    if (!user) return fail(404, 'NOT_FOUND', 'User not found');
    const { status } = await request.json();
    user.status = status;
    return ok(user, 'Status updated successfully');
  }),

  http.delete(`${API_BASE}/admin/users/:id`, ({ params }) => {
    const user = findUser(params.id);
    if (!user) return fail(404, 'NOT_FOUND', 'User not found');
    user.isDeleted = true;
    return ok({ deleted: true }, 'User deleted successfully');
  }),

  // Notifications (§26)
  http.get(`${API_BASE}/notifications`, ({ request }) => {
    const url = new URL(request.url);
    const unreadOnly = url.searchParams.get('unread') === 'true';
    const items = unreadOnly ? mockDb.notifications.filter(n => !n.readAt) : mockDb.notifications;
    return paginated(items);
  }),

  http.patch(`${API_BASE}/notifications/:id/read`, ({ params }) => {
    const item = mockDb.notifications.find(n => n.id === params.id);
    if (!item) return fail(404, 'NOT_FOUND', 'Notification not found');
    item.readAt = new Date().toISOString();
    return ok(item);
  }),

  http.patch(`${API_BASE}/notifications/read-all`, () => {
    const now = new Date().toISOString();
    mockDb.notifications.forEach(n => {
      if (!n.readAt) n.readAt = now;
    });
    return ok({ updatedCount: mockDb.notifications.length });
  }),

  // Admin Analytics (§28)
  http.get(`${API_BASE}/admin/analytics/overview`, () => ok(mockDb.analyticsOverview)),

  http.get(`${API_BASE}/admin/analytics/enrollments`, () =>
    ok([
      { label: 'Week 1', enrollments: 120, completions: 45 },
      { label: 'Week 2', enrollments: 185, completions: 80 },
      { label: 'Week 3', enrollments: 240, completions: 132 },
    ])
  ),

  http.get(`${API_BASE}/admin/analytics/assessments`, () =>
    ok([{ subject: 'Data Analytics', attempts: 210, avgScore: 68.4, passRate: 0.74 }])
  ),

  http.get(`${API_BASE}/admin/analytics/participation`, () =>
    ok([{ course: 'Data Analytics 101', enrolled: 120, active: 98, participationRate: 0.82 }])
  ),

  http.get(`${API_BASE}/admin/analytics/feedback`, () =>
    ok([{ course: 'Data Analytics 101', avgRating: 4.6, count: 48 }])
  ),

  http.get(`${API_BASE}/admin/analytics/certifications`, () =>
    ok([
      { label: 'Week 1', issued: 18 },
      { label: 'Week 2', issued: 32 },
    ])
  ),

  http.get(`${API_BASE}/health`, async () => {
    await delay();
    return ok({ status: 'ok', service: 'capacity-connect-api', uptime: 123 });
  }),

  http.get(`${API_BASE}/courses`, async ({ request }) => {
    await delay();
    const url = new URL(request.url);
    const page = Number(url.searchParams.get('page') || 1);
    const limit = Number(url.searchParams.get('limit') || 20);
    const courses = Array.from({ length: 5 }, (_, i) => ({
      id: `course-${i}`,
      title: `Course ${i + 1}`,
      slug: `course-${i + 1}`,
      description: `Description for course ${i + 1}`,
      subject: { id: 'sub-1', name: 'Test Subject' },
      level: 'beginner',
      status: 'published',
      thumbnailUrl: null,
    }));
    return HttpResponse.json({
      success: true,
      message: 'Success',
      data: courses,
      details: {
        page,
        limit,
        total: courses.length,
        totalPages: 1,
        hasNext: false,
        hasPrev: false,
      },
    });
  }),

  http.get(`${API_BASE}/courses/:id`, async ({ params }) => {
    await delay();
    return ok({
      id: params.id,
      title: 'Test Course',
      description: 'Test course description',
      subject: { id: 'sub-1', name: 'Test Subject' },
      level: 'beginner',
      status: 'published',
      trainers: [{ id: 'trainer-1', name: 'Trainer Name' }],
    });
  }),

  http.get(`${API_BASE}/enrollments/me`, async () => {
    await delay();
    return ok([
      {
        id: 'enr-1',
        course: { id: 'course-1', title: 'Course 1' },
        status: 'enrolled',
        progressPercent: 30,
      },
    ]);
  }),

  http.post(`${API_BASE}/courses/:courseId/enrollments`, async () => {
    await delay();
    return ok({ id: 'enr-new', status: 'enrolled' }, 'Enrolled successfully', 201);
  }),

  http.get(`${API_BASE}/questionnaires`, async () => {
    await delay();
    return ok([
      {
        id: 'q-1',
        title: 'Quiz 1',
        course: 'course-1',
        status: 'published',
        opensAt: new Date().toISOString(),
        deadline: new Date(Date.now() + 86400000).toISOString(),
      },
    ]);
  }),

  http.post(`${API_BASE}/questionnaires/:id/attempts`, async () => {
    await delay();
    return ok({
      id: 'attempt-1',
      questionnaire: 'q-1',
      questions: [
        {
          id: 'q1',
          text: 'Question 1?',
          options: [
            { id: 'a', text: 'A' },
            { id: 'b', text: 'B' },
          ],
        },
        {
          id: 'q2',
          text: 'Question 2?',
          options: [
            { id: 'a', text: 'A' },
            { id: 'b', text: 'B' },
          ],
        },
      ],
      expiresAt: new Date(Date.now() + 1800000).toISOString(),
    });
  }),

  http.get(`${API_BASE}/trainer/dashboard`, async () => {
    await delay();
    return ok({ courses: 3, trainees: 45, pendingQuestionnaires: 2, avgScore: 72.5 });
  }),
];
