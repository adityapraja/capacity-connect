import request from 'supertest';
import app from '../src/app.js';
import { AuditLog } from '../src/modules/audit/index.js';
import { hashPassword, signAccessToken } from '../src/modules/auth/index.js';
import { Competency, competencyService } from '../src/modules/competency/index.js';
import { Course } from '../src/modules/courses/index.js';
import { Enrollment } from '../src/modules/enrollments/index.js';
import { Feedback } from '../src/modules/feedback/index.js';
import { Subject } from '../src/modules/subjects/index.js';
import { uploadService } from '../src/modules/uploads/index.js';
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

describe('Uploads, Competency & Starter Library API', () => {
  beforeEach(async () => {
    await Promise.all([Subject.deleteMany({}), Course.deleteMany({})]);
  });

  describe('POST /api/v1/uploads/presign', () => {
    test('enforces auth, MIME whitelist, extension match, purpose rules, and size caps', async () => {
      const trainer = await createAuthUser({ name: 'Trainer', role: 'trainer' });

      const unauth = await request(app).post('/api/v1/uploads/presign').send({
        fileName: 'deck.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        purpose: 'library',
      });
      expect(unauth.status).toBe(401);

      const okPdf = await request(app)
        .post('/api/v1/uploads/presign')
        .set('Authorization', `Bearer ${trainer.token}`)
        .send({
          fileName: 'slides.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 2048,
          purpose: 'library',
        });
      expect(okPdf.status).toBe(200);
      expect(okPdf.body.data.fileKey).toContain(`library/${trainer.user.id}/`);
      expect(okPdf.body.data.uploadUrl).toContain('https://');
      expect(okPdf.body.data.expiresIn).toBe(300);

      // Unsupported MIME
      const badMime = await request(app)
        .post('/api/v1/uploads/presign')
        .set('Authorization', `Bearer ${trainer.token}`)
        .send({
          fileName: 'payload.exe',
          mimeType: 'application/x-msdownload',
          sizeBytes: 1024,
          purpose: 'library',
        });
      expect(badMime.status).toBe(415);
      expect(badMime.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');

      // Extension mismatch
      const badExt = await request(app)
        .post('/api/v1/uploads/presign')
        .set('Authorization', `Bearer ${trainer.token}`)
        .send({
          fileName: 'avatar.pdf',
          mimeType: 'image/png',
          sizeBytes: 1024,
          purpose: 'avatar',
        });
      expect(badExt.status).toBe(415);

      // Purpose mismatch (PDF rejected for avatar)
      const badPurpose = await request(app)
        .post('/api/v1/uploads/presign')
        .set('Authorization', `Bearer ${trainer.token}`)
        .send({
          fileName: 'doc.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1024,
          purpose: 'avatar',
        });
      expect(badPurpose.status).toBe(415);

      // Image > 5 MB -> 413
      const bigImage = await request(app)
        .post('/api/v1/uploads/presign')
        .set('Authorization', `Bearer ${trainer.token}`)
        .send({
          fileName: 'thumb.png',
          mimeType: 'image/png',
          sizeBytes: 6 * 1024 * 1024,
          purpose: 'thumbnail',
        });
      expect(bigImage.status).toBe(413);
      expect(bigImage.body.error.code).toBe('FILE_TOO_LARGE');

      // Video up to 1 GB allowed; > 1 GB rejected
      const okVideo = await request(app)
        .post('/api/v1/uploads/presign')
        .set('Authorization', `Bearer ${trainer.token}`)
        .send({
          fileName: 'lecture.mp4',
          mimeType: 'video/mp4',
          sizeBytes: 200 * 1024 * 1024,
          purpose: 'library',
        });
      expect(okVideo.status).toBe(200);
    });

    test('generates deterministic Cloudinary upload signatures, supports CLOUDINARY_URL, and enforces 20/hr rate limit', async () => {
      const parsed = uploadService.resolveCloudinaryConfig({
        CLOUDINARY_URL: 'cloudinary://123456:my-secret@demo-cloud',
      });
      expect(parsed).toEqual({
        cloudName: 'demo-cloud',
        apiKey: '123456',
        apiSecret: 'my-secret',
      });

      const signed = uploadService.createCloudinaryUploadPayload({
        fileKey: 'library/u1/deck.pdf',
        mimeType: 'application/pdf',
        cloudName: 'demo-cloud',
        apiKey: '123456',
        apiSecret: 'my-secret',
        timestamp: 1733392800,
      });
      expect(signed.uploadUrl).toBe('https://api.cloudinary.com/v1_1/demo-cloud/raw/upload');
      expect(signed.uploadMethod).toBe('POST');
      expect(signed.uploadFields).toEqual({
        api_key: '123456',
        timestamp: 1733392800,
        public_id: 'library/u1/deck.pdf',
        signature: uploadService.createCloudinarySignature(
          { public_id: 'library/u1/deck.pdf', timestamp: 1733392800 },
          'my-secret'
        ),
      });
      expect(signed.publicUrl).toBe(
        'https://res.cloudinary.com/demo-cloud/raw/upload/library/u1/deck.pdf'
      );

      const imgSigned = uploadService.createCloudinaryUploadPayload({
        fileKey: 'avatar/u1/photo.png',
        mimeType: 'image/png',
        cloudName: 'demo-cloud',
        apiKey: '123456',
        apiSecret: 'my-secret',
        timestamp: 1733392800,
      });
      expect(imgSigned.uploadUrl).toBe('https://api.cloudinary.com/v1_1/demo-cloud/image/upload');
      expect(imgSigned.uploadFields.public_id).toBe('avatar/u1/photo');

      const prevUrl = process.env.CLOUDINARY_URL;
      const origFetch = global.fetch;
      process.env.CLOUDINARY_URL = 'cloudinary://123456:my-secret@demo-cloud';
      global.fetch = async () => ({
        ok: true,
        json: async () => ({
          secure_url: 'https://res.cloudinary.com/demo-cloud/raw/upload/v1/certificates/cert.pdf',
        }),
      });
      try {
        const uploaded = await uploadService.uploadBuffer({
          buffer: Buffer.from('%PDF-1.4 test'),
          fileName: 'cert.pdf',
          mimeType: 'application/pdf',
          purpose: 'certificate',
        });
        expect(uploaded.stub).toBe(false);
        expect(uploaded.provider).toBe('cloudinary');
        expect(uploaded.url).toBe(
          'https://res.cloudinary.com/demo-cloud/raw/upload/v1/certificates/cert.pdf'
        );
      } finally {
        global.fetch = origFetch;
        if (prevUrl === undefined) delete process.env.CLOUDINARY_URL;
        else process.env.CLOUDINARY_URL = prevUrl;
      }

      const user = await createAuthUser({ name: 'RateLimitedUser', role: 'trainer' });
      for (let i = 0; i < 20; i += 1) {
        const res = await request(app)
          .post('/api/v1/uploads/presign')
          .set('Authorization', `Bearer ${user.token}`)
          .send({
            fileName: `file-${i}.pdf`,
            mimeType: 'application/pdf',
            sizeBytes: 1024,
            purpose: 'library',
          });
        expect(res.status).toBe(200);
      }

      const throttled = await request(app)
        .post('/api/v1/uploads/presign')
        .set('Authorization', `Bearer ${user.token}`)
        .send({
          fileName: 'file-21.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1024,
          purpose: 'library',
        });
      expect(throttled.status).toBe(429);
      expect(throttled.body.error.code).toBe('RATE_LIMITED');
    });
  });

  describe('Competency CRUD, Verify, Weighted Match & Matrix', () => {
    test('enforces RBAC, ownership, conflict prevention, verification reset, and audit logs', async () => {
      const admin = await createAuthUser({ name: 'Admin', role: 'admin' });
      const trainer1 = await createAuthUser({ name: 'Rahul Verma', role: 'trainer' });
      const trainer2 = await createAuthUser({ name: 'Priya Nair', role: 'trainer' });
      const trainee = await createAuthUser({ name: 'Anita Trainee', role: 'trainee' });

      const activeSubject = await Subject.create({ name: 'Data Analytics', code: 'DA101' });
      const inactiveSubject = await Subject.create({
        name: 'Legacy Ops',
        code: 'LEG101',
        isActive: false,
      });

      const forbiddenTrainee = await request(app)
        .get('/api/v1/competency')
        .set('Authorization', `Bearer ${trainee.token}`);
      expect(forbiddenTrainee.status).toBe(403);

      const inactiveErr = await request(app)
        .post('/api/v1/competency')
        .set('Authorization', `Bearer ${trainer1.token}`)
        .send({ subject: inactiveSubject.id, proficiency: 4, yearsOfExperience: 3 });
      expect(inactiveErr.status).toBe(400);

      // Trainer cannot declare for someone else
      const spoofed = await request(app)
        .post('/api/v1/competency')
        .set('Authorization', `Bearer ${trainer1.token}`)
        .send({
          trainer: trainer2.user.id,
          subject: activeSubject.id,
          proficiency: 4,
          yearsOfExperience: 3,
        });
      expect(spoofed.status).toBe(403);

      // Trainer declares competency
      const created = await request(app)
        .post('/api/v1/competency')
        .set('Authorization', `Bearer ${trainer1.token}`)
        .send({
          subject: activeSubject.id,
          proficiency: 5,
          yearsOfExperience: 7,
          certifications: ['Google Data Analytics'],
          evidenceUrls: ['https://certs.example.org/rahul-da'],
        });
      expect(created.status).toBe(201);
      expect(created.body.data.verified).toBe(false);
      const compId = created.body.data.id;

      // Duplicate trainer + subject -> 409
      const dup = await request(app)
        .post('/api/v1/competency')
        .set('Authorization', `Bearer ${trainer1.token}`)
        .send({ subject: activeSubject.id, proficiency: 3 });
      expect(dup.status).toBe(409);

      // Other trainer cannot list trainer1 or update/delete it
      const otherList = await request(app)
        .get(`/api/v1/competency?trainer=${trainer1.user.id}`)
        .set('Authorization', `Bearer ${trainer2.token}`);
      expect(otherList.status).toBe(403);

      const otherPatch = await request(app)
        .patch(`/api/v1/competency/${compId}`)
        .set('Authorization', `Bearer ${trainer2.token}`)
        .send({ proficiency: 2 });
      expect(otherPatch.status).toBe(403);

      // Admin verifies -> audit log written
      const verifyForbidden = await request(app)
        .patch(`/api/v1/competency/${compId}/verify`)
        .set('Authorization', `Bearer ${trainer1.token}`)
        .send({ verified: true });
      expect(verifyForbidden.status).toBe(403);

      const verifiedRes = await request(app)
        .patch(`/api/v1/competency/${compId}/verify`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ verified: true, notes: 'Verified against certificate' });
      expect(verifiedRes.status).toBe(200);
      expect(verifiedRes.body.data.verified).toBe(true);
      expect(verifiedRes.body.data.verifiedAt).toBeTruthy();

      const verifyLog = await AuditLog.findOne({
        action: 'competency.verify',
        entityId: compId,
      });
      expect(verifyLog).toBeTruthy();

      // Trainer editing proficiency resets verification status
      const edited = await request(app)
        .patch(`/api/v1/competency/${compId}`)
        .set('Authorization', `Bearer ${trainer1.token}`)
        .send({ yearsOfExperience: 9 });
      expect(edited.status).toBe(200);
      expect(edited.body.data.verified).toBe(false);

      // Trainer deletes own competency
      const del = await request(app)
        .delete(`/api/v1/competency/${compId}`)
        .set('Authorization', `Bearer ${trainer1.token}`);
      expect(del.status).toBe(200);
      expect(await Competency.findById(compId)).toBeNull();
    });

    test('weighted match scores trainers deterministically and matrix highlights subject gaps', async () => {
      const admin = await createAuthUser({ name: 'Admin', role: 'admin' });
      const trainerA = await createAuthUser({ name: 'Alpha Trainer', role: 'trainer' });
      const trainerB = await createAuthUser({ name: 'Beta Trainer', role: 'trainer' });
      const pendingTrainer = await createAuthUser({
        name: 'Pending Trainer',
        role: 'trainer',
        status: 'pending',
      });
      const trainee1 = await createAuthUser({ name: 'Trainee One', role: 'trainee' });

      const subAnalytics = await Subject.create({ name: 'Analytics', code: 'ANA101' });
      const subSecurity = await Subject.create({ name: 'Cyber Security', code: 'SEC101' });
      await Subject.create({ name: 'Cloud FinOps', code: 'FIN101' });

      const course = await Course.create({
        title: 'Analytics Course',
        slug: 'analytics-course',
        description: 'Sample course',
        subject: subAnalytics._id,
        createdBy: admin.user._id,
        status: 'published',
      });

      // Trainer A: prof 5 (0.5), years 10 (0.2), rating 5 (0.2), verified true (0.1) => score 1.0
      await Competency.create({
        trainer: trainerA.user._id,
        subject: subAnalytics._id,
        proficiency: 5,
        yearsOfExperience: 12,
        verified: true,
      });
      await Feedback.create({
        trainee: trainee1.user._id,
        course: course._id,
        targetType: 'trainer',
        targetId: trainerA.user._id,
        rating: 5,
      });

      // Trainer B: prof 4 (0.4), years 5 (0.1), rating 0 (0), verified false (0) => score 0.5
      await Competency.create({
        trainer: trainerB.user._id,
        subject: subAnalytics._id,
        proficiency: 4,
        yearsOfExperience: 5,
        verified: false,
      });
      // Trainer B unverified in Security -> Security should show as unverified_only gap
      await Competency.create({
        trainer: trainerB.user._id,
        subject: subSecurity._id,
        proficiency: 3,
        yearsOfExperience: 2,
        verified: false,
      });
      // Pending trainer must NEVER appear in match or matrix
      await Competency.create({
        trainer: pendingTrainer.user._id,
        subject: subAnalytics._id,
        proficiency: 5,
        yearsOfExperience: 10,
        verified: true,
      });

      const matchRes = await request(app)
        .get(`/api/v1/competency/match?subject=${subAnalytics.id}&limit=10`)
        .set('Authorization', `Bearer ${admin.token}`);
      expect(matchRes.status).toBe(200);
      expect(matchRes.body.data).toHaveLength(2);
      expect(matchRes.body.data[0].trainer.name).toBe('Alpha Trainer');
      expect(matchRes.body.data[0].score).toBe(1);
      expect(matchRes.body.data[0].avgRating).toBe(5);
      expect(matchRes.body.data[1].trainer.name).toBe('Beta Trainer');
      expect(matchRes.body.data[1].score).toBe(0.5);

      const unitSuggested = await competencyService.suggestTrainers(subAnalytics.id, 1);
      expect(unitSuggested).toHaveLength(1);
      expect(unitSuggested[0].trainer.id).toBe(trainerA.user.id);

      const matrixRes = await request(app)
        .get('/api/v1/competency/matrix')
        .set('Authorization', `Bearer ${admin.token}`);
      expect(matrixRes.status).toBe(200);
      expect(matrixRes.body.data.subjects).toHaveLength(3);
      expect(matrixRes.body.data.trainers).toHaveLength(2);
      const gapsByCode = Object.fromEntries(
        matrixRes.body.data.gaps.map(g => [g.subject.code, g.reason])
      );
      expect(gapsByCode).toEqual({
        FIN101: 'no_trainers',
        SEC101: 'unverified_only',
      });
    });
  });

  describe('Starter Library (/api/v1/library-items)', () => {
    test('creates with file/externalUrl, checks course/key ownership, and enforces trainee visibility', async () => {
      const admin = await createAuthUser({ name: 'Admin', role: 'admin' });
      const trainer = await createAuthUser({ name: 'Trainer', role: 'trainer' });
      const otherTrainer = await createAuthUser({ name: 'Other Trainer', role: 'trainer' });
      const enrolledTrainee = await createAuthUser({ name: 'Enrolled Trainee', role: 'trainee' });
      const outsiderTrainee = await createAuthUser({ name: 'Outsider Trainee', role: 'trainee' });

      const subject = await Subject.create({ name: 'Data Engineering', code: 'DE101' });
      const course = await Course.create({
        title: 'ETL Pipelines',
        slug: 'etl-pipelines',
        description: 'Batch & streaming',
        subject: subject._id,
        trainers: [trainer.user._id],
        createdBy: admin.user._id,
        status: 'published',
      });
      await Enrollment.create({
        course: course._id,
        trainee: enrolledTrainee.user._id,
        status: 'enrolled',
      });

      // Trainee cannot upload library items
      const forbiddenCreate = await request(app)
        .post('/api/v1/library-items')
        .set('Authorization', `Bearer ${enrolledTrainee.token}`)
        .send({
          title: 'Bad Item',
          type: 'link',
          subject: subject.id,
          externalUrl: 'https://example.org',
        });
      expect(forbiddenCreate.status).toBe(403);

      // Validation error: both file and externalUrl
      const invalidXor = await request(app)
        .post('/api/v1/library-items')
        .set('Authorization', `Bearer ${trainer.token}`)
        .send({
          title: 'Ambiguous Item',
          type: 'document',
          subject: subject.id,
          file: { key: `library/${trainer.user.id}/doc.pdf` },
          externalUrl: 'https://example.org/doc.pdf',
        });
      expect(invalidXor.status).toBe(422);

      // Ownership error: other trainer cannot attach to course they do not teach
      const wrongCourseTrainer = await request(app)
        .post('/api/v1/library-items')
        .set('Authorization', `Bearer ${otherTrainer.token}`)
        .send({
          title: 'Unauthorized Course Resource',
          type: 'link',
          subject: subject.id,
          course: course.id,
          externalUrl: 'https://example.org/guide',
        });
      expect(wrongCourseTrainer.status).toBe(403);

      // Ownership error: trainer cannot reference another user's upload key
      const wrongFileKey = await request(app)
        .post('/api/v1/library-items')
        .set('Authorization', `Bearer ${trainer.token}`)
        .send({
          title: 'Spoofed Key Resource',
          type: 'document',
          subject: subject.id,
          file: { key: `library/${otherTrainer.user.id}/secret.pdf` },
        });
      expect(wrongFileKey.status).toBe(403);

      // Trainer creates public-to-trainees PDF item via uploaded fileKey
      const publicDoc = await request(app)
        .post('/api/v1/library-items')
        .set('Authorization', `Bearer ${trainer.token}`)
        .send({
          title: 'SQL Cheat Sheet',
          type: 'document',
          subject: subject.id,
          visibility: 'all_trainees',
          tags: ['sql', 'reference'],
          file: {
            key: `library/${trainer.user.id}/sql-cheat.pdf`,
            mimeType: 'application/pdf',
            sizeBytes: 4096,
            originalName: 'sql-cheat.pdf',
          },
        });
      expect(publicDoc.status).toBe(201);

      // Trainer creates enrolled-only link item tied to course
      const courseLink = await request(app)
        .post('/api/v1/library-items')
        .set('Authorization', `Bearer ${trainer.token}`)
        .send({
          title: 'Airflow DAG Walkthrough',
          type: 'link',
          subject: subject.id,
          course: course.id,
          visibility: 'enrolled',
          tags: ['airflow'],
          externalUrl: 'https://docs.example.org/airflow-dag',
        });
      expect(courseLink.status).toBe(201);

      // Enrolled trainee sees both items
      const enrolledList = await request(app)
        .get('/api/v1/library-items')
        .set('Authorization', `Bearer ${enrolledTrainee.token}`);
      expect(enrolledList.status).toBe(200);
      expect(enrolledList.body.data).toHaveLength(2);

      // Outsider trainee sees only all_trainees item
      const outsiderList = await request(app)
        .get('/api/v1/library-items')
        .set('Authorization', `Bearer ${outsiderTrainee.token}`);
      expect(outsiderList.status).toBe(200);
      expect(outsiderList.body.data).toHaveLength(1);
      expect(outsiderList.body.data[0].title).toBe('SQL Cheat Sheet');

      // Tag & search filters
      const tagFiltered = await request(app)
        .get('/api/v1/library-items?tag=airflow')
        .set('Authorization', `Bearer ${admin.token}`);
      expect(tagFiltered.status).toBe(200);
      expect(tagFiltered.body.data).toHaveLength(1);
      expect(tagFiltered.body.data[0].title).toBe('Airflow DAG Walkthrough');
    });
  });
});
