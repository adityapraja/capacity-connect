import mongoose from 'mongoose';
import { ApiError } from '../../utils/ApiError.js';
import { buildPaginationMeta, escapeRegex, parseSort } from '../../utils/pagination.js';
import { auditService } from '../audit/index.js';
import { Enrollment } from '../enrollments/index.js';
import { Subject } from '../subjects/index.js';
import { User } from '../users/index.js';
import Course from './course.model.js';

const PROJECTABLE_FIELDS = new Set([
  'title',
  'slug',
  'description',
  'subject',
  'trainers',
  'thumbnailUrl',
  'level',
  'durationHours',
  'startDate',
  'endDate',
  'capacity',
  'enrolledCount',
  'passPercentage',
  'status',
  'tags',
  'isFeatured',
  'avgRating',
  'ratingCount',
  'createdAt',
  'updatedAt',
]);

function slugifyTitle(title) {
  const base = String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'course';
}

async function generateUniqueSlug(title) {
  const base = slugifyTitle(title);
  let candidate = base;
  let counter = 2;

  while (await Course.exists({ slug: candidate }).setOptions({ includeDeleted: true })) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }
  return candidate;
}

function snapshotCourse(course) {
  return {
    title: course.title,
    status: course.status,
    subject: course.subject?._id ? String(course.subject._id) : String(course.subject),
    trainers: (course.trainers || []).map(t => (t?._id ? String(t._id) : String(t))),
    capacity: course.capacity,
    isFeatured: Boolean(course.isFeatured),
    isDeleted: course.isDeleted,
  };
}

async function findCourseOrThrow(id) {
  const course = await Course.findById(id);
  if (!course) {
    throw ApiError.notFound('Course not found.');
  }
  return course;
}

async function validateSubject(subjectId) {
  const subject = await Subject.findById(subjectId);
  if (!subject) {
    throw ApiError.notFound('Subject not found.');
  }
  if (!subject.isActive) {
    throw ApiError.badRequest('Inactive subjects cannot be assigned to courses.');
  }
  return subject;
}

async function validateTrainers(trainerIds = []) {
  const uniqueIds = [...new Set(trainerIds.map(String))];
  if (!uniqueIds.length) return [];

  const users = await User.find({ _id: { $in: uniqueIds } })
    .select('role status')
    .lean();

  const validIds = new Set(
    users.filter(u => u.role === 'trainer' && u.status === 'approved').map(u => String(u._id))
  );

  if (validIds.size !== uniqueIds.length) {
    throw ApiError.validationError('Request validation failed', [
      {
        field: 'trainers',
        message: 'All assigned trainers must be approved users with the trainer role.',
      },
    ]);
  }

  return uniqueIds;
}

function buildProjection(fieldsParam) {
  if (!fieldsParam) return null;
  const requested = String(fieldsParam)
    .split(',')
    .map(f => f.trim())
    .filter(f => PROJECTABLE_FIELDS.has(f));
  if (!requested.length) return null;
  return requested.join(' ');
}

export const getById = async courseId => {
  if (!courseId || !mongoose.isValidObjectId(courseId)) return null;
  return Course.findById(courseId).lean();
};

export const getTrainers = async courseId => {
  if (!courseId || !mongoose.isValidObjectId(courseId)) return [];
  const course = await Course.findById(courseId).select('trainers').lean();
  return course?.trainers ?? [];
};

export async function listCourses(query = {}, actor = null) {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const andFilters = [];

  if (actor?.role === 'trainee') {
    andFilters.push({ status: 'published' });
  } else if (actor?.role === 'trainer') {
    andFilters.push({ $or: [{ status: 'published' }, { trainers: actor.id }] });
    if (query.status) andFilters.push({ status: query.status });
  } else if (query.status) {
    andFilters.push({ status: query.status });
  }

  if (query.subject) andFilters.push({ subject: query.subject });
  if (query.level) andFilters.push({ level: query.level });
  if (query.trainer) andFilters.push({ trainers: query.trainer });
  if (typeof query.isFeatured === 'boolean') andFilters.push({ isFeatured: query.isFeatured });
  if (query.q) {
    const regex = new RegExp(escapeRegex(query.q), 'i');
    andFilters.push({ $or: [{ title: regex }, { description: regex }, { tags: regex }] });
  }

  const filter = andFilters.length ? { $and: andFilters } : {};
  const projection = buildProjection(query.fields);

  const findQuery = Course.find(filter)
    .populate('subject', 'name code isActive')
    .populate('trainers', 'name email organization')
    .populate('createdBy', 'name')
    .sort(parseSort(query.sort))
    .skip((page - 1) * limit)
    .limit(limit);

  if (projection) {
    findQuery.select(projection);
  }

  const [items, total] = await Promise.all([findQuery, Course.countDocuments(filter)]);

  return {
    items: items.map(doc => doc.toJSON()),
    meta: buildPaginationMeta(page, limit, total),
  };
}

export async function getCourseDetail(id, actor = null) {
  const course = await Course.findById(id)
    .populate('subject', 'name code isActive')
    .populate('trainers', 'name email organization')
    .populate('createdBy', 'name');

  if (!course) {
    throw ApiError.notFound('Course not found.');
  }

  if (course.status !== 'published') {
    if (actor?.role === 'trainee') {
      throw ApiError.forbidden('FORBIDDEN', 'Course is not published.');
    }
    if (actor?.role === 'trainer') {
      const assigned = (course.trainers || []).some(
        t => String(t._id || t.id) === String(actor.id)
      );
      if (!assigned) {
        throw ApiError.forbidden('FORBIDDEN', 'You do not have access to this course.');
      }
    }
  }

  return course.toJSON();
}

export async function createCourse(dto, actor, context = {}) {
  await validateSubject(dto.subject);
  const trainers = await validateTrainers(dto.trainers);

  if (dto.startDate && dto.endDate && dto.endDate < dto.startDate) {
    throw ApiError.validationError('Request validation failed', [
      { field: 'endDate', message: 'endDate must be greater than or equal to startDate' },
    ]);
  }

  const slug = await generateUniqueSlug(dto.title);
  const course = await Course.create({
    ...dto,
    slug,
    trainers,
    createdBy: actor.id,
  });

  await course.populate('subject', 'name code isActive');
  await course.populate('trainers', 'name email organization');

  await auditService.log({
    actor: actor.id,
    action: 'course.create',
    entityType: 'course',
    entityId: course._id,
    after: snapshotCourse(course),
    ip: context.ip,
    userAgent: context.userAgent,
    requestId: context.requestId,
  });

  return course.toJSON();
}

export async function updateCourse(id, dto, actor, context = {}) {
  const course = await findCourseOrThrow(id);
  const before = snapshotCourse(course);

  if (dto.subject) {
    await validateSubject(dto.subject);
  }

  let validatedTrainers;
  if (dto.trainers !== undefined) {
    validatedTrainers = await validateTrainers(dto.trainers);
  }

  const nextStart = dto.startDate !== undefined ? dto.startDate : course.startDate;
  const nextEnd = dto.endDate !== undefined ? dto.endDate : course.endDate;
  if (nextStart && nextEnd && new Date(nextEnd) < new Date(nextStart)) {
    throw ApiError.validationError('Request validation failed', [
      { field: 'endDate', message: 'endDate must be greater than or equal to startDate' },
    ]);
  }

  if (dto.capacity !== undefined && dto.capacity !== null && dto.capacity < course.enrolledCount) {
    throw ApiError.badRequest(
      `Capacity cannot be less than current enrolled count (${course.enrolledCount}).`
    );
  }

  const updatableFields = [
    'title',
    'description',
    'subject',
    'thumbnailUrl',
    'thumbnailKey',
    'level',
    'durationHours',
    'startDate',
    'endDate',
    'capacity',
    'passPercentage',
    'tags',
    'isFeatured',
  ];

  for (const field of updatableFields) {
    if (dto[field] !== undefined) {
      course[field] = dto[field];
    }
  }
  if (validatedTrainers !== undefined) {
    course.trainers = validatedTrainers;
  }

  await course.save();
  await course.populate('subject', 'name code isActive');
  await course.populate('trainers', 'name email organization');

  await auditService.log({
    actor: actor.id,
    action: 'course.update',
    entityType: 'course',
    entityId: course._id,
    before,
    after: snapshotCourse(course),
    ip: context.ip,
    userAgent: context.userAgent,
    requestId: context.requestId,
  });

  return course.toJSON();
}

export async function changeCourseStatus(id, { status }, actor, context = {}) {
  const course = await findCourseOrThrow(id);
  const before = snapshotCourse(course);

  course.status = status;
  await course.save();
  await course.populate('subject', 'name code isActive');
  await course.populate('trainers', 'name email organization');

  const action =
    status === 'published'
      ? 'course.publish'
      : status === 'archived'
        ? 'course.archive'
        : 'course.status_change';

  await auditService.log({
    actor: actor.id,
    action,
    entityType: 'course',
    entityId: course._id,
    before,
    after: snapshotCourse(course),
    ip: context.ip,
    userAgent: context.userAgent,
    requestId: context.requestId,
  });

  return course.toJSON();
}

export async function assignTrainers(id, { trainerIds }, actor, context = {}) {
  const course = await findCourseOrThrow(id);
  const before = snapshotCourse(course);

  course.trainers = await validateTrainers(trainerIds);
  await course.save();
  await course.populate('subject', 'name code isActive');
  await course.populate('trainers', 'name email organization');

  await auditService.log({
    actor: actor.id,
    action: 'course.assign_trainers',
    entityType: 'course',
    entityId: course._id,
    before,
    after: snapshotCourse(course),
    ip: context.ip,
    userAgent: context.userAgent,
    requestId: context.requestId,
  });

  return course.toJSON();
}

export async function softDeleteCourse(id, actor, context = {}) {
  const course = await findCourseOrThrow(id);
  const before = snapshotCourse(course);

  await course.softDelete();

  await auditService.log({
    actor: actor.id,
    action: 'course.delete',
    entityType: 'course',
    entityId: course._id,
    before,
    after: snapshotCourse(course),
    ip: context.ip,
    userAgent: context.userAgent,
    requestId: context.requestId,
  });

  return { deleted: true, id: course.id };
}

export async function listCourseParticipants(id, query = {}, actor) {
  const course = await findCourseOrThrow(id);

  if (actor?.role === 'trainer') {
    const isAssigned = (course.trainers || []).some(t => String(t) === String(actor.id));
    if (!isAssigned) {
      throw ApiError.forbidden(
        'FORBIDDEN',
        'You can only view participants for courses assigned to you.'
      );
    }
  }

  const page = query.page || 1;
  const limit = query.limit || 20;
  const filter = {
    course: id,
    status: query.status ? query.status : { $ne: 'dropped' },
  };

  const [items, total] = await Promise.all([
    Enrollment.find(filter)
      .populate('trainee', 'name email organization designation')
      .sort({ enrolledAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Enrollment.countDocuments(filter),
  ]);

  return {
    items: items.map(doc => doc.toJSON()),
    meta: buildPaginationMeta(page, limit, total),
  };
}

export async function listPublicCourses(query = {}) {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const andFilters = [{ status: 'published' }];

  if (query.subject) andFilters.push({ subject: query.subject });
  if (query.level) andFilters.push({ level: query.level });
  if (query.trainer) andFilters.push({ trainers: query.trainer });
  if (typeof query.isFeatured === 'boolean') andFilters.push({ isFeatured: query.isFeatured });
  if (query.q) {
    const regex = new RegExp(escapeRegex(query.q), 'i');
    andFilters.push({ $or: [{ title: regex }, { description: regex }, { tags: regex }] });
  }

  const filter = { $and: andFilters };

  const [items, total] = await Promise.all([
    Course.find(filter)
      .select('-thumbnailKey -createdBy')
      .populate('subject', 'name code isActive')
      .populate('trainers', 'name organization')
      .sort(parseSort(query.sort))
      .skip((page - 1) * limit)
      .limit(limit),
    Course.countDocuments(filter),
  ]);

  return {
    items: items.map(doc => doc.toJSON()),
    meta: buildPaginationMeta(page, limit, total),
  };
}

export async function getPublicCourseDetail(idOrSlug) {
  const raw = String(idOrSlug || '').trim();
  if (!raw) {
    throw ApiError.notFound('Course not found.');
  }

  const slug = raw.toLowerCase();
  const criteria = mongoose.isValidObjectId(raw)
    ? { $or: [{ _id: raw }, { slug }], status: 'published' }
    : { slug, status: 'published' };

  const course = await Course.findOne(criteria)
    .select('-thumbnailKey -createdBy')
    .populate('subject', 'name code isActive')
    .populate('trainers', 'name organization');

  if (!course) {
    throw ApiError.notFound('Course not found.');
  }

  return course.toJSON();
}

export const courseService = {
  listPublicCourses,
  getPublicCourseDetail,
  getById,
  getTrainers,
  listCourses,
  getCourseDetail,
  createCourse,
  updateCourse,
  changeCourseStatus,
  assignTrainers,
  softDeleteCourse,
  listCourseParticipants,
};
export default courseService;
