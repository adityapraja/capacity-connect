import request from 'supertest';
import app from '../src/app.js';
import { Announcement, announcementService } from '../src/modules/announcements/index.js';
import { AuditLog } from '../src/modules/audit/index.js';
import { hashPassword, signAccessToken } from '../src/modules/auth/index.js';
import { Course } from '../src/modules/courses/index.js';
import { Enrollment } from '../src/modules/enrollments/index.js';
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

describe('M1 Phase 3 Library Complete, Announcements, Home & Audit API', () => {
  beforeEach(async () => {
    await Promise.all([Subject.deleteMany({}), Course.deleteMany({})]);
  });

  describe('Library Complete (/api/v1/library-items)', () => {
    test('supports /mine, detail + views increment, download + signed URL + counter, visibility & ownership', async () => {
      const admin = await createAuthUser({ name: 'Admin', role: 'admin' });
      const trainer1 = await createAuthUser({ name: 'Trainer One', role: 'trainer' });
      const trainer2 = await createAuthUser({ name: 'Trainer Two', role: 'trainer' });
      const traineeEnrolled = await createAuthUser({ name: 'Trainee Enrolled', role: 'trainee' });
      const traineeOther = await createAuthUser({ name: 'Trainee Other', role: 'trainee' });

      const subject = await Subject.create({ name: 'Data Analytics', code: 'DA301' });
      const course = await Course.create({
        title: 'Analytics Deep Dive',
        slug: 'analytics-deep-dive',
        description: 'Advanced statistical reasoning.',
        subject: subject._id,
        trainers: [trainer1.user._id],
        status: 'published',
        createdBy: admin.user._id,
      });

      await Enrollment.create({
        course: course._id,
        trainee: traineeEnrolled.user._id,
        status: 'enrolled',
      });

      const fileRes = await request(app)
        .post('/api/v1/library-items')
        .set('Authorization', `Bearer ${trainer1.token}`)
        .send({
          title: 'Course Workbook PDF',
          description: 'Restricted to enrolled trainees',
          type: 'document',
          subject: subject.id,
          course: course.id,
          file: {
            key: `library/${trainer1.user.id}/workbook.pdf`,
            mimeType: 'application/pdf',
            sizeBytes: 20480,
            originalName: 'workbook.pdf',
          },
          visibility: 'enrolled',
          tags: ['workbook'],
        });
      expect(fileRes.status).toBe(201);
      const itemId = fileRes.body.data.id;

      // Another trainer item
      await request(app)
        .post('/api/v1/library-items')
        .set('Authorization', `Bearer ${trainer2.token}`)
        .send({
          title: 'Public Guide',
          type: 'link',
          subject: subject.id,
          externalUrl: 'https://example.org/guide',
          visibility: 'all_trainees',
        });

      // /mine returns only trainer1 uploads; trainee gets 403
      const traineeMine = await request(app)
        .get('/api/v1/library-items/mine')
        .set('Authorization', `Bearer ${traineeEnrolled.token}`);
      expect(traineeMine.status).toBe(403);

      const t1Mine = await request(app)
        .get('/api/v1/library-items/mine')
        .set('Authorization', `Bearer ${trainer1.token}`);
      expect(t1Mine.status).toBe(200);
      expect(t1Mine.body.data).toHaveLength(1);
      expect(t1Mine.body.data[0].id).toBe(itemId);

      // Unenrolled trainee blocked on detail and download
      const deniedDetail = await request(app)
        .get(`/api/v1/library-items/${itemId}`)
        .set('Authorization', `Bearer ${traineeOther.token}`);
      expect(deniedDetail.status).toBe(403);

      const deniedDownload = await request(app)
        .get(`/api/v1/library-items/${itemId}/download`)
        .set('Authorization', `Bearer ${traineeOther.token}`);
      expect(deniedDownload.status).toBe(403);

      // Enrolled trainee views detail -> views becomes 1
      const okDetail = await request(app)
        .get(`/api/v1/library-items/${itemId}`)
        .set('Authorization', `Bearer ${traineeEnrolled.token}`);
      expect(okDetail.status).toBe(200);
      expect(okDetail.body.data.views).toBe(1);

      // Enrolled trainee downloads -> downloads becomes 1 + signed url returned
      const okDownload = await request(app)
        .get(`/api/v1/library-items/${itemId}/download`)
        .set('Authorization', `Bearer ${traineeEnrolled.token}`);
      expect(okDownload.status).toBe(200);
      expect(okDownload.body.data.downloads).toBe(1);
      expect(okDownload.body.data.url).toContain('workbook.pdf');

      // Enrolled trainee marks resource complete -> Enrollment updated
      const completeRes = await request(app)
        .post(`/api/v1/library-items/${itemId}/complete`)
        .set('Authorization', `Bearer ${traineeEnrolled.token}`);
      expect(completeRes.status).toBe(200);
      expect(completeRes.body.data.completed).toBe(true);
      expect(completeRes.body.data.completedResources).toContain(itemId);

      const deniedComplete = await request(app)
        .post(`/api/v1/library-items/${itemId}/complete`)
        .set('Authorization', `Bearer ${traineeOther.token}`);
      expect(deniedComplete.status).toBe(403);

      // Trainer2 cannot update or delete trainer1's item
      const forbiddenPatch = await request(app)
        .patch(`/api/v1/library-items/${itemId}`)
        .set('Authorization', `Bearer ${trainer2.token}`)
        .send({ title: 'Hijacked Title' });
      expect(forbiddenPatch.status).toBe(403);

      // Trainer1 cannot feature item
      const forbiddenFeature = await request(app)
        .patch(`/api/v1/library-items/${itemId}`)
        .set('Authorization', `Bearer ${trainer1.token}`)
        .send({ isFeatured: true });
      expect(forbiddenFeature.status).toBe(403);

      // Trainer1 updates own item metadata cleanly
      const ownerPatch = await request(app)
        .patch(`/api/v1/library-items/${itemId}`)
        .set('Authorization', `Bearer ${trainer1.token}`)
        .send({ title: 'Course Workbook PDF v2', tags: ['workbook', 'sql'] });
      expect(ownerPatch.status).toBe(200);
      expect(ownerPatch.body.data.title).toBe('Course Workbook PDF v2');

      // Admin updates + features item -> audit logged
      const adminPatch = await request(app)
        .patch(`/api/v1/library-items/${itemId}`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ isFeatured: true });
      expect(adminPatch.status).toBe(200);
      expect(adminPatch.body.data.isFeatured).toBe(true);

      // Admin soft-deletes item -> subsequent GET returns 404 + audit logged
      const adminDelete = await request(app)
        .delete(`/api/v1/library-items/${itemId}`)
        .set('Authorization', `Bearer ${admin.token}`);
      expect(adminDelete.status).toBe(200);
      expect(adminDelete.body.data.deleted).toBe(true);

      const afterDelete = await request(app)
        .get(`/api/v1/library-items/${itemId}`)
        .set('Authorization', `Bearer ${admin.token}`);
      expect(afterDelete.status).toBe(404);

      const softDeletedDoc = await LibraryItem.findById(itemId).setOptions({
        includeDeleted: true,
      });
      expect(softDeletedDoc.isDeleted).toBe(true);

      const auditEntries = await AuditLog.find({
        entityType: 'library_item',
        entityId: itemId,
      }).lean();
      expect(auditEntries.map(e => e.action)).toEqual(
        expect.arrayContaining(['library.update', 'library.delete'])
      );
    });
  });

  describe('Announcements, Public Homepage & Scheduler', () => {
    test('enforces admin RBAC, sanitizes body, respects publish/expiry windows, and aggregates /home', async () => {
      const admin = await createAuthUser({ name: 'Admin', role: 'admin' });
      const trainer = await createAuthUser({ name: 'Trainer', role: 'trainer' });
      const trainee = await createAuthUser({ name: 'Trainee', role: 'trainee' });

      const subject = await Subject.create({ name: 'Cyber Security', code: 'CYB301' });
      const featuredCourse = await Course.create({
        title: 'Security Foundations',
        slug: 'security-foundations',
        description: 'Core security training for staff.',
        subject: subject._id,
        trainers: [trainer.user._id],
        status: 'published',
        isFeatured: true,
        enrolledCount: 25,
        createdBy: admin.user._id,
      });

      // Non-admin rejected from POST
      const forbiddenCreate = await request(app)
        .post('/api/v1/announcements')
        .set('Authorization', `Bearer ${trainer.token}`)
        .send({ type: 'announcement', title: 'Unauthorized notice' });
      expect(forbiddenCreate.status).toBe(403);

      // Invalid date range rejected
      const now = Date.now();
      const badDates = await request(app)
        .post('/api/v1/announcements')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          type: 'announcement',
          title: 'Bad Window Notice',
          publishAt: new Date(now + 86400000).toISOString(),
          expiresAt: new Date(now + 3600000).toISOString(),
        });
      expect(badDates.status).toBe(422);

      // Create pinned active achievement with XSS payload -> sanitized
      const pinnedAchievement = await request(app)
        .post('/api/v1/announcements')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          type: 'achievement',
          title: '500 Trainees Certified',
          body: '<script>alert(1)</script>Milestone reached across <b>departments</b>!',
          pinned: true,
          publishAt: new Date(now - 3600000).toISOString(),
          expiresAt: new Date(now + 7 * 86400000).toISOString(),
        });
      expect(pinnedAchievement.status).toBe(201);
      expect(pinnedAchievement.body.data.body).toBe('Milestone reached across departments!');
      expect(pinnedAchievement.body.data.isPublished).toBe(true);

      // Create new_content announcement linked to featuredCourse
      const contentAnn = await request(app)
        .post('/api/v1/announcements')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          type: 'new_content',
          title: 'New Security Foundations Track',
          body: 'Updated modules are now open for enrollment.',
          refModel: 'Course',
          refId: featuredCourse.id,
          link: `/courses/${featuredCourse.id}`,
          publishAt: new Date(now - 1800000).toISOString(),
        });
      expect(contentAnn.status).toBe(201);

      // Create future scheduled announcement -> hidden from public
      const futureAnn = await request(app)
        .post('/api/v1/announcements')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          type: 'notification',
          title: 'Upcoming Q2 Schedule',
          body: 'Planned release.',
          publishAt: new Date(now + 86400000).toISOString(),
        });
      expect(futureAnn.status).toBe(201);
      expect(futureAnn.body.data.isPublished).toBe(false);

      // Create expired active announcement in DB directly -> excluded from public, expired by job
      const expiredDoc = await Announcement.create({
        type: 'announcement',
        title: 'Old Expired Notice',
        publishAt: new Date(now - 10 * 86400000),
        expiresAt: new Date(now - 1000),
        isPublished: true,
        publishedBy: admin.user._id,
      });

      // Public GET /announcements sees only active 2 items
      const publicList = await request(app).get('/api/v1/announcements');
      expect(publicList.status).toBe(200);
      expect(publicList.body.data).toHaveLength(2);
      expect(publicList.body.data[0].pinned).toBe(true);

      // Public GET /:id on future scheduled returns 404
      const hiddenDetail = await request(app).get(
        `/api/v1/announcements/${futureAnn.body.data.id}`
      );
      expect(hiddenDetail.status).toBe(404);

      // Admin ?includeScheduled=true sees all 4
      const adminList = await request(app)
        .get('/api/v1/announcements?includeScheduled=true')
        .set('Authorization', `Bearer ${admin.token}`);
      expect(adminList.status).toBe(200);
      expect(adminList.body.data).toHaveLength(4);

      // Public GET /home returns full payload
      const homeRes = await request(app).get('/api/v1/home');
      expect(homeRes.status).toBe(200);
      expect(homeRes.body.data.pinnedAnnouncements).toHaveLength(1);
      expect(homeRes.body.data.achievements).toHaveLength(1);
      expect(homeRes.body.data.newContent).toHaveLength(1);
      expect(homeRes.body.data.featuredCourses).toHaveLength(1);
      expect(homeRes.body.data.featuredCourses[0].id).toBe(featuredCourse.id);
      expect(homeRes.body.data.stats).toMatchObject({
        courses: 1,
        subjects: 1,
        trainers: 1,
        learners: 1,
      });
      // Silence unused variable lint
      expect(trainee.user.id).toBeTruthy();

      // Run scheduler job at future time -> publishes due scheduled & expires old
      const jobResult = await announcementService.publishDueAnnouncements(
        new Date(now + 2 * 86400000)
      );
      expect(jobResult.publishedCount).toBe(1);
      expect(jobResult.expiredCount).toBe(1);

      const refreshedExpired = await Announcement.findById(expiredDoc._id);
      expect(refreshedExpired.isPublished).toBe(false);

      // Admin updates + deletes announcement + check audit logs endpoint filtering
      const patchRes = await request(app)
        .patch(`/api/v1/announcements/${futureAnn.body.data.id}`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ pinned: true });
      expect(patchRes.status).toBe(200);
      expect(patchRes.body.data.pinned).toBe(true);

      const delRes = await request(app)
        .delete(`/api/v1/announcements/${futureAnn.body.data.id}`)
        .set('Authorization', `Bearer ${admin.token}`);
      expect(delRes.status).toBe(200);

      const auditRes = await request(app)
        .get('/api/v1/admin/audit-logs?entityType=announcement')
        .set('Authorization', `Bearer ${admin.token}`);
      expect(auditRes.status).toBe(200);
      expect(auditRes.body.data.length).toBeGreaterThanOrEqual(4);
      expect(auditRes.body.data[0].actor.email).toBe(admin.user.email);
    });
  });
});
