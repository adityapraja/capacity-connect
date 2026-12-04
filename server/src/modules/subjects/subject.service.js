import { ApiError } from '../../utils/ApiError.js';
import { buildPaginationMeta, escapeRegex, parseSort } from '../../utils/pagination.js';
import { auditService } from '../audit/index.js';
import { Competency } from '../competency/index.js';
import { Course } from '../courses/index.js';
import { LibraryItem } from '../library/index.js';
import { Subject } from './subject.model.js';

function snapshotSubject(doc) {
  return {
    name: doc.name,
    code: doc.code,
    isActive: doc.isActive,
    parent: doc.parent ? String(doc.parent) : null,
  };
}

async function findSubjectOrThrow(id) {
  const subject = await Subject.findById(id);
  if (!subject) {
    throw ApiError.notFound('Subject not found.');
  }
  return subject;
}

async function ensureUniqueNameAndCode({ name, code }, excludeId = null) {
  const orConditions = [];
  if (name) orConditions.push({ name: new RegExp(`^${escapeRegex(name)}$`, 'i') });
  if (code) orConditions.push({ code: code.toUpperCase() });
  if (!orConditions.length) return;

  const filter = {
    $or: orConditions,
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  };

  const existing = await Subject.findOne(filter).lean();
  if (existing) {
    if (code && existing.code === code.toUpperCase()) {
      throw ApiError.conflict('CONFLICT', `Subject code "${code.toUpperCase()}" already exists.`);
    }
    throw ApiError.conflict('CONFLICT', `Subject "${name}" already exists.`);
  }
}

async function ensureSubjectCanDeactivate(subjectId) {
  const [hasCourses, hasLibraryItems, hasCompetencies, hasActiveChildren] = await Promise.all([
    Course.exists({ subject: subjectId }),
    LibraryItem.exists({ subject: subjectId }),
    Competency.exists({ subject: subjectId }),
    Subject.exists({ parent: subjectId, isActive: true }),
  ]);

  if (hasCourses || hasLibraryItems || hasCompetencies || hasActiveChildren) {
    throw ApiError.conflict(
      'CONFLICT',
      'Cannot deactivate subject while linked to active courses, library items, competencies, or child subjects.'
    );
  }
}

export async function listSubjects(query = {}) {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const filter = {};

  if (typeof query.isActive === 'boolean') {
    filter.isActive = query.isActive;
  }
  if (query.parent !== undefined) {
    filter.parent = query.parent === 'null' ? null : query.parent;
  }
  if (query.q) {
    const regex = new RegExp(escapeRegex(query.q), 'i');
    filter.$or = [{ name: regex }, { code: regex }, { description: regex }];
  }

  const [items, total] = await Promise.all([
    Subject.find(filter)
      .populate('parent', 'name code')
      .sort(parseSort(query.sort, { name: 1 }))
      .skip((page - 1) * limit)
      .limit(limit),
    Subject.countDocuments(filter),
  ]);

  return {
    items: items.map(doc => doc.toJSON()),
    meta: buildPaginationMeta(page, limit, total),
  };
}

export async function createSubject(dto, actor, context = {}) {
  await ensureUniqueNameAndCode(dto);

  if (dto.parent) {
    await findSubjectOrThrow(dto.parent);
  }

  const subject = await Subject.create(dto);
  await subject.populate('parent', 'name code');

  await auditService.log({
    actor: actor.id,
    action: 'subject.create',
    entityType: 'subject',
    entityId: subject._id,
    after: snapshotSubject(subject),
    ip: context.ip,
    userAgent: context.userAgent,
    requestId: context.requestId,
  });

  return subject.toJSON();
}

export async function updateSubject(id, dto, actor, context = {}) {
  const subject = await findSubjectOrThrow(id);
  const before = snapshotSubject(subject);

  if (dto.parent && String(dto.parent) === String(id)) {
    throw ApiError.validationError('Request validation failed', [
      { field: 'parent', message: 'Subject cannot be its own parent.' },
    ]);
  }
  if (dto.parent) {
    await findSubjectOrThrow(dto.parent);
  }

  await ensureUniqueNameAndCode({ name: dto.name, code: dto.code }, id);

  if (dto.isActive === false && subject.isActive === true) {
    await ensureSubjectCanDeactivate(id);
  }

  if (dto.name !== undefined) subject.name = dto.name;
  if (dto.code !== undefined) subject.code = dto.code;
  if (dto.description !== undefined) {
    subject.description = dto.description === null ? undefined : dto.description;
  }
  if (dto.parent !== undefined) subject.parent = dto.parent;
  if (dto.isActive !== undefined) subject.isActive = dto.isActive;

  await subject.save();
  await subject.populate('parent', 'name code');

  await auditService.log({
    actor: actor.id,
    action: 'subject.update',
    entityType: 'subject',
    entityId: subject._id,
    before,
    after: snapshotSubject(subject),
    ip: context.ip,
    userAgent: context.userAgent,
    requestId: context.requestId,
  });

  return subject.toJSON();
}

export async function deactivateSubject(id, actor, context = {}) {
  const subject = await findSubjectOrThrow(id);
  await ensureSubjectCanDeactivate(id);

  const before = snapshotSubject(subject);
  subject.isActive = false;
  await subject.save();

  await auditService.log({
    actor: actor.id,
    action: 'subject.deactivate',
    entityType: 'subject',
    entityId: subject._id,
    before,
    after: snapshotSubject(subject),
    ip: context.ip,
    userAgent: context.userAgent,
    requestId: context.requestId,
  });

  return { deactivated: true, id: subject.id };
}

export const subjectService = {
  listSubjects,
  createSubject,
  updateSubject,
  deactivateSubject,
};
export default subjectService;
