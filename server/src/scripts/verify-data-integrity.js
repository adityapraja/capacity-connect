import 'dotenv/config';
import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
import { User } from '../modules/users/index.js';
import { Course } from '../modules/courses/index.js';
import { Enrollment } from '../modules/enrollments/index.js';
import { Questionnaire } from '../modules/questionnaires/index.js';
import { Question } from '../modules/questions/index.js';
import { Attempt } from '../modules/attempts/index.js';
import { Certificate } from '../modules/certificates/index.js';
import { Feedback } from '../modules/feedback/index.js';
import { analyticsService } from '../modules/analytics/index.js';
import logger from '../utils/logger.js';

/**
 * Verifies cross-collection referential integrity and denormalized counter accuracy.
 */
export async function verifyDataIntegrity({ fix = false } = {}) {
  if (fix) {
    await analyticsService.reconcileCounters();
  }

  const [
    users,
    courses,
    enrollments,
    questionnaires,
    questions,
    attempts,
    certificates,
    feedbacks,
  ] = await Promise.all([
    User.find({ isDeleted: { $ne: true } })
      .select('_id')
      .lean(),
    Course.find({ isDeleted: { $ne: true } })
      .select('_id enrolledCount avgRating ratingCount')
      .lean(),
    Enrollment.find({ isDeleted: { $ne: true } })
      .select('_id course trainee status')
      .lean(),
    Questionnaire.find({ isDeleted: { $ne: true } })
      .select('_id course totalMarks questionCount')
      .lean(),
    Question.find({}).select('_id questionnaire marks').lean(),
    Attempt.find({}).select('_id questionnaire trainee course').lean(),
    Certificate.find({}).select('_id enrollment trainee course').lean(),
    Feedback.find({ targetType: 'course', isHidden: false }).select('course rating').lean(),
  ]);

  const userIds = new Set(users.map(u => String(u._id)));
  const courseIds = new Set(courses.map(c => String(c._id)));
  const qnrIds = new Set(questionnaires.map(q => String(q._id)));
  const enrollmentIds = new Set(enrollments.map(e => String(e._id)));

  const orphanedEnrollments = enrollments.filter(
    e => !courseIds.has(String(e.course)) || !userIds.has(String(e.trainee))
  );
  const orphanedAttempts = attempts.filter(
    a => !qnrIds.has(String(a.questionnaire)) || !userIds.has(String(a.trainee))
  );
  const orphanedCertificates = certificates.filter(
    c =>
      !enrollmentIds.has(String(c.enrollment)) ||
      !userIds.has(String(c.trainee)) ||
      !courseIds.has(String(c.course))
  );

  const activeEnrollmentCountByCourse = new Map();
  for (const enr of enrollments) {
    if (['enrolled', 'in_progress', 'completed'].includes(enr.status)) {
      const key = String(enr.course);
      activeEnrollmentCountByCourse.set(key, (activeEnrollmentCountByCourse.get(key) || 0) + 1);
    }
  }

  const ratingAggByCourse = new Map();
  for (const fb of feedbacks) {
    const key = String(fb.course);
    const curr = ratingAggByCourse.get(key) || { sum: 0, count: 0 };
    curr.sum += fb.rating;
    curr.count += 1;
    ratingAggByCourse.set(key, curr);
  }

  const courseCounterDrift = [];
  for (const course of courses) {
    const key = String(course._id);
    const expectedEnrolled = activeEnrollmentCountByCourse.get(key) || 0;
    const ratingInfo = ratingAggByCourse.get(key);
    const expectedRatingCount = ratingInfo ? ratingInfo.count : 0;
    const expectedAvgRating = ratingInfo
      ? Number((ratingInfo.sum / ratingInfo.count).toFixed(2))
      : 0;

    if (
      (course.enrolledCount ?? 0) !== expectedEnrolled ||
      (course.ratingCount ?? 0) !== expectedRatingCount ||
      (course.avgRating ?? 0) !== expectedAvgRating
    ) {
      courseCounterDrift.push({
        courseId: key,
        expected: {
          enrolledCount: expectedEnrolled,
          avgRating: expectedAvgRating,
          ratingCount: expectedRatingCount,
        },
        actual: {
          enrolledCount: course.enrolledCount ?? 0,
          avgRating: course.avgRating ?? 0,
          ratingCount: course.ratingCount ?? 0,
        },
      });
    }
  }

  const qTotalsByQnr = new Map();
  for (const q of questions) {
    const key = String(q.questionnaire);
    const curr = qTotalsByQnr.get(key) || { totalMarks: 0, questionCount: 0 };
    curr.totalMarks += q.marks ?? 1;
    curr.questionCount += 1;
    qTotalsByQnr.set(key, curr);
  }

  const questionnaireCounterDrift = [];
  for (const qnr of questionnaires) {
    const key = String(qnr._id);
    const expected = qTotalsByQnr.get(key) || { totalMarks: 0, questionCount: 0 };
    if (
      (qnr.totalMarks ?? 0) !== expected.totalMarks ||
      (qnr.questionCount ?? 0) !== expected.questionCount
    ) {
      questionnaireCounterDrift.push({
        questionnaireId: key,
        expected,
        actual: {
          totalMarks: qnr.totalMarks ?? 0,
          questionCount: qnr.questionCount ?? 0,
        },
      });
    }
  }

  const issueCount =
    orphanedEnrollments.length +
    orphanedAttempts.length +
    orphanedCertificates.length +
    courseCounterDrift.length +
    questionnaireCounterDrift.length;

  return {
    ok: issueCount === 0,
    issueCount,
    summary: {
      users: users.length,
      courses: courses.length,
      enrollments: enrollments.length,
      questionnaires: questionnaires.length,
      attempts: attempts.length,
      certificates: certificates.length,
    },
    issues: {
      orphanedEnrollments: orphanedEnrollments.map(e => String(e._id)),
      orphanedAttempts: orphanedAttempts.map(a => String(a._id)),
      orphanedCertificates: orphanedCertificates.map(c => String(c._id)),
      courseCounterDrift,
      questionnaireCounterDrift,
    },
  };
}

async function runCli() {
  const fix = process.argv.includes('--fix');
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error('MONGO_URI environment variable is required');
  }
  await mongoose.connect(mongoUri);
  try {
    const report = await verifyDataIntegrity({ fix });
    logger.info('Data integrity report', report);
    if (!report.ok) {
      process.exitCode = 1;
    }
  } finally {
    await mongoose.disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli().catch(err => {
    logger.error('Data integrity check failed', { error: err.message });
    process.exit(1);
  });
}
