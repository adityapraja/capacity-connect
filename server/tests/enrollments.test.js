import request from 'supertest';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { Enrollment } from '../src/modules/enrollments/index.js';
import { Course } from '../src/modules/courses/index.js';
import { Subject } from '../src/modules/subjects/index.js';
import { courseFactory, subjectFactory } from './factories.js';

const traineeId = new mongoose.Types.ObjectId('000000000000000000000001');
const trainerId = new mongoose.Types.ObjectId('000000000000000000000002');
const adminId = new mongoose.Types.ObjectId('000000000000000000000003');
const trainee2Id = new mongoose.Types.ObjectId('000000000000000000000004');
const trainee3Id = new mongoose.Types.ObjectId('000000000000000000000005');

const TRAINEE_HEADERS = {
  'x-test-user': JSON.stringify({ id: traineeId.toString(), role: 'trainee', status: 'approved' }),
};
const TRAINEE2_HEADERS = {
  'x-test-user': JSON.stringify({ id: trainee2Id.toString(), role: 'trainee', status: 'approved' }),
};
const TRAINEE3_HEADERS = {
  'x-test-user': JSON.stringify({ id: trainee3Id.toString(), role: 'trainee', status: 'approved' }),
};
const TRAINER_HEADERS = {
  'x-test-user': JSON.stringify({ id: trainerId.toString(), role: 'trainer', status: 'approved' }),
};
const ADMIN_HEADERS = {
  'x-test-user': JSON.stringify({ id: adminId.toString(), role: 'admin', status: 'approved' }),
};

describe('Enrollments API', () => {
  let subjectId, courseId;

  beforeAll(async () => {
    const subject = new Subject(subjectFactory({ name: 'Test Subject', code: 'TS101' }));
    await subject.save();
    subjectId = subject._id;

    const course = new Course(
      courseFactory({ subject: subjectId, trainers: [trainerId], capacity: 2, status: 'published' })
    );
    await course.save();
    courseId = course._id;
  });

  afterEach(async () => {
    await Enrollment.deleteMany({});
    await Course.updateMany({}, { $set: { enrolledCount: 0 } });
  });

  async function enrollTrainee(courseId, headers = TRAINEE_HEADERS) {
    return request(app).post(`/api/v1/courses/${courseId}/enrollments`).set(headers);
  }

  describe('POST /courses/:courseId/enrollments', () => {
    test('enrolls trainee in published course', async () => {
      const res = await enrollTrainee(courseId);
      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.course.toString()).toBe(courseId.toString());
      expect(res.body.data.status).toBe('enrolled');
    });

    test('prevents duplicate enrollment', async () => {
      await enrollTrainee(courseId);
      const res = await enrollTrainee(courseId);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('ALREADY_ENROLLED');
    });

    test('respects capacity limit', async () => {
      await enrollTrainee(courseId, TRAINEE_HEADERS);
      await enrollTrainee(courseId, TRAINEE2_HEADERS);
      const res = await enrollTrainee(courseId, TRAINEE3_HEADERS);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('COURSE_FULL');
    });

    test('rejects enrollment in draft course', async () => {
      const draftCourse = new Course(
        courseFactory({ subject: subjectId, status: 'draft', capacity: 10 })
      );
      await draftCourse.save();
      const res = await enrollTrainee(draftCourse._id);
      expect(res.status).toBe(400);
      expect(res.body.error.message).toMatch(/not published/);
    });

    test('returns 404 for non-existent course', async () => {
      const fakeId = new mongoose.Types.ObjectId();
      const res = await enrollTrainee(fakeId);
      expect(res.status).toBe(404);
    });

    test('requires authentication', async () => {
      const res = await request(app).post(`/api/v1/courses/${courseId}/enrollments`);
      expect(res.status).toBe(401);
    });

    test('forbids non-trainee role', async () => {
      const res = await enrollTrainee(courseId, TRAINER_HEADERS);
      expect(res.status).toBe(403);
    });
  });

  describe('DELETE /courses/:courseId/enrollments/me', () => {
    test('drops enrollment', async () => {
      await enrollTrainee(courseId);
      const res = await request(app)
        .delete(`/api/v1/courses/${courseId}/enrollments/me`)
        .set(TRAINEE_HEADERS);
      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('dropped');
    });

    test('returns 404 if not enrolled', async () => {
      const res = await request(app)
        .delete(`/api/v1/courses/${courseId}/enrollments/me`)
        .set(TRAINEE_HEADERS);
      expect(res.status).toBe(404);
    });
  });

  describe('GET /enrollments/me', () => {
    test('returns paginated enrollments for trainee', async () => {
      await enrollTrainee(courseId);
      const res = await request(app).get('/api/v1/enrollments/me').set(TRAINEE_HEADERS);
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(1);
      expect(res.body.meta.page).toBe(1);
    });

    test('filters by status', async () => {
      await enrollTrainee(courseId);
      const res = await request(app)
        .get('/api/v1/enrollments/me?status=enrolled')
        .set(TRAINEE_HEADERS);
      expect(res.body.data.length).toBe(1);
    });
  });

  describe('PATCH /enrollments/:id/progress', () => {
    test('updates progress percent', async () => {
      const enrollRes = await enrollTrainee(courseId);
      const enrollmentId = enrollRes.body.data.id;
      const res = await request(app)
        .patch(`/api/v1/enrollments/${enrollmentId}/progress`)
        .set(TRAINEE_HEADERS)
        .send({ progressPercent: 50 });
      expect(res.status).toBe(200);
      expect(res.body.data.progressPercent).toBe(50);
    });

    test('marks completed when progress reaches 100', async () => {
      const enrollRes = await enrollTrainee(courseId);
      const enrollmentId = enrollRes.body.data.id;
      const res = await request(app)
        .patch(`/api/v1/enrollments/${enrollmentId}/progress`)
        .set(TRAINEE_HEADERS)
        .send({ progressPercent: 100 });
      expect(res.body.data.status).toBe('completed');
      expect(res.body.data.completedAt).toBeDefined();
    });
  });

  describe('GET /courses/:id/participants (trainer/admin)', () => {
    test('returns participants for trainer', async () => {
      await enrollTrainee(courseId);
      const res = await request(app)
        .get(`/api/v1/courses/${courseId}/participants`)
        .set(TRAINER_HEADERS);
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(1);
    });

    test('admin can see all participants', async () => {
      await enrollTrainee(courseId);
      const res = await request(app)
        .get(`/api/v1/courses/${courseId}/participants`)
        .set(ADMIN_HEADERS);
      expect(res.status).toBe(200);
    });

    test('forbids trainee', async () => {
      const res = await request(app)
        .get(`/api/v1/courses/${courseId}/participants`)
        .set(TRAINEE_HEADERS);
      expect(res.status).toBe(403);
    });
  });

  describe('GET /enrollments (admin)', () => {
    test('returns all enrollments with filters', async () => {
      await enrollTrainee(courseId);
      const res = await request(app).get('/api/v1/enrollments').set(ADMIN_HEADERS);
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(1);
    });
  });
});
