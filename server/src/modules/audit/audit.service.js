import mongoose from 'mongoose';
import { ApiError } from '../../utils/ApiError.js';
import { buildPaginationMeta, parseSort } from '../../utils/pagination.js';
import { AuditLog } from './auditLog.model.js';

const SENSITIVE_KEY_RE = /password|token|secret|authorization|cookie/i;

function sanitizeSnapshot(value) {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.map(item => sanitizeSnapshot(item));
  }
  const clean = {};
  for (const [key, val] of Object.entries(value)) {
    if (SENSITIVE_KEY_RE.test(key)) continue;
    clean[key] = sanitizeSnapshot(val);
  }
  return clean;
}

export const log = async (payload = {}) => {
  const actor = payload.actor?.id || payload.actor?._id || payload.actor;
  const entityType = payload.entityType ?? payload.entity?.type;
  const entityId = payload.entityId ?? payload.entity?.id;

  if (!actor || !mongoose.isValidObjectId(actor)) {
    throw ApiError.badRequest('Audit log requires a valid actor id');
  }
  if (!payload.action || !entityType) {
    throw ApiError.badRequest('Audit log requires action and entityType');
  }
  if (!entityId || !mongoose.isValidObjectId(entityId)) {
    throw ApiError.badRequest('Audit log requires a valid entityId');
  }

  const doc = await AuditLog.create({
    actor,
    action: payload.action,
    entityType,
    entityId,
    before: sanitizeSnapshot(payload.before),
    after: sanitizeSnapshot(payload.after),
    ip: payload.ip,
    userAgent: payload.userAgent,
    requestId: payload.requestId,
  });

  return doc.toJSON();
};

export const listAuditLogs = async (query = {}) => {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const filter = {};

  if (query.actor) filter.actor = query.actor;
  if (query.action) filter.action = query.action;
  if (query.entityType) filter.entityType = query.entityType;
  if (query.entityId) filter.entityId = query.entityId;
  if (query.from || query.to) {
    filter.createdAt = {};
    if (query.from) filter.createdAt.$gte = query.from;
    if (query.to) filter.createdAt.$lte = query.to;
  }

  const [items, total] = await Promise.all([
    AuditLog.find(filter)
      .populate('actor', 'name email role')
      .sort(parseSort(query.sort))
      .skip((page - 1) * limit)
      .limit(limit),
    AuditLog.countDocuments(filter),
  ]);

  return {
    items: items.map(doc => doc.toJSON()),
    meta: buildPaginationMeta(page, limit, total),
  };
};

export const auditService = { log, listAuditLogs };
export default auditService;
