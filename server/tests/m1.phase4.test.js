import request from 'supertest';
import app from '../src/app.js';
import { Announcement } from '../src/modules/announcements/index.js';
import { AuditLog } from '../src/modules/audit/index.js';
import { hashPassword, signAccessToken } from '../src/modules/auth/index.js';
import { Course } from '../src/modules/courses/index.js';
import { Enrollment } from '../src/modules/enrollments/index.js';
import { Feedback } from '../src/modules/feedback/index.js';
import { LibraryItem } from '../src/modules/library/index.js';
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

describe('M1 Phase 4 Feedback, Moderation, ADM-6 & Security API', () => {
  beforeEach(async () => {
    await Promise.all([
      Announcement.deleteMany({}),
      Feedback.deleteMany({}),
      LibraryItem.deleteMany({}),
      Enrollment.deleteMany({}),
      Course.deleteMany({}),
      Subject.deleteMany({}),
    ]);
  });

  describe('Feedback API (/api/v1/feedback)', () => {
    test('enforces enrollment, prevents duplicates, strips anonymous identity, updates Course avgRating, and computes summary distribution', async () => {
      const admin = await createAuthUser({ name: 'Admin', role: 'admin' });
      const trainer = await createAuthUser({ name: 'Trainer One', role: 'trainer' });
      const otherTrainer = await createAuthUser({ name: 'Other Trainer', role: 'trainer' });
      const trainee1 = await createAuthUser({ name: 'Enrolled One', role: 'trainee' });
      const trainee2 = await createAuthUser({ name: 'Enrolled Two', role: 'trainee' });
      const nonEnrolled = await createAuthUser({ name: 'Non Enrolled', role: 'trainee' });

      const subject = await Subject.create({ name: 'Data Analytics', code: 'DA401' });
      const course = await Course.create({
        title: 'Applied Analytics',
        slug: 'applied-analytics',
        description: 'Practical statistical workflows.',
        subject: subject._id,
        trainers: [trainer.user._id],
        status: 'published',
        createdBy: admin.user._id,
      });

      const contentItem = await LibraryItem.create({
        title: 'Analytics Handbook',
        type: 'link',
        subject: subject._id,
        course: course._id,
        uploadedBy: trainer.user._id,
        externalUrl: 'https://example.org/handbook',
        visibility: 'enrolled',
      });

      await Enrollment.create([
        { course: course._id, trainee: trainee1.user._id, status: 'enrolled' },
        { course: course._id, trainee: trainee2.user._id, status: 'completed' },
      ]);

      // Non-enrolled trainee blocked (403 NOT_ENROLLED)
      const blocked = await request(app)
        .post('/api/v1/feedback')
        .set('Authorization', `Bearer ${nonEnrolled.token}`)
        .send({ targetType: 'course', targetId: course.id, rating: 5 });
      expect(blocked.status).toBe(403);
      expect(blocked.body.error.code).toBe('NOT_ENROLLED');

      // Trainer cannot submit feedback (403)
      const trainerSubmit = await request(app)
        .post('/api/v1/feedback')
        .set('Authorization', `Bearer ${trainer.token}`)
        .send({ targetType: 'course', targetId: course.id, rating: 5 });
      expect(trainerSubmit.status).toBe(403);

      // Enrolled trainee 1 submits anonymous course rating (5)
      const c1 = await request(app)
        .post('/api/v1/feedback')
        .set('Authorization', `Bearer ${trainee1.token}`)
        .send({
          targetType: 'course',
          targetId: course.id,
          rating: 5,
          comment: 'Very structured cohort.',
          isAnonymous: true,
        });
      expect(c1.status).toBe(201);
      expect(c1.body.data.isAnonymous).toBe(true);

      // Duplicate submission rejected (409 DUPLICATE_FEEDBACK)
      const dup = await request(app)
        .post('/api/v1/feedback')
        .set('Authorization', `Bearer ${trainee1.token}`)
        .send({ targetType: 'course', targetId: course.id, rating: 4 });
      expect(dup.status).toBe(409);
      expect(dup.body.error.code).toBe('DUPLICATE_FEEDBACK');

      // Enrolled trainee 2 submits public course rating (3) + trainer rating + content rating
      const c2 = await request(app)
        .post('/api/v1/feedback')
        .set('Authorization', `Bearer ${trainee2.token}`)
        .send({
          targetType: 'course',
          targetId: course.id,
          rating: 3,
          comment: 'Good pace.',
          isAnonymous: false,
        });
      expect(c2.status).toBe(201);

      const t1 = await request(app)
        .post('/api/v1/feedback')
        .set('Authorization', `Bearer ${trainee1.token}`)
        .send({
          targetType: 'trainer',
          targetId: trainer.user.id,
          rating: 4,
          comment: 'Clear explanations.',
          isAnonymous: true,
        });
      expect(t1.status).toBe(201);

      const cnt = await request(app)
        .post('/api/v1/feedback')
        .set('Authorization', `Bearer ${trainee1.token}`)
        .send({
          targetType: 'content',
          targetId: contentItem.id,
          rating: 5,
          comment: 'Helpful checklist.',
        });
      expect(cnt.status).toBe(201);

      // Verify Course.avgRating & ratingCount synced cleanly ((5+3)/2 = 4)
      const updatedCourse = await Course.findById(course._id).lean();
      expect(updatedCourse.avgRating).toBe(4);
      expect(updatedCourse.ratingCount).toBe(2);

      // Trainer GET /feedback lists own target reviews & strips anonymous trainee identity
      const trainerList = await request(app)
        .get('/api/v1/feedback')
        .set('Authorization', `Bearer ${trainer.token}`);
      expect(trainerList.status).toBe(200);
      expect(trainerList.body.data).toHaveLength(4);
      const anonRow = trainerList.body.data.find(r => r.id === c1.body.data.id);
      const publicRow = trainerList.body.data.find(r => r.id === c2.body.data.id);
      expect(anonRow.trainee).toBeNull();
      expect(publicRow.trainee.name).toBe('Enrolled Two');

      // Other trainer sees 0 records for targets not theirs
      const otherList = await request(app)
        .get('/api/v1/feedback')
        .set('Authorization', `Bearer ${otherTrainer.token}`);
      expect(otherList.status).toBe(200);
      expect(otherList.body.data).toHaveLength(0);

      // Summary endpoint returns avg + distribution for course
      const sumRes = await request(app)
        .get(`/api/v1/feedback/summary?targetType=course&targetId=${course.id}`)
        .set('Authorization', `Bearer ${trainer.token}`);
      expect(sumRes.status).toBe(200);
      expect(sumRes.body.data).toEqual({
        total: 2,
        avgRating: 4,
        distribution: { 1: 0, 2: 0, 3: 1, 4: 0, 5: 1 },
      });

      // Unowned target summary blocked for other trainer (403)
      const forbiddenSum = await request(app)
        .get(`/api/v1/feedback/summary?targetType=course&targetId=${course.id}`)
        .set('Authorization', `Bearer ${otherTrainer.token}`);
      expect(forbiddenSum.status).toBe(403);

      // Trainee gets 403 on summary (API.md §23 R, D)
      const traineeSum = await request(app)
        .get('/api/v1/feedback/summary')
        .set('Authorization', `Bearer ${trainee1.token}`);
      expect(traineeSum.status).toBe(403);
    });

    test('enforces 7-day edit window and supports admin hide/delete moderation with audit logs', async () => {
      const admin = await createAuthUser({ name: 'Admin', role: 'admin' });
      const trainer = await createAuthUser({ name: 'Trainer One', role: 'trainer' });
      const trainee = await createAuthUser({ name: 'Trainee One', role: 'trainee' });

      const subject = await Subject.create({ name: 'Cyber Security', code: 'CY401' });
      const course = await Course.create({
        title: 'Security Ops',
        slug: 'security-ops',
        description: 'SOC workflows.',
        subject: subject._id,
        trainers: [trainer.user._id],
        status: 'published',
        createdBy: admin.user._id,
      });
      await Enrollment.create({
        course: course._id,
        trainee: trainee.user._id,
        status: 'enrolled',
      });

      const created = await request(app)
        .post('/api/v1/feedback')
        .set('Authorization', `Bearer ${trainee.token}`)
        .send({ targetType: 'course', targetId: course.id, rating: 4, comment: 'Initial' });
      const fbId = created.body.data.id;

      // Edit within 7 days updates rating + avgRating
      const edited = await request(app)
        .patch(`/api/v1/feedback/${fbId}`)
        .set('Authorization', `Bearer ${trainee.token}`)
        .send({ rating: 2, comment: 'Updated within window' });
      expect(edited.status).toBe(200);
      expect(edited.body.data.rating).toBe(2);
      expect((await Course.findById(course._id).lean()).avgRating).toBe(2);

      // Admin hides feedback -> excluded from trainer view & avgRating resets to 0
      const hiddenRes = await request(app)
        .patch(`/api/v1/feedback/${fbId}`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ isHidden: true });
      expect(hiddenRes.status).toBe(200);
      expect(hiddenRes.body.data.isHidden).toBe(true);
      expect((await Course.findById(course._id).lean()).avgRating).toBe(0);
      expect((await Course.findById(course._id).lean()).ratingCount).toBe(0);

      const trainerViewHidden = await request(app)
        .get('/api/v1/feedback')
        .set('Authorization', `Bearer ${trainer.token}`);
      expect(trainerViewHidden.body.data).toHaveLength(0);

      // Simulate expired (> 7 days) record
      await Feedback.collection.updateOne(
        { _id: (await Feedback.findById(fbId))._id },
        { $set: { createdAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000) } }
      );
      const expiredEdit = await request(app)
        .patch(`/api/v1/feedback/${fbId}`)
        .set('Authorization', `Bearer ${trainee.token}`)
        .send({ rating: 5 });
      expect(expiredEdit.status).toBe(400);
      expect(expiredEdit.body.error.code).toBe('EDIT_WINDOW_EXPIRED');

      // Admin delete writes audit log
      const deleted = await request(app)
        .delete(`/api/v1/feedback/${fbId}`)
        .set('Authorization', `Bearer ${admin.token}`);
      expect(deleted.status).toBe(200);

      const logs = await AuditLog.find({ entityType: 'feedback', entityId: fbId }).lean();
      expect(logs.map(l => l.action).sort()).toEqual(['feedback.delete', 'feedback.hide']);
    });
  });

  describe('Moderation, ADM-6 New Content Hook, Featured & Security Headers', () => {
    test('library upload creates unpublished ADM-6 suggestion, supports admin hide/feature moderation, and sets Helmet headers', async () => {
      const admin = await createAuthUser({ name: 'Admin', role: 'admin' });
      const trainer = await createAuthUser({ name: 'Trainer Priya', role: 'trainer' });
      const trainee = await createAuthUser({ name: 'Trainee', role: 'trainee' });

      const subject = await Subject.create({ name: 'Governance', code: 'GOV401' });
      const course = await Course.create({
        title: 'Digital Governance',
        slug: 'digital-governance',
        description: 'Policy design.',
        subject: subject._id,
        trainers: [trainer.user._id],
        status: 'published',
        createdBy: admin.user._id,
      });

      // Health endpoint exposes Helmet CSP/HSTS/Referrer headers
      const healthRes = await request(app).get('/health');
      expect(healthRes.status).toBe(200);
      expect(healthRes.headers['content-security-policy']).toContain("default-src 'self'");
      expect(healthRes.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');

      // Trainer uploads library item -> triggers unpublished new_content announcement (ADM-6)
      const libRes = await request(app)
        .post('/api/v1/library-items')
        .set('Authorization', `Bearer ${trainer.token}`)
        .send({
          title: 'Procurement Playbook',
          description: 'Step-by-step tender checklist.',
          type: 'link',
          subject: subject.id,
          externalUrl: 'https://example.org/procurement',
          visibility: 'all_trainees',
        });
      expect(libRes.status).toBe(201);
      const itemId = libRes.body.data.id;

      const adminAnnouncements = await request(app)
        .get('/api/v1/announcements?includeScheduled=true')
        .set('Authorization', `Bearer ${admin.token}`);
      expect(adminAnnouncements.status).toBe(200);
      const suggestion = adminAnnouncements.body.data.find(
        a => a.type === 'new_content' && a.refId === itemId
      );
      expect(suggestion).toBeDefined();
      expect(suggestion.isPublished).toBe(false);

      // Hidden from public /home while unpublished
      const homeBefore = await request(app).get('/api/v1/home');
      expect(homeBefore.body.data.announcements.some(a => a.id === suggestion.id)).toBe(false);

      // Admin features course & approves suggested announcement
      await request(app)
        .patch(`/api/v1/courses/${course.id}`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ isFeatured: true });
      await request(app)
        .patch(`/api/v1/announcements/${suggestion.id}`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ isPublished: true });

      const homeAfter = await request(app).get('/api/v1/home');
      expect(homeAfter.body.data.newContent.some(a => a.id === suggestion.id)).toBe(true);
      expect(
        homeAfter.body.data.featuredCourses.some(c => c.id === course.id && c.isFeatured)
      ).toBe(true);

      // Admin hides library item -> blocked for trainee, visible for admin filter
      const hideRes = await request(app)
        .patch(`/api/v1/library-items/${itemId}`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ isHidden: true });
      expect(hideRes.status).toBe(200);
      expect(hideRes.body.data.isHidden).toBe(true);

      const traineeBrowse = await request(app)
        .get('/api/v1/library-items')
        .set('Authorization', `Bearer ${trainee.token}`);
      expect(traineeBrowse.body.data.some(i => i.id === itemId)).toBe(false);

      const traineeDetail = await request(app)
        .get(`/api/v1/library-items/${itemId}`)
        .set('Authorization', `Bearer ${trainee.token}`);
      expect(traineeDetail.status).toBe(404);

      const adminHiddenList = await request(app)
        .get('/api/v1/library-items?isHidden=true')
        .set('Authorization', `Bearer ${admin.token}`);
      expect(adminHiddenList.body.data.some(i => i.id === itemId)).toBe(true);

      const libAudit = await AuditLog.findOne({ action: 'library.hide', entityId: itemId }).lean();
      expect(libAudit).not.toBeNull();
    });
  });
});
