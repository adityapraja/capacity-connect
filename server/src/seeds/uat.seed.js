import { User } from '../modules/users/index.js';
import { Subject } from '../modules/subjects/index.js';
import { Course } from '../modules/courses/index.js';
import { Enrollment } from '../modules/enrollments/index.js';
import { Questionnaire } from '../modules/questionnaires/index.js';
import { Question } from '../modules/questions/index.js';
import { Attempt } from '../modules/attempts/index.js';
import { certificateService } from '../modules/certificates/index.js';
import { Certificate } from '../modules/certificates/certificate.model.js';
import { hashPassword } from '../modules/auth/index.js';
import { analyticsService } from '../modules/analytics/index.js';

async function upsertApprovedUser({ name, email, role, organization, passwordHash }) {
  const existing = await User.findOne({ email }).lean();
  if (existing) return existing;

  return User.create({
    name,
    email,
    passwordHash,
    role,
    status: 'approved',
    emailVerified: true,
    organization,
  });
}

/**
 * Idempotently seeds UAT users, courses, enrollments, assessments, and sample certificate.
 */
export async function seedUatData() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed UAT accounts when NODE_ENV=production');
  }

  const defaultPassword = process.env.SEED_UAT_PASSWORD;
  if (!defaultPassword) {
    throw new Error('SEED_UAT_PASSWORD must be set for UAT seeding');
  }
  const passwordHash = await hashPassword(defaultPassword);

  const adminEmail = (process.env.SEED_ADMIN_EMAIL || '').trim().toLowerCase();
  const admin = adminEmail ? await User.findOne({ email: adminEmail }).lean() : null;

  const trainer = await upsertApprovedUser({
    name: 'UAT Lead Trainer',
    email: 'trainer.uat@capacity-connect.local',
    role: 'trainer',
    organization: 'National Training Institute',
    passwordHash,
  });

  const trainee = await upsertApprovedUser({
    name: 'UAT Demo Trainee',
    email: 'trainee.uat@capacity-connect.local',
    role: 'trainee',
    organization: 'District Capacity Cell',
    passwordHash,
  });

  const subject = await Subject.findOne({ code: 'DATA101' }).lean();
  if (!subject) {
    throw new Error('Starter subjects must be seeded before UAT seed');
  }

  let course = await Course.findOne({ slug: 'uat-data-analytics-foundations' }).lean();
  if (!course) {
    course = await Course.create({
      title: 'Data Analytics Foundations (UAT)',
      slug: 'uat-data-analytics-foundations',
      description: 'End-to-end UAT course covering data literacy, reporting, and assessment.',
      subject: subject._id,
      trainers: [trainer._id],
      level: 'beginner',
      durationHours: 12,
      startDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
      endDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      capacity: 100,
      passPercentage: 60,
      status: 'published',
      isFeatured: true,
      createdBy: admin?._id || trainer._id,
    });
  }

  let enrollment = await Enrollment.findOne({ course: course._id, trainee: trainee._id }).lean();
  if (!enrollment) {
    enrollment = await Enrollment.create({
      course: course._id,
      trainee: trainee._id,
      status: 'completed',
      progressPercent: 100,
      completedAt: new Date(),
    });
  }

  let qnr = await Questionnaire.findOne({
    course: course._id,
    title: 'UAT Baseline Assessment',
  }).lean();
  if (!qnr) {
    qnr = await Questionnaire.create({
      title: 'UAT Baseline Assessment',
      course: course._id,
      subject: subject._id,
      createdBy: trainer._id,
      instructions: 'Select the best option for each question.',
      durationMinutes: 30,
      totalMarks: 10,
      passMarks: 5,
      questionCount: 2,
      opensAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
      deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      maxAttempts: 3,
      showAnswersAfter: 'submission',
      status: 'published',
    });
  }

  let questions = await Question.find({ questionnaire: qnr._id }).sort({ order: 1 }).lean();
  if (questions.length === 0) {
    questions = await Question.insertMany([
      {
        questionnaire: qnr._id,
        text: 'Which metric best summarizes the central value when outliers exist?',
        options: [
          { id: 'a', text: 'Mean' },
          { id: 'b', text: 'Median' },
          { id: 'c', text: 'Range' },
          { id: 'd', text: 'Maximum' },
        ],
        correctOptionIds: ['b'],
        marks: 5,
        negativeMarks: 0,
        explanation: 'Median is resistant to extreme outliers.',
        order: 1,
      },
      {
        questionnaire: qnr._id,
        text: 'Which chart is best suited for comparing category counts?',
        options: [
          { id: 'a', text: 'Bar chart' },
          { id: 'b', text: 'Scatter plot' },
        ],
        correctOptionIds: ['a'],
        marks: 5,
        negativeMarks: 0,
        explanation: 'Bar charts compare discrete category counts clearly.',
        order: 2,
      },
    ]);
  }

  const existingAttempt = await Attempt.findOne({
    questionnaire: qnr._id,
    trainee: trainee._id,
    attemptNo: 1,
  }).lean();
  if (!existingAttempt) {
    await Attempt.create({
      questionnaire: qnr._id,
      trainee: trainee._id,
      course: course._id,
      attemptNo: 1,
      startedAt: new Date(Date.now() - 10 * 60 * 1000),
      expiresAt: new Date(Date.now() + 20 * 60 * 1000),
      submittedAt: new Date(),
      questionOrder: questions.map(q => q._id),
      answers: questions.map(q => ({
        question: q._id,
        selectedOptionIds: q._id.equals(questions[0]._id) ? ['b'] : ['a'],
        isCorrect: true,
        marksAwarded: 5,
      })),
      score: 10,
      totalMarks: 10,
      passMarks: 5,
      percentage: 100,
      passed: true,
      status: 'submitted',
    });
  }

  let cert = await Certificate.findOne({ enrollment: enrollment._id }).lean();
  if (!cert) {
    cert = await certificateService.issueCertificate(enrollment._id);
  }

  await analyticsService.reconcileCounters();

  return {
    trainerEmail: trainer.email,
    traineeEmail: trainee.email,
    courseSlug: course.slug,
    certificateNo: cert.certificateNo,
  };
}

export default seedUatData;
