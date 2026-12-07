import request from 'supertest';
import app from '../src/app.js';
import { Announcement } from '../src/modules/announcements/index.js';
import { hashPassword, signAccessToken } from '../src/modules/auth/index.js';
import { Competency } from '../src/modules/competency/index.js';
import { Course } from '../src/modules/courses/index.js';
import { Enrollment } from '../src/modules/enrollments/index.js';
import { Feedback } from '../src/modules/feedback/index.js';
import { LibraryItem } from '../src/modules/library/index.js';
import { Profile } from '../src/modules/profiles/index.js';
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
    emailVerified: true,
  });
  const { token } = signAccessToken(user);
  return { user, token };
}

describe('M1 Phase 5 End-to-End Integration & CMP-4 Recommendations', () => {
  beforeEach(async () => {
    await Promise.all([
      Announcement.deleteMany({}),
      Feedback.deleteMany({}),
      LibraryItem.deleteMany({}),
      Enrollment.deleteMany({}),
      Competency.deleteMany({}),
      Course.deleteMany({}),
      Subject.deleteMany({}),
      Profile.deleteMany({}),
      User.deleteMany({}),
    ]);
  });

  test('executes full M1 flow: subject -> competency -> course -> CMP-4 recommendations -> library -> announcement/home -> feedback/moderation -> audit logs', async () => {
    const admin = await createAuthUser({ name: 'Meera Admin', role: 'admin' });
    const trainer = await createAuthUser({ name: 'Rahul Trainer', role: 'trainer' });
    const trainee = await createAuthUser({ name: 'Anita Trainee', role: 'trainee' });

    // 1. Admin creates active subjects
    const cloudSubRes = await request(app)
      .post('/api/v1/subjects')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        name: 'Cloud Security',
        code: 'SEC201',
        description: 'Zero-trust infrastructure and workload hardening.',
      });
    expect(cloudSubRes.status).toBe(201);
    const cloudSubjectId = cloudSubRes.body.data.id;

    const policySubRes = await request(app)
      .post('/api/v1/subjects')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        name: 'Public Policy',
        code: 'POL101',
        description: 'Governance and regulatory analysis.',
      });
    expect(policySubRes.status).toBe(201);
    const policySubjectId = policySubRes.body.data.id;

    // 2. Trainer declares competency, admin verifies, checks /match and /matrix
    const declareRes = await request(app)
      .post('/api/v1/competency')
      .set('Authorization', `Bearer ${trainer.token}`)
      .send({
        subject: cloudSubjectId,
        proficiency: 5,
        yearsOfExperience: 7,
        certifications: ['CCSP', 'AWS Security'],
      });
    expect(declareRes.status).toBe(201);
    const competencyId = declareRes.body.data.id;

    const verifyRes = await request(app)
      .patch(`/api/v1/competency/${competencyId}/verify`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ verified: true, notes: 'Verified credentials' });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.verified).toBe(true);

    const matchRes = await request(app)
      .get(`/api/v1/competency/match?subject=${cloudSubjectId}&limit=5`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(matchRes.status).toBe(200);
    expect(matchRes.body.data).toHaveLength(1);
    expect(matchRes.body.data[0].trainer.id).toBe(String(trainer.user._id));

    const matrixRes = await request(app)
      .get('/api/v1/competency/matrix')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(matrixRes.status).toBe(200);
    expect(matrixRes.body.data.gaps.some(g => g.subject.id === policySubjectId)).toBe(true);

    // 3. Admin creates & publishes courses (Cloud Security featured + Public Policy)
    const cloudCourseRes = await request(app)
      .post('/api/v1/courses')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        title: 'Cloud Infrastructure Security Operations',
        description: 'Hands-on defense, IAM boundaries, and incident readiness.',
        subject: cloudSubjectId,
        trainers: [String(trainer.user._id)],
        level: 'intermediate',
        durationHours: 16,
        tags: ['cloud security', 'iam', 'zero-trust'],
        isFeatured: true,
      });
    expect(cloudCourseRes.status).toBe(201);
    const cloudCourseId = cloudCourseRes.body.data.id;

    const policyCourseRes = await request(app)
      .post('/api/v1/courses')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        title: 'Policy Drafting Foundations',
        description: 'Drafting public-sector frameworks and briefs.',
        subject: policySubjectId,
        level: 'beginner',
        tags: ['policy'],
      });
    expect(policyCourseRes.status).toBe(201);
    const policyCourseId = policyCourseRes.body.data.id;

    await request(app)
      .patch(`/api/v1/courses/${cloudCourseId}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'published' })
      .expect(200);

    await request(app)
      .patch(`/api/v1/courses/${policyCourseId}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'published' })
      .expect(200);

    // 4. CMP-4: Trainee updates profile skills & gets personalized recommendations
    const profileRes = await request(app)
      .put('/api/v1/profiles/me')
      .set('Authorization', `Bearer ${trainee.token}`)
      .send({
        skills: [{ name: 'Cloud Security', level: 'advanced' }],
        interests: ['IAM'],
      });
    expect(profileRes.status).toBe(200);

    const recRes = await request(app)
      .get('/api/v1/competency/recommendations?limit=4')
      .set('Authorization', `Bearer ${trainee.token}`);
    expect(recRes.status).toBe(200);
    expect(recRes.body.data.length).toBeGreaterThanOrEqual(1);
    expect(recRes.body.data[0].course.id).toBe(cloudCourseId);
    expect(recRes.body.data[0].reason).toBe('skill_match');
    expect(recRes.body.data[0].matchedSkills).toContain('Cloud Security');

    // Enroll trainee in Cloud Security -> subsequent recommendations exclude already-enrolled course
    const enrollRes = await request(app)
      .post(`/api/v1/courses/${cloudCourseId}/enrollments`)
      .set('Authorization', `Bearer ${trainee.token}`)
      .send({});
    expect(enrollRes.status).toBe(201);

    const recAfterEnroll = await request(app)
      .get('/api/v1/competency/recommendations?limit=4')
      .set('Authorization', `Bearer ${trainee.token}`);
    expect(recAfterEnroll.status).toBe(200);
    expect(recAfterEnroll.body.data.some(r => r.course.id === cloudCourseId)).toBe(false);

    // 5. Upload presign -> Library item -> draft announcement suggestion -> Admin publishes -> GET /home
    const presignRes = await request(app)
      .post('/api/v1/uploads/presign')
      .set('Authorization', `Bearer ${trainer.token}`)
      .send({
        purpose: 'library',
        fileName: 'cloud-hardening-guide.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 245000,
      });
    expect(presignRes.status).toBe(200);

    const libRes = await request(app)
      .post('/api/v1/library-items')
      .set('Authorization', `Bearer ${trainer.token}`)
      .send({
        title: 'Cloud Hardening Checklist',
        type: 'document',
        subject: cloudSubjectId,
        course: cloudCourseId,
        file: {
          key: presignRes.body.data.fileKey,
          originalName: 'cloud-hardening-guide.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 245000,
        },
        tags: ['cloud', 'checklist'],
      });
    expect(libRes.status).toBe(201);
    const libraryItemId = libRes.body.data.id;

    // Draft suggestion created automatically by ADM-6 hook
    const suggestedRes = await request(app)
      .get('/api/v1/announcements?includeScheduled=true&type=new_content')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(suggestedRes.status).toBe(200);
    const draftSuggestion = suggestedRes.body.data.find(a => a.refId === libraryItemId);
    expect(draftSuggestion).toBeDefined();
    expect(draftSuggestion.isPublished).toBe(false);

    const publishAnnRes = await request(app)
      .patch(`/api/v1/announcements/${draftSuggestion.id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ isPublished: true, pinned: true });
    expect(publishAnnRes.status).toBe(200);

    const homeRes = await request(app).get('/api/v1/home');
    expect(homeRes.status).toBe(200);
    expect(homeRes.body.data.featuredCourses.some(c => c.id === cloudCourseId)).toBe(true);
    expect(homeRes.body.data.newContent.some(a => a.id === draftSuggestion.id)).toBe(true);

    // 6. Trainee completes library item & submits anonymous feedback -> rating recompute -> moderation
    const completeRes = await request(app)
      .post(`/api/v1/library-items/${libraryItemId}/complete`)
      .set('Authorization', `Bearer ${trainee.token}`)
      .send({});
    expect(completeRes.status).toBe(200);

    const fbRes = await request(app)
      .post('/api/v1/feedback')
      .set('Authorization', `Bearer ${trainee.token}`)
      .send({
        targetType: 'course',
        targetId: cloudCourseId,
        rating: 5,
        comment: 'Clear labs and practical security walkthroughs.',
        isAnonymous: true,
      });
    expect(fbRes.status).toBe(201);
    const feedbackId = fbRes.body.data.id;

    const trainerListFb = await request(app)
      .get(`/api/v1/feedback?targetType=course&targetId=${cloudCourseId}`)
      .set('Authorization', `Bearer ${trainer.token}`);
    expect(trainerListFb.status).toBe(200);
    expect(trainerListFb.body.data[0].trainee).toBeNull();

    const courseAfterFb = await Course.findById(cloudCourseId).lean();
    expect(courseAfterFb.avgRating).toBe(5);
    expect(courseAfterFb.ratingCount).toBe(1);

    const hideFbRes = await request(app)
      .patch(`/api/v1/feedback/${feedbackId}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ isHidden: true });
    expect(hideFbRes.status).toBe(200);

    const courseAfterHide = await Course.findById(cloudCourseId).lean();
    expect(courseAfterHide.avgRating).toBe(0);
    expect(courseAfterHide.ratingCount).toBe(0);

    // 7. RBAC checks & immutable audit trail verification
    const traineeMatrixRes = await request(app)
      .get('/api/v1/competency/matrix')
      .set('Authorization', `Bearer ${trainee.token}`);
    expect(traineeMatrixRes.status).toBe(403);

    const traineeAuditRes = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${trainee.token}`);
    expect(traineeAuditRes.status).toBe(403);

    const auditRes = await request(app)
      .get('/api/v1/admin/audit-logs?limit=50')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(auditRes.status).toBe(200);
    const actions = new Set(auditRes.body.data.map(entry => entry.action));
    expect(actions.has('subject.create')).toBe(true);
    expect(actions.has('competency.verify')).toBe(true);
    expect(actions.has('course.publish')).toBe(true);
    expect(actions.has('announcement.update')).toBe(true);
    expect(actions.has('feedback.hide')).toBe(true);
  });

  test('CMP-4 gracefully falls back to featured courses when user has no profile skills', async () => {
    const admin = await createAuthUser({ name: 'Admin Fallback', role: 'admin' });
    const trainee = await createAuthUser({ name: 'New Trainee', role: 'trainee' });

    const subj = await Subject.create({
      name: 'Digital Governance',
      code: 'DG101',
      createdBy: admin.user._id,
      isActive: true,
    });
    await Course.create({
      title: 'Featured Governance Essentials',
      slug: 'featured-governance-essentials',
      description: 'Core digital workflows for public teams.',
      subject: subj._id,
      status: 'published',
      isFeatured: true,
      avgRating: 4.7,
      ratingCount: 12,
      createdBy: admin.user._id,
    });

    const recRes = await request(app)
      .get('/api/v1/competency/recommendations?limit=5')
      .set('Authorization', `Bearer ${trainee.token}`);
    expect(recRes.status).toBe(200);
    expect(recRes.body.data).toHaveLength(1);
    expect(recRes.body.data[0].reason).toBe('featured');
    expect(recRes.body.data[0].matchedSkills).toEqual([]);
  });
});
