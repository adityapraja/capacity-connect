import { jest } from '@jest/globals';
import request from 'supertest';

jest.unstable_mockModule('../src/jobs/queue.js', () => ({
  queues: {
    analytics: { add: jest.fn() },
    notifications: { add: jest.fn() },
  },
  createWorker: jest.fn(),
  shutdownQueues: jest.fn(),
}));

const { default: app } = await import('../src/app.js');
const { User } = await import('../src/modules/users/index.js');
const { hashPassword, signAccessToken } = await import('../src/modules/auth/index.js');
const { Subject } = await import('../src/modules/subjects/index.js');
const { Course } = await import('../src/modules/courses/index.js');
const { Enrollment } = await import('../src/modules/enrollments/index.js');
const { Questionnaire } = await import('../src/modules/questionnaires/index.js');
const { Attempt } = await import('../src/modules/attempts/index.js');
const { Certificate } = await import('../src/modules/certificates/index.js');
const { Feedback } = await import('../src/modules/feedback/index.js');
const { AuditLog } = await import('../src/modules/audit/index.js');
const { AnalyticsSnapshot, invalidateAnalyticsCache, reportsService } =
  await import('../src/modules/analytics/index.js');
const { analyticsJobs } = await import('../src/jobs/analytics.jobs.js');

async function createUser({
  name = 'Test User',
  email = `u-${Date.now()}-${Math.random().toString(16).slice(2)}@org.in`,
  role = 'trainee',
  status = 'approved',
} = {}) {
  const passwordHash = await hashPassword('Password1!');
  return User.create({ name, email, passwordHash, role, status });
}

describe('M3 Phase 4 Admin Analytics, Reports, Caching, Snapshot Job & Auth Hardening', () => {
  afterEach(async () => {
    await invalidateAnalyticsCache();
    await AnalyticsSnapshot.deleteMany({});
    await Questionnaire.deleteMany({});
    await Course.deleteMany({});
    await Subject.deleteMany({});
  });

  test('analytics endpoints aggregate overview, time series, assessments, participation, feedback, and certifications accurately', async () => {
    const admin = await createUser({ email: 'ana-admin@org.in', role: 'admin' });
    const trainer = await createUser({
      name: 'Dr. Trainer',
      email: 'ana-tr@org.in',
      role: 'trainer',
    });
    const trainee1 = await createUser({
      name: 'Trainee One',
      email: 'ana-t1@org.in',
      role: 'trainee',
    });
    const trainee2 = await createUser({
      name: 'Trainee Two',
      email: 'ana-t2@org.in',
      role: 'trainee',
    });
    await createUser({ email: 'ana-pend@org.in', role: 'trainee', status: 'pending' });
    const { token: adminToken } = signAccessToken(admin);

    const subject = await Subject.create({
      name: 'Data Governance',
      code: `DG-${Date.now()}`,
      isActive: true,
    });
    const course = await Course.create({
      title: 'Policy Analytics 101',
      slug: `policy-analytics-${Date.now()}`,
      description: 'Analytics foundations',
      subject: subject._id,
      trainers: [trainer._id],
      level: 'beginner',
      durationHours: 12,
      startDate: new Date('2026-01-10T00:00:00.000Z'),
      endDate: new Date('2026-02-10T00:00:00.000Z'),
      capacity: 50,
      passPercentage: 60,
      status: 'published',
      createdBy: admin._id,
    });
    await Course.create({
      title: 'Draft Course',
      slug: `draft-course-${Date.now()}`,
      description: 'Draft',
      subject: subject._id,
      trainers: [trainer._id],
      level: 'intermediate',
      durationHours: 8,
      startDate: new Date('2026-03-01T00:00:00.000Z'),
      endDate: new Date('2026-03-20T00:00:00.000Z'),
      capacity: 30,
      passPercentage: 60,
      status: 'draft',
      createdBy: admin._id,
    });

    const e1 = await Enrollment.create({
      course: course._id,
      trainee: trainee1._id,
      status: 'completed',
      progressPercent: 100,
      enrolledAt: new Date('2026-01-15T10:00:00.000Z'),
      completedAt: new Date('2026-01-25T10:00:00.000Z'),
    });
    await Enrollment.create({
      course: course._id,
      trainee: trainee2._id,
      status: 'enrolled',
      progressPercent: 0,
      enrolledAt: new Date('2026-01-16T10:00:00.000Z'),
    });

    const questionnaire = await Questionnaire.create({
      title: 'Final Exam',
      course: course._id,
      subject: subject._id,
      createdBy: trainer._id,
      durationMinutes: 30,
      totalMarks: 20,
      passMarks: 12,
      questionCount: 5,
      opensAt: new Date('2026-01-15T00:00:00.000Z'),
      deadline: new Date('2026-02-05T00:00:00.000Z'),
      status: 'published',
    });

    await Attempt.create({
      questionnaire: questionnaire._id,
      trainee: trainee1._id,
      course: course._id,
      attemptNo: 1,
      startedAt: new Date('2026-01-20T10:00:00.000Z'),
      expiresAt: new Date('2026-01-20T10:30:00.000Z'),
      submittedAt: new Date('2026-01-20T10:15:00.000Z'),
      score: 16,
      totalMarks: 20,
      percentage: 80,
      passed: true,
      status: 'submitted',
    });

    await Certificate.create({
      enrollment: e1._id,
      trainee: trainee1._id,
      course: course._id,
      certificateNo: `CC-2026-${Date.now()}`,
      verificationCode: `VER-${Date.now()}`,
      issuedAt: new Date('2026-01-26T10:00:00.000Z'),
      scorePercent: 80,
    });

    await Feedback.create({
      trainee: trainee1._id,
      course: course._id,
      targetType: 'course',
      targetId: course._id,
      rating: 5,
      comment: 'Great structured content',
    });

    const overviewRes = await request(app)
      .get('/api/v1/admin/analytics/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data).toEqual({
      users: { trainee: 2, trainer: 1, admin: 1, pending: 1 },
      courses: { published: 1, draft: 1 },
      enrollments: 2,
      assessments: { conducted: 1, avgScore: 80, passRate: 1 },
      certificates: 1,
      participationRate: 0.5,
    });

    const enrollSeriesRes = await request(app)
      .get('/api/v1/admin/analytics/enrollments?groupBy=month&from=2026-01-01&to=2026-01-31')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(enrollSeriesRes.status).toBe(200);
    expect(enrollSeriesRes.body.data).toEqual([
      { label: '2026-01', enrollments: 2, completions: 1 },
    ]);

    const assessRes = await request(app)
      .get(`/api/v1/admin/analytics/assessments?subject=${subject._id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(assessRes.status).toBe(200);
    expect(assessRes.body.data).toEqual([
      {
        subject: 'Data Governance',
        course: 'Policy Analytics 101',
        attempts: 1,
        avgScore: 80,
        passRate: 1,
      },
    ]);

    const participationRes = await request(app)
      .get('/api/v1/admin/analytics/participation')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(participationRes.status).toBe(200);
    expect(participationRes.body.data[0]).toMatchObject({
      course: 'Policy Analytics 101',
      trainers: ['Dr. Trainer'],
      enrolled: 2,
      active: 1,
      participationRate: 0.5,
    });

    const feedbackRes = await request(app)
      .get('/api/v1/admin/analytics/feedback')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(feedbackRes.status).toBe(200);
    expect(feedbackRes.body.data).toEqual([
      { course: 'Policy Analytics 101', avgRating: 5, count: 1 },
    ]);

    const certSeriesRes = await request(app)
      .get('/api/v1/admin/analytics/certifications?groupBy=month')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(certSeriesRes.status).toBe(200);
    expect(certSeriesRes.body.data).toEqual([{ label: '2026-01', issued: 1 }]);

    // Invalid date range returns 422
    const badRange = await request(app)
      .get('/api/v1/admin/analytics/enrollments?from=2026-03-01&to=2026-01-01')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(badRange.status).toBe(422);

    // Nightly snapshot job computes and saves AnalyticsSnapshot & invalidates cache
    const snap = await analyticsJobs.nightlySnapshot({ data: { date: '2026-01-31' } });
    expect(snap.snapshotKey).toBe('2026-01-31');
    expect(snap.overview.certificates).toBe(1);
    expect(await AnalyticsSnapshot.countDocuments()).toBe(1);
  });

  test('reports export supports CSV (with formula protection), valid PDF output, and writes audit logs', async () => {
    const admin = await createUser({ email: 'rep-admin@org.in', role: 'admin' });
    await createUser({ name: '=CMD() User', email: 'rep-u@org.in', role: 'trainee' });
    const { token: adminToken } = signAccessToken(admin);

    const csvRes = await request(app)
      .get('/api/v1/admin/reports/users/export?format=csv')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toMatch(/text\/csv/);
    expect(csvRes.headers['content-disposition']).toMatch(/users-report-/);
    expect(csvRes.text).toContain("'=CMD() User");

    const pdfRes = await request(app)
      .get('/api/v1/admin/reports/users/export?format=pdf')
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toMatch(/application\/pdf/);
    expect(pdfRes.body.subarray(0, 8).toString('ascii')).toBe('%PDF-1.4');
    expect(pdfRes.body.toString('ascii')).toContain('%%EOF');

    const logs = await AuditLog.find({ action: 'report.export' }).lean();
    expect(logs).toHaveLength(2);

    // Build direct multi-page PDF smoke check
    const multiPage = reportsService.buildPdfBuffer(
      'Multi',
      ['ColA', 'ColB'],
      Array.from({ length: 60 }, (_, idx) => [`Row ${idx}`, `Val ${idx}`])
    );
    expect(multiPage.toString('ascii')).toContain('/Count 2');
  });

  test('login lockout exposes retryAfterSeconds details and resets cleanly once lockout expires', async () => {
    const user = await createUser({ email: 'hardening@org.in', status: 'approved' });
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          failedLoginCount: 5,
          lockUntil: new Date(Date.now() + 120 * 1000),
        },
      }
    );

    const lockedRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'hardening@org.in', password: 'Password1!' });
    expect(lockedRes.status).toBe(429);
    expect(lockedRes.body.error.code).toBe('RATE_LIMITED');
    expect(lockedRes.body.error.details.retryAfterSeconds).toBeGreaterThan(0);
    expect(lockedRes.body.error.details.lockUntil).toBeTruthy();

    // Once lockout window has passed, one mistyped password resets failedLoginCount to 1 instead of instant re-lock
    await User.updateOne(
      { _id: user._id },
      { $set: { failedLoginCount: 5, lockUntil: new Date(Date.now() - 5000) } }
    );
    const firstMistypeAfterExpiry = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'hardening@org.in', password: 'WrongPassword1!' });
    expect(firstMistypeAfterExpiry.status).toBe(401);

    const reloaded = await User.findById(user._id).lean();
    expect(reloaded.failedLoginCount).toBe(1);
    expect(reloaded.lockUntil).toBeNull();
  });

  test('analytics cache returns cached value until invalidated', async () => {
    const admin = await createUser({ email: 'cache-adm@org.in', role: 'admin' });
    const { token: adminToken } = signAccessToken(admin);

    const first = await request(app)
      .get('/api/v1/admin/analytics/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(first.status).toBe(200);
    expect(first.body.data.users.pending).toBe(0);

    // Create a new pending user without invalidating cache yet -> cached response stays 0
    await createUser({ email: 'cache-pend@org.in', role: 'trainee', status: 'pending' });
    const cached = await request(app)
      .get('/api/v1/admin/analytics/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(cached.body.data.users.pending).toBe(0);

    await invalidateAnalyticsCache();
    const fresh = await request(app)
      .get('/api/v1/admin/analytics/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(fresh.body.data.users.pending).toBe(1);
  });
});
