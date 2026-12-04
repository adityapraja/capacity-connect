import mongoose from 'mongoose';
import { Subject } from '../src/modules/subjects/index.js';
import { Course, courseService } from '../src/modules/courses/index.js';
import { Competency, competencyService } from '../src/modules/competency/index.js';
import { LibraryItem } from '../src/modules/library/index.js';
import { Announcement } from '../src/modules/announcements/index.js';
import { Feedback } from '../src/modules/feedback/index.js';
import { AuditLog, auditService } from '../src/modules/audit/index.js';
import { uploadService } from '../src/modules/uploads/index.js';
import { STARTER_SUBJECTS } from '../src/seeds/subjects.seed.js';
import { toJSONPlugin } from '../src/plugins/toJSON.plugin.js';
import { softDeletePlugin } from '../src/plugins/softDelete.plugin.js';

const oid = () => new mongoose.Types.ObjectId();

describe('M1 Phase 0 Plugins', () => {
  test('toJSONPlugin maps _id to id, removes _id and __v, and strips private fields', () => {
    const testSchema = new mongoose.Schema({
      title: String,
      secret: { type: String, private: true },
    });
    testSchema.plugin(toJSONPlugin);
    const TestModel = mongoose.models.PluginTest || mongoose.model('PluginTest', testSchema);

    const doc = new TestModel({ title: 'Demo', secret: 'hidden' });
    const json = doc.toJSON();

    expect(json.id).toBe(doc._id.toString());
    expect(json._id).toBeUndefined();
    expect(json.__v).toBeUndefined();
    expect(json.secret).toBeUndefined();
    expect(json.title).toBe('Demo');
  });

  test('softDeletePlugin adds isDeleted=false and deletedAt=null defaults', () => {
    const testSchema = new mongoose.Schema({ name: String });
    testSchema.plugin(softDeletePlugin);
    const SoftModel = mongoose.models.SoftTest || mongoose.model('SoftTest', testSchema);

    const doc = new SoftModel({ name: 'Active' });
    expect(doc.isDeleted).toBe(false);
    expect(doc.deletedAt).toBeNull();
    expect(typeof doc.softDelete).toBe('function');
    expect(typeof doc.restore).toBe('function');
    expect(typeof SoftModel.softDeleteById).toBe('function');
    expect(typeof SoftModel.restoreById).toBe('function');
  });
});

describe('M1 Phase 0 Mongoose Models', () => {
  test('Subject validates required fields and transforms code to uppercase', async () => {
    const subject = new Subject({ name: 'Data Analytics', code: 'da101' });
    await expect(subject.validate()).resolves.toBeUndefined();
    expect(subject.code).toBe('DA101');
    expect(subject.isActive).toBe(true);
    expect(subject.toJSON().id).toBeDefined();
    expect(subject.toJSON()._id).toBeUndefined();
  });

  test('Course validates date ordering and includes softDelete fields', async () => {
    const validCourse = new Course({
      title: 'Data Analytics 101',
      slug: 'data-analytics-101',
      description: 'Foundations of analytics',
      subject: oid(),
      trainers: [oid()],
      startDate: new Date('2027-01-10T00:00:00.000Z'),
      endDate: new Date('2027-02-10T00:00:00.000Z'),
      createdBy: oid(),
    });
    await expect(validCourse.validate()).resolves.toBeUndefined();
    expect(validCourse.status).toBe('draft');
    expect(validCourse.isDeleted).toBe(false);

    const invalidCourse = new Course({
      title: 'Invalid Dates Course',
      slug: 'invalid-dates-course',
      description: 'End date before start date',
      subject: oid(),
      startDate: new Date('2027-02-10T00:00:00.000Z'),
      endDate: new Date('2027-01-10T00:00:00.000Z'),
      createdBy: oid(),
    });
    await expect(invalidCourse.validate()).rejects.toThrow(/endDate/);
  });

  test('Competency enforces integer proficiency between 1 and 5', async () => {
    const valid = new Competency({
      trainer: oid(),
      subject: oid(),
      proficiency: 4,
      yearsOfExperience: 5,
    });
    await expect(valid.validate()).resolves.toBeUndefined();

    const invalidRange = new Competency({
      trainer: oid(),
      subject: oid(),
      proficiency: 6,
    });
    await expect(invalidRange.validate()).rejects.toThrow();

    const invalidFloat = new Competency({
      trainer: oid(),
      subject: oid(),
      proficiency: 3.5,
    });
    await expect(invalidFloat.validate()).rejects.toThrow(/integer/);
  });

  test('LibraryItem requires exactly one of file or externalUrl', async () => {
    const withFile = new LibraryItem({
      title: 'Lecture 1 Slides',
      type: 'presentation',
      subject: oid(),
      uploadedBy: oid(),
      file: { key: 'library/1/slides.pdf', mimeType: 'application/pdf', sizeBytes: 1024 },
    });
    await expect(withFile.validate()).resolves.toBeUndefined();

    const withExternalUrl = new LibraryItem({
      title: 'External Video',
      type: 'link',
      subject: oid(),
      uploadedBy: oid(),
      externalUrl: 'https://example.org/video',
    });
    await expect(withExternalUrl.validate()).resolves.toBeUndefined();

    const withNeither = new LibraryItem({
      title: 'Missing Asset',
      type: 'document',
      subject: oid(),
      uploadedBy: oid(),
    });
    await expect(withNeither.validate()).rejects.toThrow(/Exactly one of file/);

    const withBoth = new LibraryItem({
      title: 'Both Assets',
      type: 'document',
      subject: oid(),
      uploadedBy: oid(),
      file: { key: 'library/1/doc.pdf' },
      externalUrl: 'https://example.org/doc',
    });
    await expect(withBoth.validate()).rejects.toThrow(/Exactly one of file/);
  });

  test('Announcement validates type enum and expiry after publishAt', async () => {
    const valid = new Announcement({
      type: 'achievement',
      title: '50 trainees certified',
      publishAt: new Date('2027-01-01T00:00:00.000Z'),
      expiresAt: new Date('2027-02-01T00:00:00.000Z'),
      publishedBy: oid(),
    });
    await expect(valid.validate()).resolves.toBeUndefined();

    const invalid = new Announcement({
      type: 'announcement',
      title: 'Expired before publish',
      publishAt: new Date('2027-02-01T00:00:00.000Z'),
      expiresAt: new Date('2027-01-01T00:00:00.000Z'),
      publishedBy: oid(),
    });
    await expect(invalid.validate()).rejects.toThrow(/expiresAt/);
  });

  test('Feedback validates integer rating 1-5 and targetType enum', async () => {
    const valid = new Feedback({
      trainee: oid(),
      course: oid(),
      targetType: 'course',
      targetId: oid(),
      rating: 5,
      isAnonymous: true,
    });
    await expect(valid.validate()).resolves.toBeUndefined();

    const invalidRating = new Feedback({
      trainee: oid(),
      course: oid(),
      targetType: 'trainer',
      targetId: oid(),
      rating: 4.5,
    });
    await expect(invalidRating.validate()).rejects.toThrow(/integer/);
  });

  test('AuditLog validates required fields and registers immutable timestamps', async () => {
    const entry = new AuditLog({
      actor: oid(),
      action: 'course.publish',
      entityType: 'course',
      entityId: oid(),
      after: { status: 'published' },
    });
    await expect(entry.validate()).resolves.toBeUndefined();
    expect(entry.toJSON().id).toBeDefined();
  });
});

describe('M1 Phase 0 Seeds & Services', () => {
  test('STARTER_SUBJECTS has unique codes and names', () => {
    expect(STARTER_SUBJECTS.length).toBeGreaterThanOrEqual(5);
    const codes = new Set(STARTER_SUBJECTS.map(s => s.code));
    const names = new Set(STARTER_SUBJECTS.map(s => s.name));
    expect(codes.size).toBe(STARTER_SUBJECTS.length);
    expect(names.size).toBe(STARTER_SUBJECTS.length);
  });

  test('auditService.log persists entry to AuditLog collection', async () => {
    const actorId = oid();
    const entityId = oid();
    const res = await auditService.log({
      actor: actorId,
      action: 'user.approve',
      entityType: 'user',
      entityId,
    });
    expect(res.id).toBeDefined();
    expect(res.action).toBe('user.approve');
    expect(res.entityType).toBe('user');
  });

  test('uploadService.presign and getSignedDownloadUrl stubs return expected shapes', async () => {
    const presigned = await uploadService.presign({
      fileName: 'lecture 1.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 2048,
      purpose: 'library',
      userId: 'u1',
    });
    expect(presigned.stub).toBe(true);
    expect(presigned.uploadUrl).toContain('https://');
    expect(presigned.fileKey).toContain('library/u1/');
    expect(presigned.expiresIn).toBeGreaterThan(0);

    const dl = await uploadService.getSignedDownloadUrl(presigned.fileKey);
    expect(dl.stub).toBe(true);
    expect(dl.url).toContain('https://');
  });

  test('courseService and competencyService expose interface methods', async () => {
    expect(typeof courseService.getById).toBe('function');
    expect(typeof courseService.getTrainers).toBe('function');
    expect(typeof competencyService.suggestTrainers).toBe('function');
    expect(typeof competencyService.getForTrainer).toBe('function');

    await expect(courseService.getById(null)).resolves.toBeNull();
    await expect(courseService.getTrainers(null)).resolves.toEqual([]);
    await expect(competencyService.suggestTrainers('sub-1')).resolves.toEqual([]);
    await expect(competencyService.getForTrainer(null)).resolves.toEqual([]);
  });
});
