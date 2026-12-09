import request from 'supertest';
import app from '../src/app.js';
import { User } from '../src/modules/users/user.model.js';
import { Subject } from '../src/modules/subjects/subject.model.js';
import { Course } from '../src/modules/courses/course.model.js';
import { courseFactory, subjectFactory, userFactory } from './factories.js';

describe('Next.js Migration Phase M4 - Public Published Courses Endpoints', () => {
  test('GET /api/v1/courses/public returns only published courses with no trainer PII and supports filters', async () => {
    const subject = await Subject.create(subjectFactory({ name: 'Data Systems', code: 'DATA401' }));
    const trainer = await User.create(
      userFactory({
        name: 'Trainer Kavita',
        email: 'kavita-private@org.in',
        role: 'trainer',
        status: 'approved',
        organization: 'National Academy',
      })
    );

    await Course.create(
      courseFactory({
        title: 'Public Published Course',
        slug: 'public-published-course',
        subject: subject._id,
        trainers: [trainer._id],
        status: 'published',
        level: 'intermediate',
        thumbnailKey: 'internal/secret-key.png',
        createdBy: trainer._id,
      })
    );
    await Course.create(
      courseFactory({
        title: 'Secret Draft Course',
        slug: 'secret-draft-course',
        subject: subject._id,
        trainers: [trainer._id],
        status: 'draft',
        createdBy: trainer._id,
      })
    );
    await Course.create(
      courseFactory({
        title: 'Archived Old Course',
        slug: 'archived-old-course',
        subject: subject._id,
        trainers: [trainer._id],
        status: 'archived',
        createdBy: trainer._id,
      })
    );

    const res = await request(app).get('/api/v1/courses/public?status=draft&level=intermediate');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(1);
    const [course] = res.body.data;
    expect(course.title).toBe('Public Published Course');
    expect(course.slug).toBe('public-published-course');
    expect(course.thumbnailKey).toBeUndefined();
    expect(course.createdBy).toBeUndefined();
    expect(course.trainers[0].name).toBe('Trainer Kavita');
    expect(course.trainers[0].organization).toBe('National Academy');
    expect(course.trainers[0].email).toBeUndefined();
  });

  test('GET /api/v1/courses/public/:idOrSlug resolves by slug or ObjectId and returns 404 for unpublished', async () => {
    const subject = await Subject.create(
      subjectFactory({ name: 'Policy Analytics', code: 'POL401' })
    );
    const trainer = await User.create(
      userFactory({
        name: 'Trainer Arjun',
        email: 'arjun-private@org.in',
        role: 'trainer',
        status: 'approved',
      })
    );

    const published = await Course.create(
      courseFactory({
        title: 'Policy Analytics Fundamentals',
        slug: 'policy-analytics-fundamentals',
        subject: subject._id,
        trainers: [trainer._id],
        status: 'published',
        createdBy: trainer._id,
      })
    );
    const draft = await Course.create(
      courseFactory({
        title: 'Unpublished Draft',
        slug: 'unpublished-draft',
        subject: subject._id,
        status: 'draft',
        createdBy: trainer._id,
      })
    );

    const bySlug = await request(app).get('/api/v1/courses/public/policy-analytics-fundamentals');
    expect(bySlug.status).toBe(200);
    expect(bySlug.body.data.id).toBe(String(published._id));
    expect(bySlug.body.data.trainers[0].email).toBeUndefined();

    const byId = await request(app).get(`/api/v1/courses/public/${published._id}`);
    expect(byId.status).toBe(200);
    expect(byId.body.data.slug).toBe('policy-analytics-fundamentals');

    const draftBySlug = await request(app).get('/api/v1/courses/public/unpublished-draft');
    expect(draftBySlug.status).toBe(404);

    const draftById = await request(app).get(`/api/v1/courses/public/${draft._id}`);
    expect(draftById.status).toBe(404);
  });
});
