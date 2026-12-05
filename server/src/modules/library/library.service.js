import { ApiError } from '../../utils/ApiError.js';
import { buildPaginationMeta, escapeRegex, parseSort } from '../../utils/pagination.js';
import { auditService } from '../audit/index.js';
import { Course, courseService } from '../courses/index.js';
import { enrollmentService } from '../enrollments/index.js';
import { Subject } from '../subjects/index.js';
import LibraryItem from './libraryItem.model.js';

const ACTIVE_ENROLL_STATUSES = new Set(['enrolled', 'in_progress', 'completed']);

function normalizeFileInput(dto) {
  if (dto.fileKey && !dto.file) {
    return { key: dto.fileKey };
  }
  if (dto.file) {
    return {
      ...dto.file,
      ...(dto.fileKey && !dto.file.key ? { key: dto.fileKey } : {}),
    };
  }
  return undefined;
}

export async function listItems(query = {}, actor) {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const andFilters = [];

  if (query.type) andFilters.push({ type: query.type });
  if (query.subject) andFilters.push({ subject: query.subject });
  if (query.course) andFilters.push({ course: query.course });
  if (query.uploadedBy) andFilters.push({ uploadedBy: query.uploadedBy });
  if (query.tag) {
    andFilters.push({ tags: new RegExp(`^${escapeRegex(query.tag)}$`, 'i') });
  }
  if (query.q) {
    const regex = new RegExp(escapeRegex(query.q), 'i');
    andFilters.push({ $or: [{ title: regex }, { description: regex }, { tags: regex }] });
  }

  if (actor?.role === 'trainee') {
    const { items: enrollments } = await enrollmentService.getMyEnrollments(actor.id, {
      page: 1,
      limit: 200,
    });
    const enrolledCourseIds = enrollments
      .filter(e => ACTIVE_ENROLL_STATUSES.has(e.status) && e.course)
      .map(e => e.course._id || e.course.id || e.course);

    andFilters.push({
      $or: [
        { visibility: 'all_trainees' },
        ...(enrolledCourseIds.length
          ? [{ visibility: 'enrolled', course: { $in: enrolledCourseIds } }]
          : []),
      ],
    });
  } else if (actor?.role === 'trainer') {
    const trainerCourses = await Course.find({ trainers: actor.id }).select('_id').lean();
    const trainerCourseIds = trainerCourses.map(c => c._id);

    andFilters.push({
      $or: [
        { visibility: 'all_trainees' },
        { uploadedBy: actor.id },
        ...(trainerCourseIds.length ? [{ course: { $in: trainerCourseIds } }] : []),
      ],
    });
  }

  const filter = andFilters.length ? { $and: andFilters } : {};

  const [items, total] = await Promise.all([
    LibraryItem.find(filter)
      .populate('subject', 'name code isActive')
      .populate('course', 'title slug status')
      .populate('uploadedBy', 'name email role')
      .sort(parseSort(query.sort))
      .skip((page - 1) * limit)
      .limit(limit),
    LibraryItem.countDocuments(filter),
  ]);

  return {
    items: items.map(doc => doc.toJSON()),
    meta: buildPaginationMeta(page, limit, total),
  };
}

export async function createItem(dto, actor, context = {}) {
  const subject = await Subject.findById(dto.subject).lean();
  if (!subject) {
    throw ApiError.notFound('Subject not found.');
  }
  if (!subject.isActive) {
    throw ApiError.badRequest('Inactive subjects cannot be assigned to library items.');
  }

  if (dto.course) {
    const course = await courseService.getById(dto.course);
    if (!course) {
      throw ApiError.notFound('Course not found.');
    }
    if (actor?.role === 'trainer') {
      const trainers = await courseService.getTrainers(dto.course);
      const isAssigned = trainers.some(t => String(t) === String(actor.id));
      if (!isAssigned) {
        throw ApiError.forbidden(
          'FORBIDDEN',
          'Trainers can only attach library items to courses they are assigned to.'
        );
      }
    }
  }

  const file = normalizeFileInput(dto);
  if (file?.key && actor?.role !== 'admin') {
    const parts = String(file.key).split('/');
    if (parts.length >= 2 && parts[1] !== String(actor.id)) {
      throw ApiError.forbidden('FORBIDDEN', 'You cannot reference another user upload key.');
    }
  }

  const created = await LibraryItem.create({
    title: dto.title,
    description: dto.description,
    type: dto.type,
    subject: dto.subject,
    course: dto.course || null,
    uploadedBy: actor.id,
    ...(file ? { file } : {}),
    ...(dto.externalUrl ? { externalUrl: dto.externalUrl } : {}),
    ...(dto.thumbnailUrl ? { thumbnailUrl: dto.thumbnailUrl } : {}),
    tags: dto.tags || [],
    visibility: dto.visibility || 'enrolled',
  });

  await created.populate('subject', 'name code isActive');
  await created.populate('course', 'title slug status');
  await created.populate('uploadedBy', 'name email role');

  if (actor?.role === 'admin') {
    await auditService.log({
      actor: actor.id,
      action: 'library.create',
      entityType: 'library_item',
      entityId: created._id,
      after: {
        title: created.title,
        type: created.type,
        subject: String(dto.subject),
        visibility: created.visibility,
      },
      ip: context.ip,
      userAgent: context.userAgent,
      requestId: context.requestId,
    });
  }

  return created.toJSON();
}

export const libraryService = { listItems, createItem };
export default libraryService;
