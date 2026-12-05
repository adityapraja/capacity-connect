import request from 'supertest';
import app from '../src/app.js';
import { AuditLog, auditService } from '../src/modules/audit/index.js';
import { signAccessToken, hashPassword } from '../src/modules/auth/index.js';
import { Competency } from '../src/modules/competency/index.js';
import { Course } from '../src/modules/courses/index.js';
import { Enrollment } from '../src/modules/enrollments/index.js';
import { Subject } from '../src/modules/subjects/index.js';
import { User } from '../src/modules/users/index.js';

async function createAuthUser({
  name = 'User',
  email,
  role = 'trainee',
  status = 'approved',
} = {}) {
  const passwordHash = await hashPassword('Password1!', 4);
  const user = await User.create({
    name,
    email: email || `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@org.in`,
    passwordHash,
    role,
    status,
  });
  const { token } = signAccessToken(user);
  return { user, token };
}

describe('M1 Phase 1 Subjects, Courses & Audit Logs API', () => {
  test('Subjects CRUD enforces RBAC, uniqueness, referential integrity, and audit logs', async () => {
    const admin = await createAuthUser({ name: 'Admin', role: 'admin' });
    const trainee = await createAuthUser({ name: 'Trainee', role: 'trainee' });

    const unauth = await request(app).get('/api/v1/subjects');
    expect(unauth.status).toBe(401);

    const forbiddenCreate = await request(app)
      .post('/api/v1/subjects')
      .set('Authorization', `Bearer ${trainee.token}`)
      .send({ name: 'Data Analytics', code: 'da101' });
    expect(forbiddenCreate.status).toBe(403);

    const createRes = await request(app)
      .post('/api/v1/subjects')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        name: 'Data Analytics',
        code: 'da101',
        description: 'Foundations of data analytics',
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.code).toBe('DA101');
    const subjectId = createRes.body.data.id;

    const dupRes = await request(app)
      .post('/api/v1/subjects')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ name: 'Other Subject', code: 'DA101' });
    expect(dupRes.status).toBe(409);

    const listRes = await request(app)
      .get('/api/v1/subjects?q=analytics')
      .set('Authorization', `Bearer ${trainee.token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.meta.total).toBe(1);

    const updateRes = await request(app)
      .patch(`/api/v1/subjects/${subjectId}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ name: 'Applied Data Analytics' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.name).toBe('Applied Data Analytics');

    // Referential integrity: cannot deactivate subject referenced by a Competency/Course
    await Competency.create({ trainer: admin.user._id, subject: subjectId, proficiency: 4 });
    const blockedDeactivate = await request(app)
      .delete(`/api/v1/subjects/${subjectId}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(blockedDeactivate.status).toBe(409);

    await Competency.deleteMany({ subject: subjectId });

    const deactivateRes = await request(app)
      .delete(`/api/v1/subjects/${subjectId}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(deactivateRes.status).toBe(200);
    expect(deactivateRes.body.data.deactivated).toBe(true);

    const deactivated = await Subject.findById(subjectId);
    expect(deactivated.isActive).toBe(false);

    const logs = await AuditLog.find({ entityType: 'subject', entityId: subjectId });
    expect(logs.map(l => l.action).sort()).toEqual([
      'subject.create',
      'subject.deactivate',
      'subject.update',
    ]);
  });

  test('Courses CRUD enforces trainer/date/capacity validation, slug uniqueness, visibility, participants RBAC, and soft delete', async () => {
    const admin = await createAuthUser({ name: 'Admin', role: 'admin' });
    const trainer1 = await createAuthUser({ name: 'Rahul Trainer', role: 'trainer' });
    const trainer2 = await createAuthUser({ name: 'Priya Trainer', role: 'trainer' });
    const pendingTrainer = await createAuthUser({
      name: 'Pending Trainer',
      role: 'trainer',
      status: 'pending',
    });
    const trainee = await createAuthUser({ name: 'Anita Trainee', role: 'trainee' });

    const subject = await Subject.create({ name: 'Cyber Security', code: 'CYB101' });

    // Date validation error
    const badDates = await request(app)
      .post('/api/v1/courses')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        title: 'Network Defense',
        description: 'Core security concepts',
        subject: subject.id,
        startDate: '2027-03-10T00:00:00.000Z',
        endDate: '2027-02-10T00:00:00.000Z',
      });
    expect(badDates.status).toBe(422);

    // Non-approved or non-trainer validation
    const badTrainers = await request(app)
      .post('/api/v1/courses')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        title: 'Network Defense',
        description: 'Core security concepts',
        subject: subject.id,
        trainers: [pendingTrainer.user.id, trainee.user.id],
      });
    expect(badTrainers.status).toBe(422);

    // Create draft and published courses with identical title -> unique slugs
    const draftRes = await request(app)
      .post('/api/v1/courses')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        title: 'Network Defense',
        description: 'Draft security workshop',
        subject: subject.id,
        level: 'intermediate',
        durationHours: 16,
        capacity: 5,
        trainers: [trainer1.user.id],
        tags: ['security', 'network'],
      });
    expect(draftRes.status).toBe(201);
    expect(draftRes.body.data.slug).toBe('network-defense');
    expect(draftRes.body.data.status).toBe('draft');
    const draftId = draftRes.body.data.id;

    const pubRes = await request(app)
      .post('/api/v1/courses')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        title: 'Network Defense',
        description: 'Published security workshop',
        subject: subject.id,
        level: 'beginner',
        status: 'published',
        capacity: 10,
        trainers: [trainer1.user.id],
      });
    expect(pubRes.status).toBe(201);
    expect(pubRes.body.data.slug).toBe('network-defense-2');
    const pubId = pubRes.body.data.id;

    // Trainee sees only published courses even if requesting status=draft
    const traineeList = await request(app)
      .get('/api/v1/courses?status=draft')
      .set('Authorization', `Bearer ${trainee.token}`);
    expect(traineeList.status).toBe(200);
    expect(traineeList.body.data).toHaveLength(1);
    expect(traineeList.body.data[0].id).toBe(pubId);

    const traineeDraftDetail = await request(app)
      .get(`/api/v1/courses/${draftId}`)
      .set('Authorization', `Bearer ${trainee.token}`);
    expect(traineeDraftDetail.status).toBe(403);

    // Assigned trainer sees draft; unassigned trainer gets 403
    const assignedDraftDetail = await request(app)
      .get(`/api/v1/courses/${draftId}`)
      .set('Authorization', `Bearer ${trainer1.token}`);
    expect(assignedDraftDetail.status).toBe(200);

    const unassignedDraftDetail = await request(app)
      .get(`/api/v1/courses/${draftId}`)
      .set('Authorization', `Bearer ${trainer2.token}`);
    expect(unassignedDraftDetail.status).toBe(403);

    // Status change + capacity check
    await Course.updateOne({ _id: draftId }, { $set: { enrolledCount: 3 } });
    const badCapacity = await request(app)
      .patch(`/api/v1/courses/${draftId}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ capacity: 2 });
    expect(badCapacity.status).toBe(400);

    const publishRes = await request(app)
      .patch(`/api/v1/courses/${draftId}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'published' });
    expect(publishRes.status).toBe(200);
    expect(publishRes.body.data.status).toBe('published');

    // Replace trainers
    const assignRes = await request(app)
      .put(`/api/v1/courses/${draftId}/trainers`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ trainerIds: [trainer2.user.id] });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.trainers.map(t => t.id)).toEqual([trainer2.user.id]);

    // Participants RBAC & ownership
    await Enrollment.create({ course: draftId, trainee: trainee.user._id, status: 'enrolled' });

    const unownedParticipants = await request(app)
      .get(`/api/v1/courses/${draftId}/participants`)
      .set('Authorization', `Bearer ${trainer1.token}`);
    expect(unownedParticipants.status).toBe(403);

    const ownedParticipants = await request(app)
      .get(`/api/v1/courses/${draftId}/participants`)
      .set('Authorization', `Bearer ${trainer2.token}`);
    expect(ownedParticipants.status).toBe(200);
    expect(ownedParticipants.body.data).toHaveLength(1);
    expect(ownedParticipants.body.data[0].trainee.email).toBe(trainee.user.email);

    // Soft delete hides course from queries
    const delRes = await request(app)
      .delete(`/api/v1/courses/${draftId}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(delRes.status).toBe(200);

    const missingDetail = await request(app)
      .get(`/api/v1/courses/${draftId}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(missingDetail.status).toBe(404);
  });

  test('Audit service strips secrets and GET /admin/audit-logs enforces admin RBAC & filters', async () => {
    const admin = await createAuthUser({ name: 'Audit Admin', role: 'admin' });
    const trainee = await createAuthUser({ name: 'Audit Trainee', role: 'trainee' });

    const createdLog = await auditService.log({
      actor: admin.user.id,
      action: 'course.publish',
      entityType: 'course',
      entityId: trainee.user.id,
      before: { status: 'draft', passwordHash: 'secret', accessToken: 'leak' },
      after: { status: 'published', refreshToken: 'leak2' },
    });
    expect(createdLog.before.passwordHash).toBeUndefined();
    expect(createdLog.before.accessToken).toBeUndefined();
    expect(createdLog.after.refreshToken).toBeUndefined();
    expect(createdLog.after.status).toBe('published');

    const forbidden = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${trainee.token}`);
    expect(forbidden.status).toBe(403);

    const listRes = await request(app)
      .get(
        `/api/v1/admin/audit-logs?action=course.publish&entityType=course&entityId=${trainee.user.id}`
      )
      .set('Authorization', `Bearer ${admin.token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.data[0].actor.email).toBe(admin.user.email);
  });
});
