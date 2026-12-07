import mongoose from 'mongoose';
import { ApiError } from '../../utils/ApiError.js';
import { buildPaginationMeta, parseSort } from '../../utils/pagination.js';
import { auditService } from '../audit/index.js';
import { Course } from '../courses/index.js';
import { Enrollment } from '../enrollments/index.js';
import { Feedback } from '../feedback/index.js';
import { Subject } from '../subjects/index.js';
import { User } from '../users/index.js';
import Competency from './competency.model.js';

const SKILL_LEVEL_WEIGHT = {
  beginner: 1.5,
  intermediate: 2.0,
  advanced: 2.5,
};

function snapshotCompetency(doc) {
  return {
    trainer: doc.trainer?._id ? String(doc.trainer._id) : String(doc.trainer),
    subject: doc.subject?._id ? String(doc.subject._id) : String(doc.subject),
    proficiency: doc.proficiency,
    yearsOfExperience: doc.yearsOfExperience,
    verified: doc.verified,
  };
}

async function getTrainerRatingMap(trainerIds) {
  if (!trainerIds.length) return new Map();

  const objectIds = trainerIds.map(id => new mongoose.Types.ObjectId(String(id)));
  const ratings = await Feedback.aggregate([
    {
      $match: {
        targetType: 'trainer',
        targetId: { $in: objectIds },
        isHidden: false,
      },
    },
    {
      $group: {
        _id: '$targetId',
        avgRating: { $avg: '$rating' },
        count: { $sum: 1 },
      },
    },
  ]);

  return new Map(
    ratings.map(r => [
      String(r._id),
      {
        avgRating: Number((r.avgRating || 0).toFixed(2)),
        ratingCount: r.count || 0,
      },
    ])
  );
}

/**
 * Weighted trainer matching formula (Model.md §8 / Agent.md):
 * score = 0.5*(proficiency/5) + 0.2*(min(yearsOfExperience,10)/10)
 *       + 0.2*(avgTrainerRating/5) + 0.1*(verified ? 1 : 0)
 */
export function computeCompetencyScore({
  proficiency,
  yearsOfExperience = 0,
  avgRating = 0,
  verified = false,
}) {
  const proficiencyNorm = Math.min(5, Math.max(0, Number(proficiency || 0))) / 5;
  const experienceNorm = Math.min(10, Math.max(0, Number(yearsOfExperience || 0))) / 10;
  const ratingNorm = Math.min(5, Math.max(0, Number(avgRating || 0))) / 5;
  const verifiedNorm = verified ? 1 : 0;

  const raw = 0.5 * proficiencyNorm + 0.2 * experienceNorm + 0.2 * ratingNorm + 0.1 * verifiedNorm;
  return Number(raw.toFixed(3));
}

export const suggestTrainers = async (subjectId, limit = 10) => {
  if (!subjectId || !mongoose.isValidObjectId(subjectId)) return [];

  const competencies = await Competency.find({ subject: subjectId })
    .populate('trainer', 'name email organization role status isDeleted')
    .lean();

  const eligible = competencies.filter(
    c =>
      c.trainer &&
      c.trainer.role === 'trainer' &&
      c.trainer.status === 'approved' &&
      !c.trainer.isDeleted
  );

  if (!eligible.length) return [];

  const ratingMap = await getTrainerRatingMap(eligible.map(c => c.trainer._id));

  const scored = eligible.map(c => {
    const trainerId = String(c.trainer._id);
    const ratingInfo = ratingMap.get(trainerId) || { avgRating: 0, ratingCount: 0 };
    const score = computeCompetencyScore({
      proficiency: c.proficiency,
      yearsOfExperience: c.yearsOfExperience,
      avgRating: ratingInfo.avgRating,
      verified: c.verified,
    });

    return {
      id: String(c._id),
      trainer: {
        id: trainerId,
        name: c.trainer.name,
        email: c.trainer.email,
        organization: c.trainer.organization || null,
      },
      score,
      proficiency: c.proficiency,
      yearsOfExperience: c.yearsOfExperience || 0,
      avgRating: ratingInfo.avgRating,
      ratingCount: ratingInfo.ratingCount,
      verified: Boolean(c.verified),
      certifications: c.certifications || [],
    };
  });

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      Number(b.verified) - Number(a.verified) ||
      b.proficiency - a.proficiency ||
      b.yearsOfExperience - a.yearsOfExperience
  );

  return scored.slice(0, limit);
};

export const getForTrainer = async userId => {
  if (!userId || !mongoose.isValidObjectId(userId)) return [];
  return Competency.find({ trainer: userId }).populate('subject', 'name code isActive').lean();
};

export async function listCompetencies(query = {}, actor) {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const filter = {};

  if (actor?.role === 'trainer') {
    if (query.trainer && String(query.trainer) !== String(actor.id)) {
      throw ApiError.forbidden('FORBIDDEN', 'Trainers can only view their own competencies.');
    }
    filter.trainer = actor.id;
  } else if (query.trainer) {
    filter.trainer = query.trainer;
  }

  if (query.subject) filter.subject = query.subject;
  if (query.verified !== undefined) filter.verified = query.verified;

  const [items, total] = await Promise.all([
    Competency.find(filter)
      .populate('trainer', 'name email organization role status')
      .populate('subject', 'name code isActive')
      .populate('verifiedBy', 'name email')
      .sort(parseSort(query.sort, { proficiency: -1, createdAt: -1 }))
      .skip((page - 1) * limit)
      .limit(limit),
    Competency.countDocuments(filter),
  ]);

  return {
    items: items.map(doc => doc.toJSON()),
    meta: buildPaginationMeta(page, limit, total),
  };
}

export async function declareCompetency(dto, actor, context = {}) {
  if (actor?.role !== 'admin' && dto.trainer && String(dto.trainer) !== String(actor.id)) {
    throw ApiError.forbidden('FORBIDDEN', 'Trainers can only declare their own competencies.');
  }

  const targetTrainerId = actor?.role === 'admin' && dto.trainer ? dto.trainer : actor.id;

  const [subject, trainerUser] = await Promise.all([
    Subject.findById(dto.subject),
    User.findById(targetTrainerId).select('role status isDeleted').lean(),
  ]);

  if (!subject) {
    throw ApiError.notFound('Subject not found.');
  }
  if (!subject.isActive) {
    throw ApiError.badRequest('Inactive subjects cannot be declared for competency.');
  }
  if (!trainerUser || trainerUser.isDeleted || trainerUser.role !== 'trainer') {
    throw ApiError.validationError('Request validation failed', [
      { field: 'trainer', message: 'Target user must be an approved trainer.' },
    ]);
  }
  if (trainerUser.status !== 'approved') {
    throw ApiError.badRequest('Trainer account must be approved before declaring competencies.');
  }

  const existing = await Competency.findOne({ trainer: targetTrainerId, subject: dto.subject });
  if (existing) {
    throw ApiError.conflict('CONFLICT', 'Competency for this trainer and subject already exists.');
  }

  const competency = await Competency.create({
    trainer: targetTrainerId,
    subject: dto.subject,
    proficiency: dto.proficiency,
    yearsOfExperience: dto.yearsOfExperience ?? 0,
    certifications: dto.certifications ?? [],
    evidenceUrls: dto.evidenceUrls ?? [],
    notes: dto.notes,
    verified: false,
  });

  await competency.populate('trainer', 'name email organization');
  await competency.populate('subject', 'name code isActive');

  if (actor?.role === 'admin') {
    await auditService.log({
      actor: actor.id,
      action: 'competency.create',
      entityType: 'competency',
      entityId: competency._id,
      after: snapshotCompetency(competency),
      ip: context.ip,
      userAgent: context.userAgent,
      requestId: context.requestId,
    });
  }

  return competency.toJSON();
}

export async function updateCompetency(id, dto, actor, context = {}) {
  const competency = await Competency.findById(id);
  if (!competency) {
    throw ApiError.notFound('Competency record not found.');
  }

  const isOwner = String(competency.trainer) === String(actor.id);
  if (actor?.role !== 'admin' && !isOwner) {
    throw ApiError.forbidden('FORBIDDEN', 'You can only update your own competencies.');
  }

  const before = snapshotCompetency(competency);
  const credentialFieldsChanged =
    dto.proficiency !== undefined ||
    dto.yearsOfExperience !== undefined ||
    dto.certifications !== undefined ||
    dto.evidenceUrls !== undefined;

  for (const field of [
    'proficiency',
    'yearsOfExperience',
    'certifications',
    'evidenceUrls',
    'notes',
  ]) {
    if (dto[field] !== undefined) {
      competency[field] = dto[field];
    }
  }

  // Non-admin edits to credentials require re-verification
  if (actor?.role !== 'admin' && credentialFieldsChanged && competency.verified) {
    competency.verified = false;
    competency.verifiedBy = undefined;
    competency.verifiedAt = undefined;
  }

  await competency.save();
  await competency.populate('trainer', 'name email organization');
  await competency.populate('subject', 'name code isActive');
  await competency.populate('verifiedBy', 'name email');

  if (actor?.role === 'admin') {
    await auditService.log({
      actor: actor.id,
      action: 'competency.update',
      entityType: 'competency',
      entityId: competency._id,
      before,
      after: snapshotCompetency(competency),
      ip: context.ip,
      userAgent: context.userAgent,
      requestId: context.requestId,
    });
  }

  return competency.toJSON();
}

export async function verifyCompetency(id, { verified = true, notes }, actor, context = {}) {
  const competency = await Competency.findById(id);
  if (!competency) {
    throw ApiError.notFound('Competency record not found.');
  }

  const before = snapshotCompetency(competency);
  competency.verified = Boolean(verified);
  competency.verifiedBy = verified ? actor.id : undefined;
  competency.verifiedAt = verified ? new Date() : undefined;
  if (notes !== undefined) {
    competency.notes = notes;
  }

  await competency.save();
  await competency.populate('trainer', 'name email organization');
  await competency.populate('subject', 'name code isActive');
  await competency.populate('verifiedBy', 'name email');

  await auditService.log({
    actor: actor.id,
    action: verified ? 'competency.verify' : 'competency.unverify',
    entityType: 'competency',
    entityId: competency._id,
    before,
    after: snapshotCompetency(competency),
    ip: context.ip,
    userAgent: context.userAgent,
    requestId: context.requestId,
  });

  return competency.toJSON();
}

export async function removeCompetency(id, actor, context = {}) {
  const competency = await Competency.findById(id);
  if (!competency) {
    throw ApiError.notFound('Competency record not found.');
  }

  const isOwner = String(competency.trainer) === String(actor.id);
  if (actor?.role !== 'admin' && !isOwner) {
    throw ApiError.forbidden('FORBIDDEN', 'You can only delete your own competencies.');
  }

  const before = snapshotCompetency(competency);
  await Competency.deleteOne({ _id: competency._id });

  if (actor?.role === 'admin') {
    await auditService.log({
      actor: actor.id,
      action: 'competency.delete',
      entityType: 'competency',
      entityId: competency._id,
      before,
      ip: context.ip,
      userAgent: context.userAgent,
      requestId: context.requestId,
    });
  }

  return { deleted: true, id: String(competency._id) };
}

export async function matchTrainers(query = {}) {
  const subject = await Subject.findById(query.subject).lean();
  if (!subject) {
    throw ApiError.notFound('Subject not found.');
  }
  return suggestTrainers(query.subject, query.limit || 10);
}

export async function getCompetencyMatrix(query = {}) {
  const subjectFilter = query.includeInactive ? {} : { isActive: true };

  const [subjects, trainers] = await Promise.all([
    Subject.find(subjectFilter).select('name code isActive').sort({ name: 1 }).lean(),
    User.find({ role: 'trainer', status: 'approved', isDeleted: false })
      .select('name email organization')
      .sort({ name: 1 })
      .lean(),
  ]);

  const subjectIds = subjects.map(s => s._id);
  const trainerIds = trainers.map(t => t._id);

  const records =
    subjectIds.length && trainerIds.length
      ? await Competency.find({
          subject: { $in: subjectIds },
          trainer: { $in: trainerIds },
        }).lean()
      : [];

  const byTrainerSubject = new Map(
    records.map(r => [`${String(r.trainer)}:${String(r.subject)}`, r])
  );

  const subjectStats = new Map(
    subjects.map(s => [String(s._id), { declaredCount: 0, verifiedCount: 0 }])
  );

  const trainerRows = trainers.map(t => {
    const competencies = {};
    let competencyCount = 0;

    for (const s of subjects) {
      const sid = String(s._id);
      const cell = byTrainerSubject.get(`${String(t._id)}:${sid}`);
      if (cell) {
        competencies[sid] = {
          id: String(cell._id),
          proficiency: cell.proficiency,
          yearsOfExperience: cell.yearsOfExperience || 0,
          verified: Boolean(cell.verified),
          certifications: cell.certifications || [],
          evidenceUrls: cell.evidenceUrls || [],
          notes: cell.notes || '',
        };
        competencyCount += 1;
        const stat = subjectStats.get(sid);
        stat.declaredCount += 1;
        if (cell.verified) stat.verifiedCount += 1;
      } else {
        competencies[sid] = null;
      }
    }

    return {
      id: String(t._id),
      name: t.name,
      email: t.email,
      organization: t.organization || null,
      competencyCount,
      competencies,
    };
  });

  const gaps = subjects
    .map(s => {
      const sid = String(s._id);
      const stat = subjectStats.get(sid);
      if (stat.declaredCount > 0 && stat.verifiedCount > 0) return null;
      return {
        subject: { id: sid, name: s.name, code: s.code, isActive: Boolean(s.isActive) },
        declaredCount: stat.declaredCount,
        verifiedCount: stat.verifiedCount,
        reason: stat.declaredCount === 0 ? 'no_trainers' : 'unverified_only',
      };
    })
    .filter(Boolean);

  return {
    subjects: subjects.map(s => ({
      id: String(s._id),
      name: s.name,
      code: s.code,
      isActive: Boolean(s.isActive),
    })),
    trainers: trainerRows,
    gaps,
  };
}

/**
 * CMP-4: Recommend published courses based on user's profile skills and interests,
 * excluding courses the user is already enrolled in or has completed.
 */
export async function recommendCoursesForUser(userId, query = {}) {
  const limit = query.limit || 6;
  const { Profile } = await import('../profiles/index.js');

  const [profile, enrollments, courses] = await Promise.all([
    Profile.findOne({ user: userId }).select('skills interests').lean(),
    Enrollment.find({
      trainee: userId,
      status: { $in: ['enrolled', 'in_progress', 'completed'] },
    })
      .select('course')
      .lean(),
    Course.find({ status: 'published', isDeleted: false })
      .populate('subject', 'name code isActive')
      .populate('trainers', 'name email organization')
      .lean(),
  ]);

  const enrolledCourseIds = new Set(enrollments.map(e => String(e.course)));
  const candidates = courses.filter(c => !enrolledCourseIds.has(String(c._id)));
  if (!candidates.length) return [];

  const signals = [];
  for (const skill of profile?.skills || []) {
    const label = String(skill?.name || '').trim();
    if (!label) continue;
    signals.push({
      label,
      term: label.toLowerCase(),
      weight: SKILL_LEVEL_WEIGHT[skill.level] || 1.5,
    });
  }
  for (const interest of profile?.interests || []) {
    const label = String(interest || '').trim();
    if (!label) continue;
    signals.push({
      label,
      term: label.toLowerCase(),
      weight: 1.0,
    });
  }

  const scored = candidates.map(course => {
    const titleLower = String(course.title || '').toLowerCase();
    const descLower = String(course.description || '').toLowerCase();
    const subjectNameLower = String(course.subject?.name || '').toLowerCase();
    const subjectCodeLower = String(course.subject?.code || '').toLowerCase();
    const tagsLower = (course.tags || []).map(t => String(t).toLowerCase());

    const matchedSkills = [];
    let matchScore = 0;

    for (const sig of signals) {
      const tokens = sig.term.split(/\s+/).filter(t => t.length >= 2);
      const exactTag = tagsLower.some(tag => tag === sig.term || tag.includes(sig.term));
      const subjectHit =
        subjectNameLower.includes(sig.term) ||
        (subjectCodeLower && sig.term.includes(subjectCodeLower));
      const titleHit = titleLower.includes(sig.term);
      const descHit = descLower.includes(sig.term);
      const tokenHit =
        tokens.length > 1 &&
        tokens.some(
          tok =>
            titleLower.includes(tok) ||
            subjectNameLower.includes(tok) ||
            tagsLower.some(tag => tag.includes(tok))
        );

      if (exactTag || subjectHit || titleHit || descHit || tokenHit) {
        if (!matchedSkills.includes(sig.label)) {
          matchedSkills.push(sig.label);
        }
        const fieldBoost = exactTag || subjectHit || titleHit ? 1.5 : 0.9;
        matchScore += sig.weight * fieldBoost;
      }
    }

    const ratingBoost = Math.min(5, Number(course.avgRating || 0)) / 5;
    const popularityBoost = Math.min(1, Number(course.enrolledCount || 0) / 50) * 0.5;
    const featuredBoost = course.isFeatured ? 0.4 : 0;
    const totalScore = Number(
      (matchScore + featuredBoost + ratingBoost + popularityBoost).toFixed(3)
    );

    return {
      course: {
        id: String(course._id),
        title: course.title,
        slug: course.slug,
        description: course.description,
        thumbnailUrl: course.thumbnailUrl || null,
        level: course.level,
        durationHours: course.durationHours ?? null,
        isFeatured: Boolean(course.isFeatured),
        avgRating: Number(course.avgRating || 0),
        ratingCount: Number(course.ratingCount || 0),
        enrolledCount: Number(course.enrolledCount || 0),
        tags: course.tags || [],
        subject: course.subject
          ? {
              id: String(course.subject._id),
              name: course.subject.name,
              code: course.subject.code,
              isActive: Boolean(course.subject.isActive),
            }
          : null,
        trainers: (course.trainers || []).map(t => ({
          id: String(t._id),
          name: t.name,
          organization: t.organization || null,
        })),
      },
      score: totalScore,
      matchedSkills,
      reason: matchedSkills.length > 0 ? 'skill_match' : course.isFeatured ? 'featured' : 'popular',
    };
  });

  const skillMatches = scored.filter(item => item.matchedSkills.length > 0);
  const pool = skillMatches.length > 0 ? skillMatches : scored;

  pool.sort(
    (a, b) =>
      b.score - a.score ||
      b.matchedSkills.length - a.matchedSkills.length ||
      Number(b.course.isFeatured) - Number(a.course.isFeatured) ||
      b.course.avgRating - a.course.avgRating
  );

  return pool.slice(0, limit);
}

export const competencyService = {
  computeCompetencyScore,
  suggestTrainers,
  getForTrainer,
  listCompetencies,
  declareCompetency,
  updateCompetency,
  verifyCompetency,
  removeCompetency,
  matchTrainers,
  getCompetencyMatrix,
  recommendCoursesForUser,
};

export default competencyService;
