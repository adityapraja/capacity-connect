import mongoose from 'mongoose';

export const oid = () => new mongoose.Types.ObjectId();

export const userFactory = (overrides = {}) => ({
  _id: oid(),
  name: 'Test User',
  email: `test-${Date.now()}@example.com`,
  passwordHash: '$2b$12$hash',
  role: 'trainee',
  status: 'approved',
  organization: 'Test Org',
  ...overrides,
});

export const profileFactory = (overrides = {}) => ({
  user: oid(),
  headline: 'Test Headline',
  bio: 'Test bio',
  interests: ['testing'],
  skills: [{ name: 'JavaScript', level: 'intermediate' }],
  ...overrides,
});

export const subjectFactory = (overrides = {}) => ({
  _id: oid(),
  name: 'Test Subject',
  code: `TS${Date.now()}`,
  description: 'Test subject description',
  isActive: true,
  ...overrides,
});

export const courseFactory = (overrides = {}) => ({
  _id: oid(),
  title: 'Test Course',
  slug: `test-course-${Date.now()}`,
  description: 'Test course description',
  subject: oid(),
  trainers: [oid()],
  level: 'beginner',
  durationHours: 10,
  startDate: new Date('2027-01-10T00:00:00.000Z'),
  endDate: new Date('2027-02-10T00:00:00.000Z'),
  capacity: 30,
  passPercentage: 60,
  status: 'published',
  createdBy: oid(),
  ...overrides,
});

export const enrollmentFactory = (overrides = {}) => ({
  _id: oid(),
  course: oid(),
  trainee: oid(),
  status: 'enrolled',
  progressPercent: 0,
  completedResources: [],
  enrolledAt: new Date(),
  ...overrides,
});

export const questionnaireFactory = (overrides = {}) => ({
  _id: oid(),
  title: 'Test Questionnaire',
  course: oid(),
  subject: oid(),
  createdBy: oid(),
  instructions: 'Test instructions',
  durationMinutes: 30,
  totalMarks: 20,
  passMarks: 12,
  questionCount: 10,
  opensAt: new Date('2027-01-15T04:00:00.000Z'),
  deadline: new Date('2027-01-20T12:00:00.000Z'),
  maxAttempts: 1,
  shuffleQuestions: true,
  shuffleOptions: false,
  showAnswersAfter: 'submission',
  status: 'published',
  ...overrides,
});

export const questionFactory = (overrides = {}) => ({
  _id: oid(),
  questionnaire: oid(),
  text: 'Test question?',
  options: [
    { id: 'a', text: 'Option A' },
    { id: 'b', text: 'Option B' },
    { id: 'c', text: 'Option C' },
    { id: 'd', text: 'Option D' },
  ],
  correctOptionIds: ['b'],
  marks: 1,
  negativeMarks: 0,
  explanation: 'Test explanation',
  order: 1,
  ...overrides,
});

export const attemptFactory = (overrides = {}) => ({
  _id: oid(),
  questionnaire: oid(),
  trainee: oid(),
  course: oid(),
  attemptNo: 1,
  startedAt: new Date(),
  expiresAt: new Date(Date.now() + 30 * 60 * 1000),
  answers: [],
  status: 'in_progress',
  ...overrides,
});

export const certificateFactory = (overrides = {}) => ({
  _id: oid(),
  enrollment: oid(),
  trainee: oid(),
  course: oid(),
  certificateNo: `CC-2027-${String(Date.now()).slice(-6)}`,
  verificationCode: Math.random().toString(36).substring(2, 14),
  issuedAt: new Date(),
  scorePercent: 85,
  ...overrides,
});
