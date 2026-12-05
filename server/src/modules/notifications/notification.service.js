import { NOTIFY_TYPE } from '../../constants/enums.js';
import { ApiError } from '../../utils/ApiError.js';
import logger from '../../utils/logger.js';
import { buildPaginationMeta } from '../../utils/pagination.js';
import { Notification } from './notification.model.js';

const VALID_TYPES = new Set(NOTIFY_TYPE);

function normalizePayload(payload = {}) {
  const type = VALID_TYPES.has(payload.type) ? payload.type : 'system';
  return {
    type,
    title: String(payload.title || 'Notification')
      .trim()
      .slice(0, 200),
    message: String(payload.message || payload.title || 'You have a new update.')
      .trim()
      .slice(0, 1000),
    ...(payload.link ? { link: String(payload.link).trim() } : {}),
    ...(payload.meta !== undefined ? { meta: payload.meta } : {}),
  };
}

export async function notify(userId, payload = {}) {
  if (!userId) return null;
  try {
    const doc = await Notification.create({
      user: userId,
      ...normalizePayload(payload),
    });
    return doc.toJSON();
  } catch (err) {
    logger.warn('Failed to persist notification', { userId: String(userId), error: err.message });
    return null;
  }
}

export async function notifyMany(userIds = [], payload = {}) {
  const uniqueIds = [...new Set((userIds || []).filter(Boolean).map(id => String(id)))];
  if (!uniqueIds.length) return [];

  try {
    const base = normalizePayload(payload);
    const docs = await Notification.insertMany(
      uniqueIds.map(user => ({
        user,
        ...base,
      }))
    );
    return docs.map(doc => doc.toJSON());
  } catch (err) {
    logger.warn('Failed to persist batch notifications', {
      count: uniqueIds.length,
      error: err.message,
    });
    return [];
  }
}

export async function listMyNotifications(userId, query = {}) {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const filter = { user: userId };
  if (query.unread === true) {
    filter.readAt = null;
  } else if (query.unread === false) {
    filter.readAt = { $ne: null };
  }

  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ user: userId, readAt: null }),
  ]);

  return {
    items: items.map(doc => doc.toJSON()),
    meta: {
      ...buildPaginationMeta(page, limit, total),
      unreadCount,
    },
  };
}

export async function markAsRead(notificationId, userId) {
  const doc = await Notification.findById(notificationId);
  if (!doc) {
    throw ApiError.notFound('Notification not found.');
  }
  if (String(doc.user) !== String(userId)) {
    throw ApiError.forbidden('FORBIDDEN', 'You can only update your own notifications.');
  }

  if (!doc.readAt) {
    doc.readAt = new Date();
    await doc.save();
  }
  return doc.toJSON();
}

export async function markAllAsRead(userId) {
  const result = await Notification.updateMany(
    { user: userId, readAt: null },
    { $set: { readAt: new Date() } }
  );
  return { updatedCount: result.modifiedCount ?? 0 };
}

export const notificationService = {
  notify,
  notifyMany,
  listMyNotifications,
  markAsRead,
  markAllAsRead,
};

export default notificationService;
