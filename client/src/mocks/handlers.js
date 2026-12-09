import { http, HttpResponse } from 'msw';
import { mockDb } from './data.js';

const API_BASE = '*/api/v1';

let mockSessionUser = null;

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

function hydrateCompetency(record) {
  const trainer = findUser(record.trainer);
  const subject = mockDb.subjects.find(s => s.id === record.subject);
  return {
    ...record,
    trainer: trainer
      ? {
          id: trainer.id,
          name: trainer.name,
          email: trainer.email,
          organization: trainer.organization,
        }
      : record.trainer,
    subject: subject
      ? { id: subject.id, name: subject.name, code: subject.code, isActive: subject.isActive }
      : record.subject,
  };
}

function scoreCompetency(record) {
  const raw =
    0.5 * (Math.min(5, record.proficiency || 0) / 5) +
    0.2 * (Math.min(10, record.yearsOfExperience || 0) / 10) +
    0.2 * (Math.min(5, record.avgRating || 0) / 5) +
    0.1 * (record.verified ? 1 : 0);
  return Number(raw.toFixed(3));
}

function isAnnouncementActive(item, now = new Date()) {
  if (!item.isPublished) return false;
  if (item.publishAt && new Date(item.publishAt) > now) return false;
  if (item.expiresAt && new Date(item.expiresAt) <= now) return false;
  return true;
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
    mockSessionUser = user;
    return ok({
      accessToken: 'mock-access-token',
      expiresIn: 900,
      user,
    });
  }),

  http.post(`${API_BASE}/auth/refresh`, () => {
    if (!mockSessionUser) {
      return fail(401, 'UNAUTHENTICATED', 'No active session');
    }
    return ok({
      accessToken: 'mock-refreshed-access-token',
      expiresIn: 900,
      user: mockSessionUser,
    });
  }),

  http.post(`${API_BASE}/auth/logout`, () => {
    mockSessionUser = null;
    return ok({ loggedOut: true }, 'Logged out successfully');
  }),

  http.post(`${API_BASE}/auth/forgot-password`, () =>
    ok({ sent: true }, 'If the email exists, a reset link has been sent.')
  ),

  http.post(`${API_BASE}/auth/reset-password`, () =>
    ok({ reset: true }, 'Password has been reset successfully.')
  ),

  http.patch(`${API_BASE}/auth/change-password`, () =>
    ok({ changed: true }, 'Password changed successfully.')
  ),

  http.post(`${API_BASE}/auth/verify-email`, async ({ request }) => {
    const body = await request.json();
    if (!body?.token || body.token === 'invalid-token') {
      return fail(400, 'BAD_REQUEST', 'Invalid or expired email verification token.');
    }
    if (mockSessionUser) {
      mockSessionUser = { ...mockSessionUser, emailVerified: true };
    }
    return ok({ emailVerified: true }, 'Email address verified successfully.');
  }),

  http.post(`${API_BASE}/auth/resend-verification`, () => {
    if (mockSessionUser?.emailVerified) {
      return ok({ alreadyVerified: true, sent: false }, 'Email is already verified.');
    }
    return ok({ sent: true }, 'Verification link sent.');
  }),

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

  // Audit Logs (§28)
  http.get(`${API_BASE}/admin/audit-logs`, ({ request }) => {
    const url = new URL(request.url);
    const page = Number(url.searchParams.get('page') || 1);
    const limit = Number(url.searchParams.get('limit') || 20);
    const action = url.searchParams.get('action')?.toLowerCase();
    const entityType = url.searchParams.get('entityType');
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');

    let items = [...mockDb.auditLogs];
    if (action) items = items.filter(l => l.action.toLowerCase().includes(action));
    if (entityType) items = items.filter(l => l.entityType === entityType);
    if (from) items = items.filter(l => new Date(l.createdAt) >= new Date(from));
    if (to) items = items.filter(l => new Date(l.createdAt) <= new Date(to));
    return paginated(items, page, limit);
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

  // Uploads (§29)
  http.post(`${API_BASE}/uploads/presign`, async ({ request }) => {
    const body = await request.json();
    const safeName = String(body.fileName || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');
    const fileKey = `${body.purpose || 'library'}/665f00000000000000000003/${Date.now()}-${safeName}`;
    return ok({
      stub: true,
      uploadUrl: `https://storage.local.stub/upload/${encodeURIComponent(fileKey)}`,
      fileKey,
      mimeType: body.mimeType,
      sizeBytes: body.sizeBytes,
      expiresIn: 300,
    });
  }),

  // Competency (§24)
  http.get(`${API_BASE}/competency/match`, ({ request }) => {
    const url = new URL(request.url);
    const subjectId = url.searchParams.get('subject');
    const limit = Number(url.searchParams.get('limit') || 10);
    const matches = mockDb.competencies
      .filter(c => c.subject === subjectId)
      .map(c => {
        const trainer = findUser(c.trainer);
        if (!trainer || trainer.role !== 'trainer' || trainer.status !== 'approved') return null;
        return {
          id: c.id,
          trainer: {
            id: trainer.id,
            name: trainer.name,
            email: trainer.email,
            organization: trainer.organization,
          },
          score: scoreCompetency(c),
          proficiency: c.proficiency,
          yearsOfExperience: c.yearsOfExperience || 0,
          avgRating: c.avgRating || 0,
          ratingCount: c.ratingCount || 0,
          verified: Boolean(c.verified),
          certifications: c.certifications || [],
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
    return ok(matches);
  }),

  http.get(`${API_BASE}/competency/recommendations`, ({ request }) => {
    const url = new URL(request.url);
    const limit = Number(url.searchParams.get('limit') || 6);
    const traineeProfile = mockDb.profiles[mockDb.users[1].id] || {};
    const skills = (traineeProfile.skills || []).map(s => String(s.name || '').toLowerCase());
    const interests = (traineeProfile.interests || []).map(i => String(i || '').toLowerCase());
    const enrolledIds = new Set(
      (mockDb.enrollments || []).map(e => String(e.course?.id || e.course))
    );
    const published = mockDb.courses.filter(
      c => !c.isDeleted && c.status === 'published' && !enrolledIds.has(String(c.id))
    );
    const scored = published.map(course => {
      const hay = [course.title, course.description, course.subject?.name, ...(course.tags || [])]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      const matchedSkills = [...skills, ...interests].filter(term => term && hay.includes(term));
      return {
        course,
        score: matchedSkills.length * 2 + (course.isFeatured ? 0.5 : 0),
        matchedSkills,
        reason: matchedSkills.length ? 'skill_match' : 'featured',
      };
    });
    const matches = scored.filter(s => s.matchedSkills.length > 0);
    const result = (matches.length ? matches : scored).slice(0, limit);
    return ok(result);
  }),

  http.get(`${API_BASE}/competency/matrix`, () => {
    const subjects = mockDb.subjects.filter(s => s.isActive);
    const trainers = mockDb.users.filter(
      u => u.role === 'trainer' && u.status === 'approved' && !u.isDeleted
    );

    const trainerRows = trainers.map(t => {
      const competencies = {};
      let competencyCount = 0;
      for (const s of subjects) {
        const cell = mockDb.competencies.find(c => c.trainer === t.id && c.subject === s.id);
        if (cell) {
          competencies[s.id] = {
            id: cell.id,
            proficiency: cell.proficiency,
            yearsOfExperience: cell.yearsOfExperience || 0,
            verified: Boolean(cell.verified),
            certifications: cell.certifications || [],
            evidenceUrls: cell.evidenceUrls || [],
            notes: cell.notes || '',
          };
          competencyCount += 1;
        } else {
          competencies[s.id] = null;
        }
      }
      return {
        id: t.id,
        name: t.name,
        email: t.email,
        organization: t.organization,
        competencyCount,
        competencies,
      };
    });

    const gaps = subjects
      .map(s => {
        const matching = mockDb.competencies.filter(c => c.subject === s.id);
        const verifiedCount = matching.filter(c => c.verified).length;
        if (matching.length > 0 && verifiedCount > 0) return null;
        return {
          subject: { id: s.id, name: s.name, code: s.code, isActive: s.isActive },
          declaredCount: matching.length,
          verifiedCount,
          reason: matching.length === 0 ? 'no_trainers' : 'unverified_only',
        };
      })
      .filter(Boolean);

    return ok({ subjects, trainers: trainerRows, gaps });
  }),

  http.get(`${API_BASE}/competency`, ({ request }) => {
    const url = new URL(request.url);
    const trainerFilter = url.searchParams.get('trainer');
    const subjectFilter = url.searchParams.get('subject');
    let list = mockDb.competencies.map(hydrateCompetency);
    if (trainerFilter) {
      list = list.filter(c => (c.trainer?.id || c.trainer) === trainerFilter);
    }
    if (subjectFilter) {
      list = list.filter(c => (c.subject?.id || c.subject) === subjectFilter);
    }
    return paginated(list);
  }),

  http.post(`${API_BASE}/competency`, async ({ request }) => {
    const body = await request.json();
    const trainerId = body.trainer || '665f00000000000000000003';
    if (mockDb.competencies.some(c => c.trainer === trainerId && c.subject === body.subject)) {
      return fail(409, 'CONFLICT', 'Competency for this trainer and subject already exists.');
    }
    const created = {
      id: `665e0000000000000000${Date.now().toString().slice(-4)}`,
      trainer: trainerId,
      subject: body.subject,
      proficiency: body.proficiency,
      yearsOfExperience: body.yearsOfExperience ?? 0,
      certifications: body.certifications || [],
      evidenceUrls: body.evidenceUrls || [],
      notes: body.notes || '',
      verified: false,
      avgRating: 0,
      ratingCount: 0,
    };
    mockDb.competencies.push(created);
    return ok(hydrateCompetency(created), 'Competency declared successfully', 201);
  }),

  http.patch(`${API_BASE}/competency/:id/verify`, async ({ params, request }) => {
    const body = await request.json();
    const item = mockDb.competencies.find(c => c.id === params.id);
    if (!item) return fail(404, 'NOT_FOUND', 'Competency record not found.');
    item.verified = Boolean(body.verified);
    if (body.notes !== undefined) item.notes = body.notes;
    return ok(hydrateCompetency(item), 'Competency verification updated');
  }),

  http.patch(`${API_BASE}/competency/:id`, async ({ params, request }) => {
    const body = await request.json();
    const item = mockDb.competencies.find(c => c.id === params.id);
    if (!item) return fail(404, 'NOT_FOUND', 'Competency record not found.');
    Object.assign(item, body, { verified: false });
    return ok(hydrateCompetency(item), 'Competency updated successfully');
  }),

  http.delete(`${API_BASE}/competency/:id`, ({ params }) => {
    const idx = mockDb.competencies.findIndex(c => c.id === params.id);
    if (idx === -1) return fail(404, 'NOT_FOUND', 'Competency record not found.');
    mockDb.competencies.splice(idx, 1);
    return ok({ deleted: true, id: params.id }, 'Competency deleted successfully');
  }),

  // Library Items (§22)
  http.get(`${API_BASE}/library-items/mine`, ({ request }) => {
    const url = new URL(request.url);
    const page = Number(url.searchParams.get('page') || 1);
    const limit = Number(url.searchParams.get('limit') || 20);
    const type = url.searchParams.get('type');
    const subject = url.searchParams.get('subject');
    const q = url.searchParams.get('q')?.toLowerCase();

    let items = mockDb.libraryItems.filter(
      i => (i.uploadedBy?.id || i.uploadedBy) === '665f00000000000000000003'
    );
    if (type) items = items.filter(i => i.type === type);
    if (subject) items = items.filter(i => (i.subject?.id || i.subject) === subject);
    if (q) {
      items = items.filter(
        i =>
          i.title.toLowerCase().includes(q) ||
          (i.description || '').toLowerCase().includes(q) ||
          (i.tags || []).some(t => t.toLowerCase().includes(q))
      );
    }
    return paginated(items, page, limit);
  }),

  http.get(`${API_BASE}/library-items`, ({ request }) => {
    const url = new URL(request.url);
    const page = Number(url.searchParams.get('page') || 1);
    const limit = Number(url.searchParams.get('limit') || 20);
    const type = url.searchParams.get('type');
    const subject = url.searchParams.get('subject');
    const q = url.searchParams.get('q')?.toLowerCase();

    const includeHidden = url.searchParams.get('includeHidden') === 'true';
    const isHiddenParam = url.searchParams.get('isHidden');

    let items = [...mockDb.libraryItems];
    if (isHiddenParam === 'true') {
      items = items.filter(i => Boolean(i.isHidden));
    } else if (isHiddenParam === 'false' || !includeHidden) {
      items = items.filter(i => !i.isHidden);
    }
    if (type) items = items.filter(i => i.type === type);
    if (subject) items = items.filter(i => (i.subject?.id || i.subject) === subject);
    if (q) {
      items = items.filter(
        i =>
          i.title.toLowerCase().includes(q) ||
          (i.description || '').toLowerCase().includes(q) ||
          (i.tags || []).some(t => t.toLowerCase().includes(q))
      );
    }
    return paginated(items, page, limit);
  }),

  http.get(`${API_BASE}/library-items/:id/download`, ({ params }) => {
    const item = mockDb.libraryItems.find(i => i.id === params.id);
    if (!item) return fail(404, 'NOT_FOUND', 'Library item not found.');
    item.downloads = (item.downloads || 0) + 1;
    return ok({
      stub: Boolean(item.file),
      external: Boolean(item.externalUrl),
      url:
        item.externalUrl ||
        `https://storage.local.stub/download/${encodeURIComponent(item.file?.key || 'file')}`,
      downloads: item.downloads,
      expiresIn: 300,
    });
  }),

  http.post(`${API_BASE}/library-items/:id/complete`, ({ params }) => {
    const item = mockDb.libraryItems.find(i => i.id === params.id);
    if (!item) return fail(404, 'NOT_FOUND', 'Library item not found.');
    const courseId = item.course?.id || item.course;
    const enrollment = mockDb.enrollments.find(e => (e.course?.id || e.course) === courseId);
    if (enrollment && !enrollment.completedResources.includes(item.id)) {
      enrollment.completedResources.push(item.id);
    }
    return ok(
      {
        completed: true,
        itemId: item.id,
        enrollmentId: enrollment?.id || 'enr-1',
        completedResources: enrollment?.completedResources || [item.id],
      },
      'Resource marked as complete'
    );
  }),

  http.get(`${API_BASE}/library-items/:id`, ({ params }) => {
    const item = mockDb.libraryItems.find(i => i.id === params.id);
    if (!item) return fail(404, 'NOT_FOUND', 'Library item not found.');
    item.views = (item.views || 0) + 1;
    return ok(item);
  }),

  http.post(`${API_BASE}/library-items`, async ({ request }) => {
    const body = await request.json();
    const subject = mockDb.subjects.find(s => s.id === body.subject) || mockDb.subjects[0];
    const course = body.course ? mockDb.courses.find(c => c.id === body.course) || null : null;
    const uploader = findUser('665f00000000000000000003');
    const created = {
      id: `665d0000000000000000${Date.now().toString().slice(-4)}`,
      ...body,
      subject,
      course,
      uploadedBy: {
        id: uploader.id,
        name: uploader.name,
        email: uploader.email,
        role: uploader.role,
      },
      views: 0,
      downloads: 0,
      isFeatured: Boolean(body.isFeatured),
      isHidden: false,
    };
    mockDb.libraryItems.unshift(created);
    mockDb.announcements.unshift({
      id: `665b0000000000000000${Date.now().toString().slice(-4)}`,
      type: 'new_content',
      title: `New ${created.type}: ${created.title}`,
      body: created.description || `Added by ${uploader.name}`,
      link: '/library',
      refModel: 'LibraryItem',
      refId: created.id,
      pinned: false,
      publishAt: new Date().toISOString(),
      expiresAt: null,
      isPublished: false,
      publishedBy: created.uploadedBy,
    });
    return ok(created, 'Library item created successfully', 201);
  }),

  http.patch(`${API_BASE}/library-items/:id`, async ({ params, request }) => {
    const body = await request.json();
    const item = mockDb.libraryItems.find(i => i.id === params.id);
    if (!item) return fail(404, 'NOT_FOUND', 'Library item not found.');
    const subject = body.subject
      ? mockDb.subjects.find(s => s.id === body.subject) || item.subject
      : item.subject;
    const course =
      body.course === null
        ? null
        : body.course
          ? mockDb.courses.find(c => c.id === body.course) || item.course
          : item.course;
    Object.assign(item, body, { subject, course });
    return ok(item, 'Library item updated successfully');
  }),

  http.delete(`${API_BASE}/library-items/:id`, ({ params }) => {
    const idx = mockDb.libraryItems.findIndex(i => i.id === params.id);
    if (idx === -1) return fail(404, 'NOT_FOUND', 'Library item not found.');
    mockDb.libraryItems.splice(idx, 1);
    return ok({ deleted: true, id: params.id }, 'Library item deleted successfully');
  }),

  // Announcements & Home (§25)
  http.get(`${API_BASE}/home`, () => {
    const now = new Date();
    const active = mockDb.announcements.filter(a => isAnnouncementActive(a, now));
    return ok({
      pinnedAnnouncements: active.filter(a => a.pinned),
      announcements: active,
      achievements: active.filter(a => a.type === 'achievement'),
      newContent: active.filter(a => a.type === 'new_content'),
      featuredCourses: (() => {
        const published = mockDb.courses.filter(c => !c.isDeleted && c.status === 'published');
        const featured = published.filter(c => c.isFeatured);
        return featured.length ? featured : published;
      })(),
      stats: {
        courses: mockDb.courses.filter(c => !c.isDeleted && c.status === 'published').length,
        subjects: mockDb.subjects.filter(s => s.isActive).length,
        trainers: mockDb.users.filter(u => u.role === 'trainer' && u.status === 'approved').length,
        learners: 820,
        enrollments: 3120,
        certificates: 540,
        resources: mockDb.libraryItems.length,
      },
    });
  }),

  http.get(`${API_BASE}/announcements`, ({ request }) => {
    const url = new URL(request.url);
    const page = Number(url.searchParams.get('page') || 1);
    const limit = Number(url.searchParams.get('limit') || 20);
    const includeScheduled = url.searchParams.get('includeScheduled') === 'true';
    const type = url.searchParams.get('type');
    const q = url.searchParams.get('q')?.toLowerCase();
    const now = new Date();

    let items = [...mockDb.announcements];
    if (!includeScheduled) items = items.filter(a => isAnnouncementActive(a, now));
    if (type) items = items.filter(a => a.type === type);
    if (q) {
      items = items.filter(
        a => a.title.toLowerCase().includes(q) || (a.body || '').toLowerCase().includes(q)
      );
    }
    return paginated(items, page, limit);
  }),

  http.get(`${API_BASE}/announcements/:id`, ({ params }) => {
    const item = mockDb.announcements.find(a => a.id === params.id);
    if (!item) return fail(404, 'NOT_FOUND', 'Announcement not found.');
    return ok(item);
  }),

  http.post(`${API_BASE}/announcements`, async ({ request }) => {
    const body = await request.json();
    const created = {
      id: `665b0000000000000000${Date.now().toString().slice(-4)}`,
      ...body,
      publishAt: body.publishAt || new Date().toISOString(),
      expiresAt: body.expiresAt || null,
      isPublished: body.isPublished !== false,
      publishedBy: mockDb.users[0],
    };
    mockDb.announcements.unshift(created);
    return ok(created, 'Announcement created successfully', 201);
  }),

  http.patch(`${API_BASE}/announcements/:id`, async ({ params, request }) => {
    const body = await request.json();
    const item = mockDb.announcements.find(a => a.id === params.id);
    if (!item) return fail(404, 'NOT_FOUND', 'Announcement not found.');
    Object.assign(item, body);
    return ok(item, 'Announcement updated successfully');
  }),

  http.delete(`${API_BASE}/announcements/:id`, ({ params }) => {
    const idx = mockDb.announcements.findIndex(a => a.id === params.id);
    if (idx === -1) return fail(404, 'NOT_FOUND', 'Announcement not found.');
    mockDb.announcements.splice(idx, 1);
    return ok({ deleted: true, id: params.id }, 'Announcement deleted successfully');
  }),

  // Notifications (§26)
  http.get(`${API_BASE}/notifications`, ({ request }) => {
    const url = new URL(request.url);
    const unreadOnly = url.searchParams.get('unread') === 'true';
    const page = Number(url.searchParams.get('page') || 1);
    const limit = Number(url.searchParams.get('limit') || 20);
    const unreadCount = mockDb.notifications.filter(n => !n.readAt).length;
    const items = unreadOnly ? mockDb.notifications.filter(n => !n.readAt) : mockDb.notifications;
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
        unreadCount,
      },
    });
  }),

  http.patch(`${API_BASE}/notifications/read-all`, () => {
    const now = new Date().toISOString();
    let updatedCount = 0;
    mockDb.notifications.forEach(n => {
      if (!n.readAt) {
        n.readAt = now;
        updatedCount += 1;
      }
    });
    return ok({ updatedCount });
  }),

  http.patch(`${API_BASE}/notifications/:id/read`, ({ params }) => {
    const item = mockDb.notifications.find(n => n.id === params.id);
    if (!item) return fail(404, 'NOT_FOUND', 'Notification not found');
    item.readAt = new Date().toISOString();
    return ok(item);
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

  http.get(`${API_BASE}/admin/reports/:type/export`, ({ params, request }) => {
    const url = new URL(request.url);
    const format = url.searchParams.get('format') || 'csv';
    if (format === 'pdf') {
      return new HttpResponse('%PDF-1.4\n%%EOF', {
        status: 200,
        headers: { 'Content-Type': 'application/pdf' },
      });
    }
    return new HttpResponse(`type,status\r\n${params.type},ok`, {
      status: 200,
      headers: { 'Content-Type': 'text/csv' },
    });
  }),

  http.get(`${API_BASE}/health`, async () => {
    await delay(50);
    return ok({ status: 'ok', service: 'capacity-connect-api', uptime: 123 });
  }),

  // Feedback (§23)
  http.get(`${API_BASE}/feedback/summary`, ({ request }) => {
    const url = new URL(request.url);
    const targetType = url.searchParams.get('targetType');
    const targetId = url.searchParams.get('targetId');
    const course = url.searchParams.get('course');

    let list = mockDb.feedback.filter(f => !f.isHidden);
    if (targetType) list = list.filter(f => f.targetType === targetType);
    if (targetId) list = list.filter(f => f.targetId === targetId);
    if (course) list = list.filter(f => (f.course?.id || f.course) === course);

    const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let sum = 0;
    for (const item of list) {
      const r = Number(item.rating);
      if (r >= 1 && r <= 5) {
        distribution[r] += 1;
        sum += r;
      }
    }
    const total = list.length;
    return ok({
      total,
      avgRating: total ? Number((sum / total).toFixed(2)) : 0,
      distribution,
    });
  }),

  http.get(`${API_BASE}/feedback`, ({ request }) => {
    const url = new URL(request.url);
    const page = Number(url.searchParams.get('page') || 1);
    const limit = Number(url.searchParams.get('limit') || 20);
    const targetType = url.searchParams.get('targetType');
    const targetId = url.searchParams.get('targetId');
    const course = url.searchParams.get('course');
    const rating = url.searchParams.get('rating');
    const includeHidden = url.searchParams.get('includeHidden') === 'true';
    const isHiddenParam = url.searchParams.get('isHidden');

    let list = [...mockDb.feedback];
    if (isHiddenParam === 'true') {
      list = list.filter(f => Boolean(f.isHidden));
    } else if (isHiddenParam === 'false' || !includeHidden) {
      list = list.filter(f => !f.isHidden);
    }
    if (mockSessionUser?.role === 'trainee') {
      list = list.filter(f => (f.trainee?.id || f.trainee) === mockSessionUser.id);
    }
    if (targetType) list = list.filter(f => f.targetType === targetType);
    if (targetId) list = list.filter(f => f.targetId === targetId);
    if (course) list = list.filter(f => (f.course?.id || f.course) === course);
    if (rating) list = list.filter(f => Number(f.rating) === Number(rating));

    const sanitized = list.map(item =>
      item.isAnonymous && mockSessionUser?.role !== 'trainee' ? { ...item, trainee: null } : item
    );
    return paginated(sanitized, page, limit);
  }),

  http.post(`${API_BASE}/feedback`, async ({ request }) => {
    const body = await request.json();
    const actor = mockSessionUser || findUser('665f00000000000000000002');
    const dup = mockDb.feedback.find(
      f =>
        (f.trainee?.id || f.trainee) === actor.id &&
        f.targetType === body.targetType &&
        f.targetId === body.targetId
    );
    if (dup) {
      return fail(409, 'DUPLICATE_FEEDBACK', 'You have already submitted feedback for this item.');
    }

    let target = null;
    let courseObj = mockDb.courses[0];
    if (body.targetType === 'course') {
      const c = mockDb.courses.find(x => x.id === body.targetId) || mockDb.courses[0];
      target = { id: c.id, title: c.title, slug: c.slug };
      courseObj = { id: c.id, title: c.title, slug: c.slug };
    } else if (body.targetType === 'trainer') {
      const t = findUser(body.targetId) || mockDb.users[2];
      target = { id: t.id, name: t.name, organization: t.organization };
    } else {
      const l = mockDb.libraryItems.find(x => x.id === body.targetId) || mockDb.libraryItems[0];
      target = { id: l.id, title: l.title, type: l.type };
    }

    const created = {
      id: `66570000000000000000${Date.now().toString().slice(-4)}`,
      trainee: { id: actor.id, name: actor.name, email: actor.email },
      course: { id: courseObj.id, title: courseObj.title, slug: courseObj.slug },
      targetType: body.targetType,
      targetId: body.targetId,
      target,
      rating: Number(body.rating),
      comment: body.comment || '',
      isAnonymous: Boolean(body.isAnonymous),
      isHidden: false,
      createdAt: new Date().toISOString(),
    };
    mockDb.feedback.unshift(created);
    return ok(created, 'Feedback submitted successfully', 201);
  }),

  http.patch(`${API_BASE}/feedback/:id`, async ({ params, request }) => {
    const body = await request.json();
    const item = mockDb.feedback.find(f => f.id === params.id);
    if (!item) return fail(404, 'NOT_FOUND', 'Feedback not found.');
    Object.assign(item, body);
    return ok(
      item.isAnonymous && mockSessionUser?.role !== 'trainee' ? { ...item, trainee: null } : item,
      'Feedback updated successfully'
    );
  }),

  http.delete(`${API_BASE}/feedback/:id`, ({ params }) => {
    const idx = mockDb.feedback.findIndex(f => f.id === params.id);
    if (idx === -1) return fail(404, 'NOT_FOUND', 'Feedback not found.');
    mockDb.feedback.splice(idx, 1);
    return ok({ deleted: true, id: params.id }, 'Feedback deleted successfully');
  }),

  // Courses (§17)
  http.get(`${API_BASE}/courses/public`, async ({ request }) => {
    const url = new URL(request.url);
    const page = Number(url.searchParams.get('page') || 1);
    const limit = Number(url.searchParams.get('limit') || 20);
    const subject = url.searchParams.get('subject');
    const level = url.searchParams.get('level');
    const q = url.searchParams.get('q')?.toLowerCase();

    let items = mockDb.courses
      .filter(c => !c.isDeleted && c.status === 'published')
      .map(c => ({
        ...c,
        trainers: (c.trainers || []).map(t => ({
          id: t.id,
          name: t.name,
          organization: t.organization,
        })),
      }));
    if (subject) items = items.filter(c => (c.subject?.id || c.subject) === subject);
    if (level) items = items.filter(c => c.level === level);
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

  http.get(`${API_BASE}/courses/public/:idOrSlug`, async ({ params }) => {
    const raw = String(params.idOrSlug || '')
      .trim()
      .toLowerCase();
    const course = mockDb.courses.find(
      c =>
        !c.isDeleted &&
        c.status === 'published' &&
        (c.id === params.idOrSlug || c.slug?.toLowerCase() === raw)
    );
    if (!course) return fail(404, 'NOT_FOUND', 'Course not found.');
    return ok({
      ...course,
      trainers: (course.trainers || []).map(t => ({
        id: t.id,
        name: t.name,
        organization: t.organization,
      })),
    });
  }),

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
    return ok(mockDb.enrollments);
  }),

  http.patch(`${API_BASE}/enrollments/:id/progress`, async ({ params, request }) => {
    const body = await request.json();
    const enrollment = mockDb.enrollments.find(e => e.id === params.id);
    if (!enrollment) return fail(404, 'NOT_FOUND', 'Enrollment not found');
    if (body.progressPercent !== undefined) {
      enrollment.progressPercent = body.progressPercent;
    }
    if (
      body.completedResourceId &&
      !enrollment.completedResources.includes(body.completedResourceId)
    ) {
      enrollment.completedResources.push(body.completedResourceId);
    }
    return ok(enrollment);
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

  // Certificates (§M2 Phase 4/6)
  http.get(`${API_BASE}/certificates/me`, async ({ request }) => {
    await delay(50);
    const url = new URL(request.url);
    const page = Number(url.searchParams.get('page') || 1);
    const limit = Number(url.searchParams.get('limit') || 10);
    return paginated(
      [
        {
          id: 'cert-1',
          certificateNo: 'CERT-2026-000001',
          verificationCode: 'A1B2C3D4E5F6',
          issuedAt: '2026-12-06T10:00:00.000Z',
          scorePercent: 92.5,
          isRevoked: false,
          course: { id: 'c-1', title: 'Data Analytics 101', code: 'DATA101' },
        },
      ],
      page,
      limit
    );
  }),

  http.get(`${API_BASE}/certificates/verify/:code`, async ({ params }) => {
    await delay(50);
    const code = String(params.code || '').toUpperCase();
    if (code === 'A1B2C3D4E5F6') {
      return ok({
        valid: true,
        certificate: {
          certificateNo: 'CERT-2026-000001',
          verificationCode: 'A1B2C3D4E5F6',
          traineeName: 'Anita Sharma',
          courseTitle: 'Data Analytics 101',
          issuedAt: '2026-12-06T10:00:00.000Z',
          scorePercent: 92.5,
        },
      });
    }
    return ok({ valid: false, reason: 'Certificate not found or has been revoked' });
  }),

  http.get(`${API_BASE}/certificates/:id/download`, async ({ params }) => {
    await delay(50);
    return ok({
      downloadUrl: `https://example.org/certificates/${params.id}.pdf`,
    });
  }),
];
