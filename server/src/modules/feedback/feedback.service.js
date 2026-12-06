import mongoose from 'mongoose';
import { ApiError } from '../../utils/ApiError.js';
import { buildPaginationMeta, parseSort } from '../../utils/pagination.js';
import { auditService } from '../audit/index.js';
import { Course } from '../courses/index.js';
import { Enrollment, enrollmentService } from '../enrollments/index.js';
import { LibraryItem } from '../library/index.js';
import { User } from '../users/index.js';
import Feedback from './feedback.model.js';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const ACTIVE_ENROLL_STATUSES = ['enrolled', 'in_progress', 'completed'];

function snapshotFeedback(doc) {
  return {
    targetType: doc.targetType,
    targetId: String(doc.targetId),
    course: String(doc.course),
    rating: doc.rating,
    isAnonymous: Boolean(doc.isAnonymous),
    isHidden: Boolean(doc.isHidden),
  };
}

function maskIdentityIfAnonymous(serialized, actor) {
  if (serialized.isAnonymous && actor?.role !== 'trainee') {
    return { ...serialized, trainee: null };
  }
  return serialized;
}

async function recomputeCourseRatings(courseId) {
  if (!courseId || !mongoose.isValidObjectId(courseId)) return;

  const courseObjectId = new mongoose.Types.ObjectId(String(courseId));
  const [agg] = await Feedback.aggregate([
    {
      $match: {
        course: courseObjectId,
        targetType: 'course',
        isHidden: false,
      },
    },
    {
      $group: {
        _id: '$course',
        avgRating: { $avg: '$rating' },
        ratingCount: { $sum: 1 },
      },
    },
  ]);

  await Course.findByIdAndUpdate(courseObjectId, {
    avgRating: agg ? Number(agg.avgRating.toFixed(2)) : 0,
    ratingCount: agg ? agg.ratingCount : 0,
  });
}

async function resolveTargetAndCourse(traineeId, dto) {
  if (dto.targetType === 'course') {
    const course = await Course.findById(dto.targetId).select('_id status').lean();
    if (!course) {
      throw ApiError.notFound('Course not found.');
    }
    const enrolled = await enrollmentService.isEnrolled(traineeId, course._id);
    if (!enrolled) {
      throw ApiError.forbidden(
        'NOT_ENROLLED',
        'You must be enrolled in this course to submit feedback.'
      );
    }
    return course._id;
  }

  if (dto.targetType === 'trainer') {
    const trainer = await User.findOne({ _id: dto.targetId, role: 'trainer', isDeleted: false })
      .select('_id')
      .lean();
    if (!trainer) {
      throw ApiError.notFound('Trainer not found.');
    }

    if (dto.course) {
      const course = await Course.findById(dto.course).select('_id trainers').lean();
      if (!course) {
        throw ApiError.notFound('Course not found.');
      }
      const teaches = (course.trainers || []).some(t => String(t) === String(trainer._id));
      if (!teaches) {
        throw ApiError.badRequest('Selected trainer is not assigned to the specified course.');
      }
      const enrolled = await enrollmentService.isEnrolled(traineeId, course._id);
      if (!enrolled) {
        throw ApiError.forbidden(
          'NOT_ENROLLED',
          'Enrollment in a course taught by this trainer is required.'
        );
      }
      return course._id;
    }

    const trainerCourseIds = await Course.find({ trainers: trainer._id }).distinct('_id');
    const enrollment = await Enrollment.findOne({
      trainee: traineeId,
      course: { $in: trainerCourseIds },
      isDeleted: false,
      status: { $in: ACTIVE_ENROLL_STATUSES },
    })
      .select('course')
      .lean();

    if (!enrollment) {
      throw ApiError.forbidden(
        'NOT_ENROLLED',
        'You must be enrolled in a course taught by this trainer to rate them.'
      );
    }
    return enrollment.course;
  }

  // targetType === 'content'
  const item = await LibraryItem.findById(dto.targetId).select('_id subject course').lean();
  if (!item) {
    throw ApiError.notFound('Library resource not found.');
  }

  if (item.course) {
    const enrolled = await enrollmentService.isEnrolled(traineeId, item.course);
    if (!enrolled) {
      throw ApiError.forbidden(
        'NOT_ENROLLED',
        'Enrollment in the linked course is required to rate this resource.'
      );
    }
    return item.course;
  }

  if (dto.course) {
    const enrolled = await enrollmentService.isEnrolled(traineeId, dto.course);
    if (!enrolled) {
      throw ApiError.forbidden(
        'NOT_ENROLLED',
        'Active course enrollment is required to rate this resource.'
      );
    }
    return dto.course;
  }

  const subjectCourseIds = await Course.find({ subject: item.subject }).distinct('_id');
  const subjectEnrollment = await Enrollment.findOne({
    trainee: traineeId,
    course: { $in: subjectCourseIds },
    isDeleted: false,
    status: { $in: ACTIVE_ENROLL_STATUSES },
  })
    .select('course')
    .lean();

  if (subjectEnrollment) {
    return subjectEnrollment.course;
  }

  const anyEnrollment = await Enrollment.findOne({
    trainee: traineeId,
    isDeleted: false,
    status: { $in: ACTIVE_ENROLL_STATUSES },
  })
    .select('course')
    .lean();

  if (!anyEnrollment) {
    throw ApiError.forbidden(
      'NOT_ENROLLED',
      'Active enrollment in a course is required to submit content feedback.'
    );
  }
  return anyEnrollment.course;
}

async function getTrainerOwnedScope(trainerId) {
  const [courseIds, libraryIds] = await Promise.all([
    Course.find({ trainers: trainerId }).distinct('_id'),
    LibraryItem.find({ uploadedBy: trainerId }).distinct('_id'),
  ]);
  return { courseIds, libraryIds };
}

async function hydrateFeedbackList(items) {
  if (!items.length) return [];

  const courseIds = new Set();
  const trainerIds = new Set();
  const contentIds = new Set();

  for (const item of items) {
    if (item.targetType === 'course') courseIds.add(String(item.targetId));
    if (item.targetType === 'trainer') trainerIds.add(String(item.targetId));
    if (item.targetType === 'content') contentIds.add(String(item.targetId));
  }

  const [courses, trainers, contents] = await Promise.all([
    courseIds.size
      ? Course.find({ _id: { $in: [...courseIds] } })
          .select('title slug')
          .lean()
      : [],
    trainerIds.size
      ? User.find({ _id: { $in: [...trainerIds] } })
          .select('name email organization')
          .lean()
      : [],
    contentIds.size
      ? LibraryItem.find({ _id: { $in: [...contentIds] } })
          .select('title type')
          .lean()
      : [],
  ]);

  const targetMap = new Map();
  for (const c of courses)
    targetMap.set(String(c._id), { id: String(c._id), title: c.title, slug: c.slug });
  for (const t of trainers)
    targetMap.set(String(t._id), { id: String(t._id), name: t.name, organization: t.organization });
  for (const l of contents)
    targetMap.set(String(l._id), { id: String(l._id), title: l.title, type: l.type });

  return items.map(item => ({
    ...item,
    target: targetMap.get(String(item.targetId)) || null,
  }));
}

export async function createFeedback(dto, actor) {
  const courseId = await resolveTargetAndCourse(actor.id, dto);

  let created;
  try {
    created = await Feedback.create({
      trainee: actor.id,
      course: courseId,
      targetType: dto.targetType,
      targetId: dto.targetId,
      rating: dto.rating,
      comment: dto.comment,
      isAnonymous: Boolean(dto.isAnonymous),
    });
  } catch (err) {
    if (err?.code === 11000) {
      throw ApiError.conflict(
        'DUPLICATE_FEEDBACK',
        'You have already submitted feedback for this item.'
      );
    }
    throw err;
  }

  if (dto.targetType === 'course') {
    await recomputeCourseRatings(courseId);
  }

  await created.populate([
    { path: 'trainee', select: 'name email' },
    { path: 'course', select: 'title slug' },
  ]);

  const [hydrated] = await hydrateFeedbackList([created.toJSON()]);
  return hydrated;
}

export async function listFeedback(query = {}, actor) {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const andFilters = [];

  if (query.targetType) andFilters.push({ targetType: query.targetType });
  if (query.targetId) andFilters.push({ targetId: query.targetId });
  if (query.course) andFilters.push({ course: query.course });
  if (query.rating) andFilters.push({ rating: query.rating });

  if (actor?.role === 'trainee') {
    andFilters.push({ trainee: actor.id, isHidden: false });
  } else if (actor?.role === 'trainer') {
    const { courseIds, libraryIds } = await getTrainerOwnedScope(actor.id);
    andFilters.push({
      isHidden: false,
      $or: [
        { targetType: 'trainer', targetId: actor.id },
        ...(courseIds.length ? [{ targetType: 'course', targetId: { $in: courseIds } }] : []),
        ...(libraryIds.length ? [{ targetType: 'content', targetId: { $in: libraryIds } }] : []),
      ],
    });
  } else if (actor?.role === 'admin') {
    if (typeof query.isHidden === 'boolean') {
      andFilters.push({ isHidden: query.isHidden });
    } else if (query.includeHidden === false) {
      andFilters.push({ isHidden: false });
    }
  }

  const filter = andFilters.length ? { $and: andFilters } : {};

  const [docs, total] = await Promise.all([
    Feedback.find(filter)
      .populate('trainee', 'name email')
      .populate('course', 'title slug')
      .sort(parseSort(query.sort))
      .skip((page - 1) * limit)
      .limit(limit),
    Feedback.countDocuments(filter),
  ]);

  const sanitized = docs.map(doc => maskIdentityIfAnonymous(doc.toJSON(), actor));
  const hydrated = await hydrateFeedbackList(sanitized);

  return {
    items: hydrated,
    meta: buildPaginationMeta(page, limit, total),
  };
}

export async function getFeedbackSummary(query = {}, actor) {
  const match = { isHidden: false };

  if (actor?.role === 'trainer') {
    const { courseIds, libraryIds } = await getTrainerOwnedScope(actor.id);

    if (query.targetType && query.targetId) {
      const targetStr = String(query.targetId);
      const isOwned =
        (query.targetType === 'trainer' && targetStr === String(actor.id)) ||
        (query.targetType === 'course' && courseIds.some(id => String(id) === targetStr)) ||
        (query.targetType === 'content' && libraryIds.some(id => String(id) === targetStr));
      if (!isOwned) {
        throw ApiError.forbidden(
          'FORBIDDEN',
          'You can only view feedback summary for your own targets.'
        );
      }
      match.targetType = query.targetType;
      match.targetId = new mongoose.Types.ObjectId(targetStr);
    } else if (query.course) {
      if (!courseIds.some(id => String(id) === String(query.course))) {
        throw ApiError.forbidden('FORBIDDEN', 'You can only view summary for courses you teach.');
      }
      match.course = new mongoose.Types.ObjectId(String(query.course));
    } else {
      match.$or = [
        { targetType: 'trainer', targetId: new mongoose.Types.ObjectId(String(actor.id)) },
        ...(courseIds.length ? [{ targetType: 'course', targetId: { $in: courseIds } }] : []),
        ...(libraryIds.length ? [{ targetType: 'content', targetId: { $in: libraryIds } }] : []),
      ];
    }
  } else {
    if (query.targetType) match.targetType = query.targetType;
    if (query.targetId) match.targetId = new mongoose.Types.ObjectId(String(query.targetId));
    if (query.course) match.course = new mongoose.Types.ObjectId(String(query.course));
  }

  const rows = await Feedback.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$rating',
        count: { $sum: 1 },
      },
    },
  ]);

  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let total = 0;
  let weightedSum = 0;

  for (const row of rows) {
    const rating = Number(row._id);
    const count = Number(row.count || 0);
    if (rating >= 1 && rating <= 5) {
      distribution[rating] = count;
      total += count;
      weightedSum += rating * count;
    }
  }

  return {
    total,
    avgRating: total ? Number((weightedSum / total).toFixed(2)) : 0,
    distribution,
  };
}

export async function updateFeedback(id, dto, actor, context = {}) {
  const doc = await Feedback.findById(id);
  if (!doc) {
    throw ApiError.notFound('Feedback not found.');
  }

  const before = snapshotFeedback(doc);

  if (actor?.role === 'trainee') {
    if (String(doc.trainee) !== String(actor.id)) {
      throw ApiError.forbidden('FORBIDDEN', 'You can only edit your own feedback.');
    }
    if (dto.isHidden !== undefined) {
      throw ApiError.forbidden('FORBIDDEN', 'Only admins can moderate feedback visibility.');
    }
    if (Date.now() - new Date(doc.createdAt).getTime() > SEVEN_DAYS_MS) {
      throw new ApiError(
        400,
        'EDIT_WINDOW_EXPIRED',
        'Feedback can only be edited within 7 days of submission.'
      );
    }

    if (dto.rating !== undefined) doc.rating = dto.rating;
    if (dto.comment !== undefined) {
      doc.comment = dto.comment === null ? undefined : dto.comment;
    }
    if (dto.isAnonymous !== undefined) doc.isAnonymous = dto.isAnonymous;
  } else if (actor?.role === 'admin') {
    if (dto.isHidden !== undefined) doc.isHidden = dto.isHidden;
    if (dto.rating !== undefined) doc.rating = dto.rating;
    if (dto.comment !== undefined) {
      doc.comment = dto.comment === null ? undefined : dto.comment;
    }
    if (dto.isAnonymous !== undefined) doc.isAnonymous = dto.isAnonymous;
  } else {
    throw ApiError.forbidden('FORBIDDEN', 'You do not have permission to modify this feedback.');
  }

  await doc.save();

  if (doc.targetType === 'course') {
    await recomputeCourseRatings(doc.course);
  }

  if (actor?.role === 'admin') {
    const action =
      dto.isHidden !== undefined
        ? dto.isHidden
          ? 'feedback.hide'
          : 'feedback.unhide'
        : 'feedback.update';
    await auditService.log({
      actor: actor.id,
      action,
      entityType: 'feedback',
      entityId: doc._id,
      before,
      after: snapshotFeedback(doc),
      ip: context.ip,
      userAgent: context.userAgent,
      requestId: context.requestId,
    });
  }

  await doc.populate([
    { path: 'trainee', select: 'name email' },
    { path: 'course', select: 'title slug' },
  ]);

  const sanitized = maskIdentityIfAnonymous(doc.toJSON(), actor);
  const [hydrated] = await hydrateFeedbackList([sanitized]);
  return hydrated;
}

export async function deleteFeedback(id, actor, context = {}) {
  const doc = await Feedback.findById(id);
  if (!doc) {
    throw ApiError.notFound('Feedback not found.');
  }

  const before = snapshotFeedback(doc);
  await Feedback.deleteOne({ _id: doc._id });

  if (doc.targetType === 'course') {
    await recomputeCourseRatings(doc.course);
  }

  await auditService.log({
    actor: actor.id,
    action: 'feedback.delete',
    entityType: 'feedback',
    entityId: doc._id,
    before,
    after: { deleted: true },
    ip: context.ip,
    userAgent: context.userAgent,
    requestId: context.requestId,
  });

  return { deleted: true, id: doc.id };
}

export const feedbackService = {
  createFeedback,
  listFeedback,
  getFeedbackSummary,
  updateFeedback,
  deleteFeedback,
};
export default feedbackService;
