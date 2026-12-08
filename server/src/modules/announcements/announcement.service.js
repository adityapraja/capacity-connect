import { ApiError } from '../../utils/ApiError.js';
import { buildPaginationMeta, escapeRegex, parseSort } from '../../utils/pagination.js';
import { auditService } from '../audit/index.js';
import { Certificate } from '../certificates/index.js';
import { Course } from '../courses/index.js';
import { Enrollment } from '../enrollments/index.js';
import { LibraryItem } from '../library/index.js';
import { Subject } from '../subjects/index.js';
import { User } from '../users/index.js';
import Announcement from './announcement.model.js';

const HOME_CACHE_TTL_MS = 5000;
let homeCache = null;
let homeInFlight = null;

function isHomeCacheEnabled() {
  return process.env.NODE_ENV !== 'test' || process.env.ENABLE_HOME_CACHE === '1';
}

export function invalidateHomeCache() {
  homeCache = null;
}

function sanitizeBody(input) {
  if (input === undefined || input === null) return input;
  return String(input)
    .replace(/<(script|style|iframe|object|embed)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/javascript:/gi, '')
    .trim();
}

function activeWindowFilter(now = new Date()) {
  return {
    isPublished: true,
    publishAt: { $lte: now },
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
  };
}

function snapshotAnnouncement(doc) {
  return {
    type: doc.type,
    title: doc.title,
    pinned: Boolean(doc.pinned),
    isPublished: Boolean(doc.isPublished),
    publishAt: doc.publishAt ? new Date(doc.publishAt).toISOString() : null,
    expiresAt: doc.expiresAt ? new Date(doc.expiresAt).toISOString() : null,
  };
}

async function validateReference(refModel, refId) {
  if (!refModel && !refId) return;
  if (!refModel || !refId) {
    throw ApiError.validationError('Request validation failed', [
      { field: 'refId', message: 'refModel and refId must be provided together.' },
    ]);
  }
  const Model = refModel === 'Course' ? Course : LibraryItem;
  const exists = await Model.exists({ _id: refId });
  if (!exists) {
    throw ApiError.notFound(`${refModel} reference not found.`);
  }
}

export async function listAnnouncements(query = {}, actor) {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const now = new Date();
  const showAll = actor?.role === 'admin' && query.includeScheduled === true;

  const andFilters = [];
  if (!showAll) {
    andFilters.push(activeWindowFilter(now));
  }
  if (query.type) andFilters.push({ type: query.type });
  if (typeof query.pinned === 'boolean') andFilters.push({ pinned: query.pinned });
  if (query.q) {
    const regex = new RegExp(escapeRegex(query.q), 'i');
    andFilters.push({ $or: [{ title: regex }, { body: regex }] });
  }

  const filter = andFilters.length ? { $and: andFilters } : {};
  const sort = parseSort(query.sort, { pinned: -1, publishAt: -1 });

  const [items, total] = await Promise.all([
    Announcement.find(filter)
      .populate('publishedBy', 'name email role')
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit),
    Announcement.countDocuments(filter),
  ]);

  return {
    items: items.map(doc => doc.toJSON()),
    meta: buildPaginationMeta(page, limit, total),
  };
}

export async function getAnnouncementById(id, actor) {
  const doc = await Announcement.findById(id).populate('publishedBy', 'name email role');
  if (!doc) {
    throw ApiError.notFound('Announcement not found.');
  }

  if (actor?.role !== 'admin') {
    const now = new Date();
    const isActive =
      doc.isPublished && doc.publishAt <= now && (!doc.expiresAt || doc.expiresAt > now);
    if (!isActive) {
      throw ApiError.notFound('Announcement not found.');
    }
  }

  return doc.toJSON();
}

export async function createAnnouncement(dto, actor, context = {}) {
  await validateReference(dto.refModel, dto.refId);

  const now = new Date();
  const publishAt = dto.publishAt ? new Date(dto.publishAt) : now;
  const isPublished = dto.isPublished !== undefined ? dto.isPublished : publishAt <= now;

  if (dto.expiresAt && new Date(dto.expiresAt) <= publishAt) {
    throw ApiError.validationError('Request validation failed', [
      { field: 'expiresAt', message: 'expiresAt must be after publishAt' },
    ]);
  }

  const created = await Announcement.create({
    type: dto.type,
    title: dto.title,
    body: dto.body !== undefined ? sanitizeBody(dto.body) : undefined,
    ...(dto.imageUrl ? { imageUrl: dto.imageUrl } : {}),
    ...(dto.link ? { link: dto.link } : {}),
    ...(dto.refModel ? { refModel: dto.refModel, refId: dto.refId } : {}),
    pinned: Boolean(dto.pinned),
    publishAt,
    expiresAt: dto.expiresAt || null,
    isPublished,
    publishedBy: actor.id,
  });

  await created.populate('publishedBy', 'name email role');

  invalidateHomeCache();

  await auditService.log({
    actor: actor.id,
    action: 'announcement.create',
    entityType: 'announcement',
    entityId: created._id,
    after: snapshotAnnouncement(created),
    ip: context.ip,
    userAgent: context.userAgent,
    requestId: context.requestId,
  });

  return created.toJSON();
}

export async function updateAnnouncement(id, dto, actor, context = {}) {
  const doc = await Announcement.findById(id);
  if (!doc) {
    throw ApiError.notFound('Announcement not found.');
  }

  const before = snapshotAnnouncement(doc);

  const nextRefModel = dto.refModel !== undefined ? dto.refModel : doc.refModel;
  const nextRefId = dto.refId !== undefined ? dto.refId : doc.refId;
  if (nextRefModel || nextRefId) {
    await validateReference(nextRefModel, nextRefId);
  }

  const nextPublishAt = dto.publishAt !== undefined ? new Date(dto.publishAt) : doc.publishAt;
  const nextExpiresAt =
    dto.expiresAt !== undefined
      ? dto.expiresAt === null
        ? null
        : new Date(dto.expiresAt)
      : doc.expiresAt;

  if (nextExpiresAt && nextExpiresAt <= nextPublishAt) {
    throw ApiError.validationError('Request validation failed', [
      { field: 'expiresAt', message: 'expiresAt must be after publishAt' },
    ]);
  }

  if (dto.type !== undefined) doc.type = dto.type;
  if (dto.title !== undefined) doc.title = dto.title;
  if (dto.body !== undefined) {
    doc.body = dto.body === null ? undefined : sanitizeBody(dto.body);
  }
  if (dto.imageUrl !== undefined) {
    doc.imageUrl = dto.imageUrl === null ? undefined : dto.imageUrl;
  }
  if (dto.link !== undefined) {
    doc.link = dto.link === null ? undefined : dto.link;
  }
  if (dto.refModel !== undefined) doc.refModel = dto.refModel || undefined;
  if (dto.refId !== undefined) doc.refId = dto.refId || undefined;
  if (dto.pinned !== undefined) doc.pinned = dto.pinned;
  if (dto.publishAt !== undefined) doc.publishAt = nextPublishAt;
  if (dto.expiresAt !== undefined) doc.expiresAt = nextExpiresAt;
  if (dto.isPublished !== undefined) doc.isPublished = dto.isPublished;

  await doc.save();
  await doc.populate('publishedBy', 'name email role');

  invalidateHomeCache();

  await auditService.log({
    actor: actor.id,
    action: 'announcement.update',
    entityType: 'announcement',
    entityId: doc._id,
    before,
    after: snapshotAnnouncement(doc),
    ip: context.ip,
    userAgent: context.userAgent,
    requestId: context.requestId,
  });

  return doc.toJSON();
}

export async function deleteAnnouncement(id, actor, context = {}) {
  const doc = await Announcement.findById(id);
  if (!doc) {
    throw ApiError.notFound('Announcement not found.');
  }

  const before = snapshotAnnouncement(doc);
  await Announcement.deleteOne({ _id: doc._id });

  invalidateHomeCache();

  await auditService.log({
    actor: actor.id,
    action: 'announcement.delete',
    entityType: 'announcement',
    entityId: doc._id,
    before,
    after: { deleted: true },
    ip: context.ip,
    userAgent: context.userAgent,
    requestId: context.requestId,
  });

  return { deleted: true, id: doc.id };
}

export async function publishDueAnnouncements(now = new Date()) {
  const [publishRes, expireRes] = await Promise.all([
    Announcement.updateMany(
      {
        isPublished: false,
        publishAt: { $lte: now },
        $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
      },
      { $set: { isPublished: true } }
    ),
    Announcement.updateMany(
      {
        isPublished: true,
        expiresAt: { $ne: null, $lte: now },
      },
      { $set: { isPublished: false } }
    ),
  ]);

  return {
    publishedCount: publishRes.modifiedCount ?? 0,
    expiredCount: expireRes.modifiedCount ?? 0,
  };
}

export async function getHomePayload(now = new Date()) {
  if (isHomeCacheEnabled()) {
    const ts = Date.now();
    if (homeCache && ts - homeCache.cachedAt < HOME_CACHE_TTL_MS) {
      return homeCache.data;
    }
    if (homeInFlight) {
      return homeInFlight;
    }
    homeInFlight = computeHomePayload(now)
      .then(data => {
        homeCache = { data, cachedAt: Date.now() };
        return data;
      })
      .finally(() => {
        homeInFlight = null;
      });
    return homeInFlight;
  }
  return computeHomePayload(now);
}

async function computeHomePayload(now = new Date()) {
  const active = activeWindowFilter(now);

  const [
    pinnedDocs,
    announcementDocs,
    achievementDocs,
    newContentDocs,
    featuredCourseDocs,
    publishedCourseCount,
    subjectCount,
    trainerCount,
    learnerCount,
    enrollmentCount,
    certificateCount,
    resourceCount,
  ] = await Promise.all([
    Announcement.find({ ...active, pinned: true })
      .sort({ publishAt: -1 })
      .limit(5),
    Announcement.find(active).sort({ pinned: -1, publishAt: -1 }).limit(6),
    Announcement.find({ ...active, type: 'achievement' })
      .sort({ publishAt: -1 })
      .limit(4),
    Announcement.find({ ...active, type: 'new_content' })
      .sort({ publishAt: -1 })
      .limit(4),
    Course.find({ status: 'published', isFeatured: true })
      .populate('subject', 'name code')
      .populate('trainers', 'name organization')
      .sort({ enrolledCount: -1, createdAt: -1 })
      .limit(6),
    Course.countDocuments({ status: 'published' }),
    Subject.countDocuments({ isActive: true }),
    User.countDocuments({ role: 'trainer', status: 'approved', isDeleted: false }),
    User.countDocuments({ role: 'trainee', status: 'approved', isDeleted: false }),
    Enrollment.countDocuments({ isDeleted: false }),
    Certificate.countDocuments({}),
    LibraryItem.countDocuments({ visibility: 'all_trainees' }),
  ]);

  let featuredCourses = featuredCourseDocs.map(doc => doc.toJSON());
  if (featuredCourses.length === 0) {
    const fallbackCourses = await Course.find({ status: 'published' })
      .populate('subject', 'name code')
      .populate('trainers', 'name organization')
      .sort({ enrolledCount: -1, createdAt: -1 })
      .limit(6);
    featuredCourses = fallbackCourses.map(doc => doc.toJSON());
  }

  let newContent = newContentDocs.map(doc => doc.toJSON());
  if (newContent.length === 0) {
    const recentLibrary = await LibraryItem.find({ visibility: 'all_trainees' })
      .populate('subject', 'name code')
      .sort({ createdAt: -1 })
      .limit(4);
    newContent = recentLibrary.map(item => ({
      id: item.id,
      type: 'new_content',
      title: item.title,
      body: item.description || `${item.type} resource in ${item.subject?.name || 'Library'}`,
      link: '/library',
      refModel: 'LibraryItem',
      refId: item.id,
      publishAt: item.createdAt,
      pinned: false,
    }));
  }

  return {
    pinnedAnnouncements: pinnedDocs.map(doc => doc.toJSON()),
    announcements: announcementDocs.map(doc => doc.toJSON()),
    achievements: achievementDocs.map(doc => doc.toJSON()),
    newContent,
    featuredCourses,
    stats: {
      courses: publishedCourseCount,
      subjects: subjectCount,
      trainers: trainerCount,
      learners: learnerCount,
      enrollments: enrollmentCount,
      certificates: certificateCount,
      resources: resourceCount,
    },
  };
}

export const announcementService = {
  listAnnouncements,
  getAnnouncementById,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
  publishDueAnnouncements,
  getHomePayload,
};
export default announcementService;
