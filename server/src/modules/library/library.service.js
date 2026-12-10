import { ApiError } from '../../utils/ApiError.js';
import { buildPaginationMeta, escapeRegex, parseSort } from '../../utils/pagination.js';
import { Announcement } from '../announcements/index.js';
import { auditService } from '../audit/index.js';
import { Course, courseService } from '../courses/index.js';
import { enrollmentService } from '../enrollments/index.js';
import { notificationService } from '../notifications/index.js';
import { Subject } from '../subjects/index.js';
import { uploadService } from '../uploads/index.js';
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

function snapshotLibraryItem(doc) {
  return {
    title: doc.title,
    type: doc.type,
    subject: doc.subject?._id ? String(doc.subject._id) : String(doc.subject),
    course: doc.course?._id ? String(doc.course._id) : doc.course ? String(doc.course) : null,
    visibility: doc.visibility,
    isFeatured: Boolean(doc.isFeatured),
    isHidden: Boolean(doc.isHidden),
    isDeleted: Boolean(doc.isDeleted),
  };
}

async function populateItem(doc) {
  await doc.populate('subject', 'name code isActive');
  await doc.populate('course', 'title slug status');
  await doc.populate('uploadedBy', 'name email role');
  return doc;
}

async function findLibraryItemOrThrow(id) {
  const item = await LibraryItem.findById(id);
  if (!item) {
    throw ApiError.notFound('Library item not found.');
  }
  return item;
}

async function validateCourseAccess(courseId, actor) {
  const course = await courseService.getById(courseId);
  if (!course) {
    throw ApiError.notFound('Course not found.');
  }
  if (actor?.role === 'trainer') {
    const trainers = await courseService.getTrainers(courseId);
    const isAssigned = trainers.some(t => String(t) === String(actor.id));
    if (!isAssigned) {
      throw ApiError.forbidden(
        'FORBIDDEN',
        'Trainers can only attach library items to courses they are assigned to.'
      );
    }
  }
  return course;
}

function validateFileKeyOwnership(file, actor) {
  if (file?.key && actor?.role !== 'admin') {
    const parts = String(file.key).split('/');
    if (parts.length >= 2 && parts[1] !== String(actor.id)) {
      throw ApiError.forbidden('FORBIDDEN', 'You cannot reference another user upload key.');
    }
  }
}

async function assertCanAccessItem(item, actor) {
  if (actor?.role === 'admin') return;

  if (item.isHidden) {
    throw ApiError.notFound('Library item not found.');
  }

  if (actor?.role === 'trainer') {
    if (item.visibility === 'all_trainees') return;
    if (String(item.uploadedBy) === String(actor.id)) return;
    if (item.course) {
      const trainers = await courseService.getTrainers(item.course);
      if (trainers.some(t => String(t) === String(actor.id))) return;
    }
    throw ApiError.forbidden('FORBIDDEN', 'You do not have access to this library resource.');
  }

  if (item.visibility === 'all_trainees') return;
  if (item.course && actor?.id) {
    const enrolled = await enrollmentService.isEnrolled(actor.id, item.course);
    if (enrolled) return;
  }

  throw ApiError.forbidden(
    'FORBIDDEN',
    'Enrollment in the linked course is required to view this resource.'
  );
}

function assertCanModifyItem(item, actor) {
  if (actor?.role === 'admin') return;
  if (String(item.uploadedBy) === String(actor?.id)) return;
  throw ApiError.forbidden('FORBIDDEN', 'You can only modify your own library resources.');
}

export async function listItems(query = {}, actor) {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const andFilters = [];

  if (query.type) andFilters.push({ type: query.type });
  if (query.subject) andFilters.push({ subject: query.subject });
  if (query.course) andFilters.push({ course: query.course });
  if (query.uploadedBy) andFilters.push({ uploadedBy: query.uploadedBy });
  if (typeof query.isFeatured === 'boolean') andFilters.push({ isFeatured: query.isFeatured });
  if (query.tag) {
    andFilters.push({ tags: new RegExp(`^${escapeRegex(query.tag)}$`, 'i') });
  }
  if (query.q) {
    const regex = new RegExp(escapeRegex(query.q), 'i');
    andFilters.push({ $or: [{ title: regex }, { description: regex }, { tags: regex }] });
  }

  if (actor?.role !== 'admin') {
    andFilters.push({ isHidden: { $ne: true } });
  } else if (typeof query.isHidden === 'boolean') {
    andFilters.push({ isHidden: query.isHidden });
  } else if (query.includeHidden === false) {
    andFilters.push({ isHidden: { $ne: true } });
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

export async function listMyItems(query = {}, actor) {
  return listItems({ ...query, uploadedBy: actor.id }, actor);
}

export async function getItemById(id, actor) {
  const existing = await findLibraryItemOrThrow(id);
  await assertCanAccessItem(existing, actor);

  const updated = await LibraryItem.findByIdAndUpdate(
    id,
    { $inc: { views: 1 } },
    { returnDocument: 'after' }
  );
  if (!updated) {
    throw ApiError.notFound('Library item not found.');
  }

  await populateItem(updated);
  return updated.toJSON();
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
    await validateCourseAccess(dto.course, actor);
  }

  const file = normalizeFileInput(dto);
  validateFileKeyOwnership(file, actor);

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

  await populateItem(created);

  // ADM-6: Suggest a "New content" announcement (draft until reviewed/published by admin)
  await Announcement.create({
    type: 'new_content',
    title: `New ${created.type}: ${created.title}`.slice(0, 200),
    body:
      created.description ||
      `${created.uploadedBy?.name || 'Trainer'} added a new ${created.type} resource in ${created.subject?.name || 'Library'}.`,
    link: '/library',
    refModel: 'LibraryItem',
    refId: created._id,
    isPublished: false,
    publishedBy: actor.id,
  });

  if (dto.course) {
    const traineeIds = await enrollmentService.getEnrolledTraineeIds(dto.course);
    if (traineeIds.length) {
      await notificationService.notifyMany(traineeIds, {
        type: 'content',
        title: 'New learning resource',
        message: `"${created.title}" was added to your course library.`,
        link: '/library',
        meta: { libraryItemId: created.id, courseId: String(dto.course) },
      });
    }
  }

  if (actor?.role === 'admin') {
    await auditService.log({
      actor: actor.id,
      action: 'library.create',
      entityType: 'library_item',
      entityId: created._id,
      after: snapshotLibraryItem(created),
      ip: context.ip,
      userAgent: context.userAgent,
      requestId: context.requestId,
    });
  }

  return created.toJSON();
}

export async function updateItem(id, dto, actor, context = {}) {
  const item = await findLibraryItemOrThrow(id);
  assertCanModifyItem(item, actor);

  if (dto.isFeatured !== undefined && actor?.role !== 'admin') {
    throw ApiError.forbidden('FORBIDDEN', 'Only admins can feature library resources.');
  }
  if (dto.isHidden !== undefined && actor?.role !== 'admin') {
    throw ApiError.forbidden('FORBIDDEN', 'Only admins can moderate library visibility.');
  }

  const before = snapshotLibraryItem(item);

  if (dto.subject && String(dto.subject) !== String(item.subject)) {
    const subject = await Subject.findById(dto.subject).lean();
    if (!subject) {
      throw ApiError.notFound('Subject not found.');
    }
    if (!subject.isActive) {
      throw ApiError.badRequest('Inactive subjects cannot be assigned to library items.');
    }
    item.subject = dto.subject;
  }

  if (dto.course !== undefined) {
    if (dto.course === null) {
      item.course = null;
    } else if (String(dto.course) !== String(item.course || '')) {
      await validateCourseAccess(dto.course, actor);
      item.course = dto.course;
    }
  }

  const incomingFile = normalizeFileInput(dto);
  if (incomingFile) {
    validateFileKeyOwnership(incomingFile, actor);
    item.file = incomingFile;
    item.externalUrl = undefined;
  } else if (dto.externalUrl !== undefined) {
    if (dto.externalUrl === null) {
      item.externalUrl = undefined;
    } else {
      item.externalUrl = dto.externalUrl;
      item.file = undefined;
    }
  }

  if (dto.title !== undefined) item.title = dto.title;
  if (dto.description !== undefined) {
    item.description = dto.description === null ? undefined : dto.description;
  }
  if (dto.type !== undefined) item.type = dto.type;
  if (dto.thumbnailUrl !== undefined) {
    item.thumbnailUrl = dto.thumbnailUrl === null ? undefined : dto.thumbnailUrl;
  }
  if (dto.tags !== undefined) item.tags = dto.tags;
  if (dto.visibility !== undefined) item.visibility = dto.visibility;
  if (dto.isFeatured !== undefined) item.isFeatured = dto.isFeatured;
  if (dto.isHidden !== undefined) item.isHidden = dto.isHidden;

  if (item.type === 'link' && !item.externalUrl) {
    throw ApiError.validationError('Request validation failed', [
      { field: 'externalUrl', message: 'Link resources require an external URL.' },
    ]);
  }

  await item.save();
  await populateItem(item);

  if (actor?.role === 'admin') {
    const action =
      dto.isHidden !== undefined
        ? dto.isHidden
          ? 'library.hide'
          : 'library.unhide'
        : 'library.update';
    await auditService.log({
      actor: actor.id,
      action,
      entityType: 'library_item',
      entityId: item._id,
      before,
      after: snapshotLibraryItem(item),
      ip: context.ip,
      userAgent: context.userAgent,
      requestId: context.requestId,
    });
  }

  return item.toJSON();
}

export async function deleteItem(id, actor, context = {}) {
  const item = await findLibraryItemOrThrow(id);
  assertCanModifyItem(item, actor);

  const before = snapshotLibraryItem(item);
  await item.softDelete();

  if (actor?.role === 'admin') {
    await auditService.log({
      actor: actor.id,
      action: 'library.delete',
      entityType: 'library_item',
      entityId: item._id,
      before,
      after: snapshotLibraryItem(item),
      ip: context.ip,
      userAgent: context.userAgent,
      requestId: context.requestId,
    });
  }

  return { deleted: true, id: item.id };
}

export async function getDownloadUrl(id, actor) {
  const item = await findLibraryItemOrThrow(id);
  await assertCanAccessItem(item, actor);

  let downloadInfo;
  if (item.file?.key) {
    const signed = await uploadService.getSignedDownloadUrl(item.file.key);
    downloadInfo = {
      ...signed,
      external: false,
      mimeType: item.file.mimeType,
      originalName: item.file.originalName,
    };
  } else if (item.file?.url) {
    downloadInfo = {
      stub: false,
      external: false,
      url: item.file.url,
      expiresIn: 300,
      mimeType: item.file.mimeType,
      originalName: item.file.originalName,
    };
  } else {
    downloadInfo = {
      stub: false,
      external: true,
      url: item.externalUrl,
    };
  }

  const updated = await LibraryItem.findByIdAndUpdate(
    id,
    { $inc: { downloads: 1 } },
    { returnDocument: 'after' }
  ).select('downloads');

  return {
    ...downloadInfo,
    downloads: updated?.downloads ?? item.downloads + 1,
  };
}

export async function completeItem(id, actor) {
  const item = await findLibraryItemOrThrow(id);
  await assertCanAccessItem(item, actor);

  if (!item.course) {
    throw ApiError.badRequest('Resource is not linked to a course.');
  }

  const { items: enrollments } = await enrollmentService.getMyEnrollments(actor.id, {
    page: 1,
    limit: 200,
  });
  const enrollment = enrollments.find(
    e =>
      ACTIVE_ENROLL_STATUSES.has(e.status) &&
      String(e.course?._id || e.course?.id || e.course) === String(item.course)
  );
  if (!enrollment) {
    throw ApiError.forbidden('FORBIDDEN', 'Active enrollment in the linked course is required.');
  }

  const enrollmentId = String(enrollment._id || enrollment.id);
  const updated = await enrollmentService.updateProgress(enrollmentId, actor.id, {
    completedResourceId: item.id,
  });

  return {
    completed: true,
    itemId: item.id,
    enrollmentId,
    completedResources: (updated.completedResources || []).map(String),
  };
}

export const libraryService = {
  listItems,
  listMyItems,
  getItemById,
  createItem,
  updateItem,
  deleteItem,
  getDownloadUrl,
  completeItem,
};
export default libraryService;
