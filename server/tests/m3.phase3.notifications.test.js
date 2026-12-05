import { jest } from '@jest/globals';
import request from 'supertest';
import mongoose from 'mongoose';

const mockQueueAdd = jest.fn().mockResolvedValue({ id: 'job-1' });
jest.unstable_mockModule('../src/jobs/queue.js', () => ({
  queues: {
    notifications: { add: mockQueueAdd },
  },
  createWorker: jest.fn(),
  shutdownQueues: jest.fn(),
}));

const { default: app } = await import('../src/app.js');
const { User } = await import('../src/modules/users/index.js');
const { hashPassword, signAccessToken } = await import('../src/modules/auth/index.js');
const { Subject } = await import('../src/modules/subjects/index.js');
const { Course } = await import('../src/modules/courses/index.js');
const { Questionnaire } = await import('../src/modules/questionnaires/index.js');
const { Notification, notificationService, emailService } =
  await import('../src/modules/notifications/index.js');
const { registerNotificationQueueDispatcher, notificationJobs } =
  await import('../src/jobs/notification.jobs.js');

async function createUser({
  name = 'Test User',
  email = `user-${Date.now()}-${Math.random().toString(16).slice(2)}@org.in`,
  role = 'trainee',
  status = 'approved',
} = {}) {
  const passwordHash = await hashPassword('Password1!');
  return User.create({ name, email, passwordHash, role, status });
}

describe('M3 Phase 3 Notifications, Emails, Queue Jobs & Domain Hooks', () => {
  afterEach(async () => {
    emailService.setEmailQueueDispatcher(null);
    mockQueueAdd.mockClear();
    await Questionnaire.deleteMany({});
    await Course.deleteMany({});
    await Subject.deleteMany({});
  });

  test('notifications routes enforce authentication and ownership and support pagination, unread filter, read & read-all', async () => {
    const unauthRes = await request(app).get('/api/v1/notifications');
    expect(unauthRes.status).toBe(401);

    const userA = await createUser({ email: 'notif-a@org.in' });
    const userB = await createUser({ email: 'notif-b@org.in' });
    const { token: tokenA } = signAccessToken(userA);
    const { token: tokenB } = signAccessToken(userB);

    const n1 = await notificationService.notify(userA._id, {
      type: 'enrollment',
      title: 'Enrolled',
      message: 'Joined course 1',
      link: '/trainee/courses',
    });
    const n2 = await notificationService.notify(userA._id, {
      type: 'assessment',
      title: 'Quiz Published',
      message: 'Quiz 1 is open',
      link: '/trainee/assessments',
    });
    await notificationService.notify(userB._id, {
      type: 'system',
      title: 'Other user notice',
      message: 'Should remain isolated',
    });

    const listRes = await request(app)
      .get('/api/v1/notifications?page=1&limit=1')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.meta.total).toBe(2);
    expect(listRes.body.meta.unreadCount).toBe(2);
    expect(listRes.body.meta.hasNext).toBe(true);

    // Ownership guard: userB cannot mark userA's notification read
    const forbiddenRes = await request(app)
      .patch(`/api/v1/notifications/${n1.id}/read`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body.error.code).toBe('FORBIDDEN');

    const readOneRes = await request(app)
      .patch(`/api/v1/notifications/${n1.id}/read`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(readOneRes.status).toBe(200);
    expect(readOneRes.body.data.readAt).toBeTruthy();

    const unreadRes = await request(app)
      .get('/api/v1/notifications?unread=true')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(unreadRes.status).toBe(200);
    expect(unreadRes.body.data).toHaveLength(1);
    expect(unreadRes.body.data[0].id).toBe(n2.id);
    expect(unreadRes.body.meta.unreadCount).toBe(1);

    const readAllRes = await request(app)
      .patch('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(readAllRes.status).toBe(200);
    expect(readAllRes.body.data.updatedCount).toBe(1);

    const afterRes = await request(app)
      .get('/api/v1/notifications?unread=true')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(afterRes.status).toBe(200);
    expect(afterRes.body.data).toHaveLength(0);
    expect(afterRes.body.meta.unreadCount).toBe(0);

    // Verify invalid id is rejected by Zod params schema
    const invalidIdRes = await request(app)
      .patch('/api/v1/notifications/not-an-id/read')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(invalidIdRes.status).toBe(422);
  });

  test('email templates render all 6 types and notification queue dispatcher + worker process email & notification jobs', async () => {
    const templates = [
      ['welcome', { name: 'Asha' }],
      ['approved', { name: 'Asha', role: 'trainee' }],
      ['rejected', { name: 'Asha', reason: 'Missing org ID' }],
      ['reset', { name: 'Asha', resetToken: 'tok123' }],
      ['assessment', { name: 'Asha', courseTitle: 'GIS 101', questionnaireTitle: 'Midterm' }],
      ['deadline', { name: 'Asha', questionnaireTitle: 'Midterm', hoursRemaining: 12 }],
    ];

    for (const [name, data] of templates) {
      const rendered = emailService.renderEmailTemplate(name, data);
      expect(rendered.subject).toBeTruthy();
      expect(rendered.text).toContain('Asha');
    }

    registerNotificationQueueDispatcher();
    await emailService.sendAssessmentPublishedEmail({
      to: 'asha@org.in',
      name: 'Asha',
      courseTitle: 'GIS 101',
      questionnaireTitle: 'Midterm',
    });
    expect(mockQueueAdd).toHaveBeenCalledWith(
      'sendEmail',
      expect.objectContaining({ template: 'assessment', to: 'asha@org.in' }),
      expect.any(Object)
    );

    const emailJobResult = await notificationJobs.sendNotification({
      data: {
        template: 'deadline',
        to: 'asha@org.in',
        data: { name: 'Asha', questionnaireTitle: 'Midterm', hoursRemaining: 6 },
      },
    });
    expect(emailJobResult).toEqual({ deliveredEmail: true, template: 'deadline' });

    const u1 = new mongoose.Types.ObjectId();
    const u2 = new mongoose.Types.ObjectId();
    const singleJob = await notificationJobs.sendNotification({
      data: {
        userId: u1,
        payload: { type: 'system', title: 'Job notice', message: 'Single delivered' },
      },
    });
    expect(singleJob).toEqual({ delivered: true });

    const batchJob = await notificationJobs.sendNotification({
      data: {
        userIds: [u1, u2],
        payload: { type: 'announcement', title: 'Broadcast', message: 'Batch delivered' },
      },
    });
    expect(batchJob).toEqual({ deliveredCount: 2 });
  });

  test('domain hooks send welcome email on register and create notifications on approval, enrollment, library upload, and questionnaire publish', async () => {
    const admin = await createUser({ email: 'hook-admin@org.in', role: 'admin' });
    const trainer = await createUser({ email: 'hook-trainer@org.in', role: 'trainer' });
    const { token: adminToken } = signAccessToken(admin);
    const { token: trainerToken } = signAccessToken(trainer);

    const welcomeSpy = jest.spyOn(emailService, 'sendWelcomeEmail');

    // 1. Register triggers welcome email via direct sendMail when queue is inactive
    const regRes = await request(app).post('/api/v1/auth/register').send({
      name: 'New Trainee',
      email: 'new-trainee@org.in',
      password: 'Password1!',
      requestedRole: 'trainee',
    });
    expect(regRes.status).toBe(201);
    expect(welcomeSpy).toHaveBeenCalledWith({ to: 'new-trainee@org.in', name: 'New Trainee' });
    welcomeSpy.mockRestore();
    const traineeId = regRes.body.data.id;

    // 2. Admin approves trainee -> creates 'account' notification
    const approveRes = await request(app)
      .patch(`/api/v1/admin/users/${traineeId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(approveRes.status).toBe(200);

    const approvedTrainee = await User.findById(traineeId);
    const { token: traineeToken } = signAccessToken(approvedTrainee);

    const subject = await Subject.create({
      name: 'Public Health',
      code: `PH-${Date.now()}`,
      isActive: true,
    });
    const course = await Course.create({
      title: 'Community Epidemiology',
      slug: `community-epi-${Date.now()}`,
      description: 'Field epidemiology essentials',
      subject: subject._id,
      trainers: [trainer._id],
      level: 'beginner',
      durationHours: 8,
      startDate: new Date('2027-02-01T00:00:00.000Z'),
      endDate: new Date('2027-03-01T00:00:00.000Z'),
      capacity: 25,
      passPercentage: 60,
      status: 'published',
      createdBy: admin._id,
    });

    // 3. Trainee enrolls in course -> creates 'enrollment' notification
    const enrollRes = await request(app)
      .post(`/api/v1/courses/${course._id}/enrollments`)
      .set('Authorization', `Bearer ${traineeToken}`)
      .send({});
    expect(enrollRes.status).toBe(201);

    // 4. Trainer uploads course library item -> creates 'content' notification for enrolled trainee
    const libRes = await request(app)
      .post('/api/v1/library-items')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        title: 'Epidemiology Field Guide',
        description: 'Reference guide',
        type: 'link',
        subject: subject._id.toString(),
        course: course._id.toString(),
        externalUrl: 'https://example.org/field-guide',
      });
    expect(libRes.status).toBe(201);

    // 5. Trainer publishes course questionnaire -> creates 'assessment' notification for enrolled trainee
    const draftQuestionnaire = await Questionnaire.create({
      title: 'Module 1 Assessment',
      course: course._id,
      subject: subject._id,
      createdBy: trainer._id,
      durationMinutes: 20,
      totalMarks: 10,
      passMarks: 6,
      questionCount: 5,
      opensAt: new Date('2027-02-05T00:00:00.000Z'),
      deadline: new Date('2027-02-10T00:00:00.000Z'),
      status: 'draft',
    });

    const pubRes = await request(app)
      .patch(`/api/v1/questionnaires/${draftQuestionnaire._id}/status`)
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({ status: 'published' });
    expect(pubRes.status).toBe(200);

    const traineeNotifications = await Notification.find({ user: traineeId }).lean();
    const types = traineeNotifications.map(n => n.type);
    expect(types).toEqual(
      expect.arrayContaining(['account', 'enrollment', 'content', 'assessment'])
    );
  });
});
