import mongoose from 'mongoose';
import { User } from '../users/index.js';
import { Course } from '../courses/index.js';
import { Enrollment } from '../enrollments/index.js';
import { Attempt } from '../attempts/index.js';
import { Certificate } from '../certificates/index.js';
import { Feedback } from '../feedback/index.js';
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
          $lookup: {
            from: 'courses',
            localField: 'course',
            foreignField: '_id',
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
            as: 'subjectDoc',
          },
        },
        { $unwind: { path: '$subjectDoc', preserveNullAndEmptyArrays: true } },
        {
          $group: {
            _id: {
              courseId: '$course',
              subjectName: { $ifNull: ['$subjectDoc.name', 'Unassigned'] },
              courseTitle: { $ifNull: ['$courseDoc.title', 'Unknown Course'] },
            },
            attempts: { $sum: 1 },
            avgScore: { $avg: { $ifNull: ['$percentage', 0] } },
            passedCount: { $sum: { $cond: [{ $eq: ['$passed', true] }, 1, 0] } },
          },
        },
        { $sort: { attempts: -1 } },
        {
          $project: {
            _id: 0,
            subject: '$_id.subjectName',
            course: '$_id.courseTitle',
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
    { upsert: true, new: true }
  );
  await invalidateAnalyticsCache();
  return doc.toJSON();
}

export const analyticsService = {
  getOverview,
  getEnrollmentSeries,
  getAssessmentStats,
  getParticipationStats,
  getFeedbackStats,
  getCertificationSeries,
  computeAndSaveSnapshot,
};

export default analyticsService;
