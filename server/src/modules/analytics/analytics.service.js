import mongoose from 'mongoose';
import { User } from '../users/index.js';
import { Course } from '../courses/index.js';
import { Enrollment } from '../enrollments/index.js';
import { Attempt } from '../attempts/index.js';
import { Certificate } from '../certificates/index.js';
import { Feedback } from '../feedback/index.js';
import { Questionnaire } from '../questionnaires/index.js';
import { Question } from '../questions/index.js';
import { getOrSetCache, invalidateAnalyticsCache } from './analytics.cache.js';
import { AnalyticsSnapshot } from './analyticsSnapshot.model.js';

const COMPLETED_ATTEMPT_STATUSES = ['submitted', 'auto_submitted'];
const CACHE_TTL_SECONDS = 60;

export function buildDateRangeFilter(from, to) {
  if (!from && !to) return null;
  const range = {};
  if (from) range.$gte = new Date(from);
  if (to) {
    const end = new Date(to);
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(to).trim())) {
      end.setUTCHours(23, 59, 59, 999);
    }
    range.$lte = end;
  }
  return range;
}

function getBucketFormat(groupBy) {
  if (groupBy === 'day') return '%Y-%m-%d';
  if (groupBy === 'month') return '%Y-%m';
  return '%G-W%V';
}

function cacheKey(name, params = {}) {
  const normalized = Object.keys(params)
    .sort()
    .filter(k => params[k] !== undefined && params[k] !== '')
    .map(k => `${k}=${params[k]}`)
    .join('&');
  return normalized ? `${name}:${normalized}` : name;
}

async function computeOverview() {
  const [userAgg, courseAgg, enrollments, attemptAgg, certificates, activeEnrollments] =
    await Promise.all([
      User.aggregate([
        { $match: { isDeleted: { $ne: true } } },
        {
          $group: {
            _id: { role: '$role', status: '$status' },
            count: { $sum: 1 },
          },
        },
      ]),
      Course.aggregate([
        { $match: { isDeleted: { $ne: true } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Enrollment.countDocuments({ status: { $ne: 'dropped' } }),
      Attempt.aggregate([
        { $match: { status: { $in: COMPLETED_ATTEMPT_STATUSES } } },
        {
          $group: {
            _id: null,
            conducted: { $sum: 1 },
            avgScore: { $avg: { $ifNull: ['$percentage', 0] } },
            passedCount: { $sum: { $cond: [{ $eq: ['$passed', true] }, 1, 0] } },
          },
        },
      ]),
      Certificate.countDocuments({ revokedAt: null }),
      Enrollment.countDocuments({ status: { $in: ['in_progress', 'completed'] } }),
    ]);

  const users = { trainee: 0, trainer: 0, admin: 0, pending: 0 };
  for (const row of userAgg) {
    const { role, status } = row._id || {};
    if (status === 'pending') {
      users.pending += row.count;
    }
    if (status === 'approved' && role in users) {
      users[role] += row.count;
    }
  }

  const courses = { published: 0, draft: 0 };
  for (const row of courseAgg) {
    if (row._id === 'published' || row._id === 'draft') {
      courses[row._id] += row.count;
    }
  }

  const attemptStats = attemptAgg[0] || { conducted: 0, avgScore: 0, passedCount: 0 };
  const conducted = attemptStats.conducted || 0;

  return {
    users,
    courses,
    enrollments,
    assessments: {
      conducted,
      avgScore: conducted ? Number((attemptStats.avgScore || 0).toFixed(1)) : 0,
      passRate: conducted ? Number((attemptStats.passedCount / conducted).toFixed(2)) : 0,
    },
    certificates,
    participationRate: enrollments
      ? Number(Math.min(1, activeEnrollments / enrollments).toFixed(2))
      : 0,
  };
}

export function getOverview() {
  return getOrSetCache(cacheKey('overview'), CACHE_TTL_SECONDS, computeOverview);
}

export function getEnrollmentSeries(query = {}) {
  const { from, to, groupBy = 'week' } = query;
  return getOrSetCache(
    cacheKey('enrollments', { from, to, groupBy }),
    CACHE_TTL_SECONDS,
    async () => {
      const match = { isDeleted: { $ne: true }, status: { $ne: 'dropped' } };
      const range = buildDateRangeFilter(from, to);
      if (range) match.enrolledAt = range;

      const format = getBucketFormat(groupBy);
      const rows = await Enrollment.aggregate([
        { $match: match },
        {
          $group: {
            _id: { $dateToString: { format, date: '$enrolledAt' } },
            enrollments: { $sum: 1 },
            completions: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
          },
        },
        { $sort: { _id: 1 } },
        { $project: { _id: 0, label: '$_id', enrollments: 1, completions: 1 } },
      ]);
      return rows;
    }
  );
}

export function getAssessmentStats(query = {}) {
  const { from, to, subject, course } = query;
  return getOrSetCache(
    cacheKey('assessments', { from, to, subject, course }),
    CACHE_TTL_SECONDS,
    async () => {
      const match = { status: { $in: COMPLETED_ATTEMPT_STATUSES } };
      const range = buildDateRangeFilter(from, to);
      if (range) match.submittedAt = range;
      if (course) match.course = new mongoose.Types.ObjectId(course);

      const pipeline = [
        { $match: match },
        {
          $group: {
            _id: '$course',
            attempts: { $sum: 1 },
            avgScore: { $avg: { $ifNull: ['$percentage', 0] } },
            passedCount: { $sum: { $cond: [{ $eq: ['$passed', true] }, 1, 0] } },
          },
        },
        {
          $lookup: {
            from: 'courses',
            localField: '_id',
            foreignField: '_id',
            pipeline: [{ $project: { title: 1, subject: 1 } }],
            as: 'courseDoc',
          },
        },
        { $unwind: { path: '$courseDoc', preserveNullAndEmptyArrays: true } },
      ];

      if (subject) {
        pipeline.push({
          $match: { 'courseDoc.subject': new mongoose.Types.ObjectId(subject) },
        });
      }

      pipeline.push(
        {
          $lookup: {
            from: 'subjects',
            localField: 'courseDoc.subject',
            foreignField: '_id',
            pipeline: [{ $project: { name: 1 } }],
            as: 'subjectDoc',
          },
        },
        { $unwind: { path: '$subjectDoc', preserveNullAndEmptyArrays: true } },
        { $sort: { attempts: -1 } },
        {
          $project: {
            _id: 0,
            subject: { $ifNull: ['$subjectDoc.name', 'Unassigned'] },
            course: { $ifNull: ['$courseDoc.title', 'Unknown Course'] },
            attempts: 1,
            avgScore: { $round: ['$avgScore', 1] },
            passRate: {
              $round: [{ $cond: ['$attempts', { $divide: ['$passedCount', '$attempts'] }, 0] }, 2],
            },
          },
        }
      );

      return Attempt.aggregate(pipeline);
    }
  );
}

export function getParticipationStats(query = {}) {
  const { from, to } = query;
  return getOrSetCache(cacheKey('participation', { from, to }), CACHE_TTL_SECONDS, async () => {
    const match = { isDeleted: { $ne: true }, status: { $ne: 'dropped' } };
    const range = buildDateRangeFilter(from, to);
    if (range) match.enrolledAt = range;

    return Enrollment.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$course',
          enrolled: { $sum: 1 },
          active: {
            $sum: { $cond: [{ $in: ['$status', ['in_progress', 'completed']] }, 1, 0] },
          },
        },
      },
      {
        $lookup: {
          from: 'courses',
          localField: '_id',
          foreignField: '_id',
          as: 'courseDoc',
        },
      },
      { $unwind: { path: '$courseDoc', preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: 'users',
          localField: 'courseDoc.trainers',
          foreignField: '_id',
          as: 'trainerDocs',
        },
      },
      { $sort: { enrolled: -1 } },
      {
        $project: {
          _id: 0,
          course: { $ifNull: ['$courseDoc.title', 'Unknown Course'] },
          trainers: {
            $map: { input: '$trainerDocs', as: 't', in: '$$t.name' },
          },
          enrolled: 1,
          active: 1,
          participationRate: {
            $round: [{ $cond: ['$enrolled', { $divide: ['$active', '$enrolled'] }, 0] }, 2],
          },
        },
      },
    ]);
  });
}

export function getFeedbackStats(query = {}) {
  const { from, to } = query;
  return getOrSetCache(cacheKey('feedback', { from, to }), CACHE_TTL_SECONDS, async () => {
    const match = { isHidden: { $ne: true } };
    const range = buildDateRangeFilter(from, to);
    if (range) match.createdAt = range;

    return Feedback.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$course',
          avgRating: { $avg: '$rating' },
          count: { $sum: 1 },
        },
      },
      {
        $lookup: {
          from: 'courses',
          localField: '_id',
          foreignField: '_id',
          as: 'courseDoc',
        },
      },
      { $unwind: { path: '$courseDoc', preserveNullAndEmptyArrays: true } },
      { $sort: { avgRating: -1, count: -1 } },
      {
        $project: {
          _id: 0,
          course: { $ifNull: ['$courseDoc.title', 'Unknown Course'] },
          avgRating: { $round: ['$avgRating', 2] },
          count: 1,
        },
      },
    ]);
  });
}

export function getCertificationSeries(query = {}) {
  const { from, to, groupBy = 'week' } = query;
  return getOrSetCache(
    cacheKey('certifications', { from, to, groupBy }),
    CACHE_TTL_SECONDS,
    async () => {
      const match = { revokedAt: null };
      const range = buildDateRangeFilter(from, to);
      if (range) match.issuedAt = range;

      const format = getBucketFormat(groupBy);
      return Certificate.aggregate([
        { $match: match },
        {
          $group: {
            _id: { $dateToString: { format, date: '$issuedAt' } },
            issued: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
        { $project: { _id: 0, label: '$_id', issued: 1 } },
      ]);
    }
  );
}

export async function computeAndSaveSnapshot(date = new Date()) {
  const snapshotKey = date.toISOString().slice(0, 10);
  const overview = await computeOverview();
  const doc = await AnalyticsSnapshot.findOneAndUpdate(
    { snapshotKey },
    { $set: { overview, generatedAt: new Date() } },
    { upsert: true, returnDocument: 'after' }
  );
  await invalidateAnalyticsCache();
  return doc.toJSON();
}

export async function reconcileCounters() {
  const [enrollmentCounts, feedbackRatings, questionTotals, courses, questionnaires] =
    await Promise.all([
      Enrollment.aggregate([
        {
          $match: {
            isDeleted: { $ne: true },
            status: { $in: ['enrolled', 'in_progress', 'completed'] },
          },
        },
        { $group: { _id: '$course', count: { $sum: 1 } } },
      ]),
      Feedback.aggregate([
        { $match: { targetType: 'course', isHidden: false } },
        {
          $group: {
            _id: '$course',
            avgRating: { $avg: '$rating' },
            ratingCount: { $sum: 1 },
          },
        },
      ]),
      Question.aggregate([
        {
          $group: {
            _id: '$questionnaire',
            totalMarks: { $sum: { $ifNull: ['$marks', 1] } },
            questionCount: { $sum: 1 },
          },
        },
      ]),
      Course.find({ isDeleted: { $ne: true } })
        .select('_id enrolledCount avgRating ratingCount')
        .lean(),
      Questionnaire.find({ isDeleted: { $ne: true } })
        .select('_id totalMarks questionCount')
        .lean(),
    ]);

  const enrollmentMap = new Map(enrollmentCounts.map(r => [String(r._id), r.count]));
  const ratingMap = new Map(
    feedbackRatings.map(r => [
      String(r._id),
      { avgRating: Number((r.avgRating || 0).toFixed(2)), ratingCount: r.ratingCount || 0 },
    ])
  );
  const questionMap = new Map(
    questionTotals.map(r => [
      String(r._id),
      { totalMarks: r.totalMarks || 0, questionCount: r.questionCount || 0 },
    ])
  );

  let coursesFixed = 0;
  const courseOps = [];
  for (const course of courses) {
    const idStr = String(course._id);
    const enrolledCount = enrollmentMap.get(idStr) ?? 0;
    const ratingInfo = ratingMap.get(idStr) ?? { avgRating: 0, ratingCount: 0 };

    if (
      (course.enrolledCount ?? 0) !== enrolledCount ||
      (course.avgRating ?? 0) !== ratingInfo.avgRating ||
      (course.ratingCount ?? 0) !== ratingInfo.ratingCount
    ) {
      coursesFixed += 1;
      courseOps.push({
        updateOne: {
          filter: { _id: course._id },
          update: {
            $set: {
              enrolledCount,
              avgRating: ratingInfo.avgRating,
              ratingCount: ratingInfo.ratingCount,
            },
          },
        },
      });
    }
  }
  if (courseOps.length > 0) {
    await Course.bulkWrite(courseOps);
  }

  let questionnairesFixed = 0;
  const qnrOps = [];
  for (const qnr of questionnaires) {
    const idStr = String(qnr._id);
    const totals = questionMap.get(idStr) ?? { totalMarks: 0, questionCount: 0 };

    if (
      (qnr.totalMarks ?? 0) !== totals.totalMarks ||
      (qnr.questionCount ?? 0) !== totals.questionCount
    ) {
      questionnairesFixed += 1;
      qnrOps.push({
        updateOne: {
          filter: { _id: qnr._id },
          update: {
            $set: {
              totalMarks: totals.totalMarks,
              questionCount: totals.questionCount,
            },
          },
        },
      });
    }
  }
  if (qnrOps.length > 0) {
    await Questionnaire.bulkWrite(qnrOps);
  }

  if (coursesFixed > 0 || questionnairesFixed > 0) {
    await invalidateAnalyticsCache();
  }

  return { coursesFixed, questionnairesFixed };
}

export const analyticsService = {
  getOverview,
  getEnrollmentSeries,
  getAssessmentStats,
  getParticipationStats,
  getFeedbackStats,
  getCertificationSeries,
  computeAndSaveSnapshot,
  reconcileCounters,
};

export default analyticsService;
