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
    const competencies =
      user.role === 'trainer'
        ? [
            {
              id: 'comp-1',
              subject: { id: 'subj-1', name: 'Data Analytics', code: 'DA101' },
              proficiency: 5,
              yearsOfExperience: 7,
              verified: true,
            },
          ]
        : undefined;
    return ok({
      ...profile,
      user: { id: user.id, name: user.name, role: user.role, organization: user.organization },
      ...(competencies ? { competencies } : {}),
    });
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

  // Subjects (§16)
  http.get(`${API_BASE}/subjects`, ({ request }) => {
    const url = new URL(request.url);
    const page = Number(url.searchParams.get('page') || 1);
    const limit = Number(url.searchParams.get('limit') || 20);
    const isActive = url.searchParams.get('isActive');
    const q = url.searchParams.get('q')?.toLowerCase();

    let items = [...mockDb.subjects];
    if (isActive === 'true') items = items.filter(s => s.isActive);
    if (isActive === 'false') items = items.filter(s => !s.isActive);
    if (q) {
      items = items.filter(
        s =>
          s.name.toLowerCase().includes(q) ||
          s.code.toLowerCase().includes(q) ||
          (s.description || '').toLowerCase().includes(q)
      );
    }
    return paginated(items, page, limit);
  }),

  http.post(`${API_BASE}/subjects`, async ({ request }) => {
    const body = await request.json();
    const code = String(body.code || '').toUpperCase();
    if (mockDb.subjects.some(s => s.code === code)) {
      return fail(409, 'CONFLICT', `Subject code "${code}" already exists.`);
    }
    const created = {
      id: `665a0000000000000000${Date.now().toString().slice(-4)}`,
      name: body.name,
      code,
      description: body.description || '',
      parent: null,
      isActive: true,
    };
    mockDb.subjects.push(created);
    return ok(created, 'Subject created successfully', 201);
  }),

  http.patch(`${API_BASE}/subjects/:id`, async ({ params, request }) => {
    const body = await request.json();
    const subject = mockDb.subjects.find(s => s.id === params.id);
    if (!subject) return fail(404, 'NOT_FOUND', 'Subject not found');
    Object.assign(subject, {
      ...body,
      ...(body.code ? { code: String(body.code).toUpperCase() } : {}),
    });
    return ok(subject, 'Subject updated successfully');
  }),

  http.delete(`${API_BASE}/subjects/:id`, ({ params }) => {
    const subject = mockDb.subjects.find(s => s.id === params.id);
    if (!subject) return fail(404, 'NOT_FOUND', 'Subject not found');
    subject.isActive = false;
    return ok({ deactivated: true, id: subject.id }, 'Subject deactivated successfully');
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
    await delay(50);
    return ok({ status: 'ok', service: 'capacity-connect-api', uptime: 123 });
  }),

  // Courses (§17)
  http.get(`${API_BASE}/courses`, async ({ request }) => {
    const url = new URL(request.url);
    const page = Number(url.searchParams.get('page') || 1);
    const limit = Number(url.searchParams.get('limit') || 20);
    const subject = url.searchParams.get('subject');
    const level = url.searchParams.get('level');
    const status = url.searchParams.get('status');
    const q = url.searchParams.get('q')?.toLowerCase();

    let items = mockDb.courses.filter(c => !c.isDeleted);
    if (subject) items = items.filter(c => (c.subject?.id || c.subject) === subject);
    if (level) items = items.filter(c => c.level === level);
    if (status) items = items.filter(c => c.status === status);
    if (q) {
      items = items.filter(
        c =>
          c.title.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          (c.tags || []).some(t => t.toLowerCase().includes(q))
      );
    }
    return paginated(items, page, limit);
  }),

  http.get(`${API_BASE}/courses/:id`, async ({ params }) => {
    const course = mockDb.courses.find(c => c.id === params.id && !c.isDeleted);
    if (!course) return fail(404, 'NOT_FOUND', 'Course not found.');
    return ok(course);
  }),

  http.post(`${API_BASE}/courses`, async ({ request }) => {
    const body = await request.json();
    const subject = mockDb.subjects.find(s => s.id === body.subject) || mockDb.subjects[0];
    const trainers = (body.trainers || [])
      .map(id => findUser(id))
      .filter(Boolean)
      .map(t => ({ id: t.id, name: t.name, email: t.email, organization: t.organization }));
    const created = {
      id: `665c0000000000000000${Date.now().toString().slice(-4)}`,
      ...body,
      slug: String(body.title || 'course')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-'),
      subject,
      trainers,
      enrolledCount: 0,
      status: body.status || 'draft',
      isDeleted: false,
    };
    mockDb.courses.unshift(created);
    return ok(created, 'Course created successfully', 201);
  }),

  http.patch(`${API_BASE}/courses/:id`, async ({ params, request }) => {
    const body = await request.json();
    const course = mockDb.courses.find(c => c.id === params.id && !c.isDeleted);
    if (!course) return fail(404, 'NOT_FOUND', 'Course not found.');
    if (body.subject) {
      course.subject = mockDb.subjects.find(s => s.id === body.subject) || course.subject;
    }
    if (body.trainers) {
      course.trainers = body.trainers
        .map(id => findUser(id))
        .filter(Boolean)
        .map(t => ({ id: t.id, name: t.name, email: t.email, organization: t.organization }));
    }
    Object.assign(course, {
      ...body,
      subject: course.subject,
      trainers: course.trainers,
    });
    return ok(course, 'Course updated successfully');
  }),

  http.patch(`${API_BASE}/courses/:id/status`, async ({ params, request }) => {
    const { status } = await request.json();
    const course = mockDb.courses.find(c => c.id === params.id && !c.isDeleted);
    if (!course) return fail(404, 'NOT_FOUND', 'Course not found.');
    course.status = status;
    return ok(course, 'Course status updated successfully');
  }),

  http.put(`${API_BASE}/courses/:id/trainers`, async ({ params, request }) => {
    const { trainerIds = [] } = await request.json();
    const course = mockDb.courses.find(c => c.id === params.id && !c.isDeleted);
    if (!course) return fail(404, 'NOT_FOUND', 'Course not found.');
    course.trainers = trainerIds
      .map(id => findUser(id))
      .filter(Boolean)
      .map(t => ({ id: t.id, name: t.name, email: t.email, organization: t.organization }));
    return ok(course, 'Course trainers updated successfully');
  }),

  http.delete(`${API_BASE}/courses/:id`, ({ params }) => {
    const course = mockDb.courses.find(c => c.id === params.id && !c.isDeleted);
    if (!course) return fail(404, 'NOT_FOUND', 'Course not found.');
    course.isDeleted = true;
    return ok({ deleted: true, id: course.id }, 'Course deleted successfully');
  }),

  http.get(`${API_BASE}/enrollments/me`, async () => {
    await delay(50);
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
    await delay(50);
    return ok({ id: 'enr-new', status: 'enrolled' }, 'Enrolled successfully', 201);
  }),

  http.get(`${API_BASE}/questionnaires`, async () => {
    await delay(50);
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
    await delay(50);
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
    await delay(50);
    return ok({ courses: 3, trainees: 45, pendingQuestionnaires: 2, avgScore: 72.5 });
  }),
];
