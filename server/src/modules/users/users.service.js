import { ApiError } from '../../utils/ApiError.js';
import { auditService } from '../audit/index.js';
import { RefreshToken, setUserRevokedAfter } from '../auth/index.js';
import { emailService, notificationService } from '../notifications/index.js';
import { User } from './user.model.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseSort(sortStr = '-createdAt') {
  const sort = {};
  for (const raw of String(sortStr).split(',')) {
    const token = raw.trim();
    if (!token) continue;
    if (token.startsWith('-')) {
      sort[token.slice(1)] = -1;
    } else {
      sort[token] = 1;
    }
  }
  return Object.keys(sort).length ? sort : { createdAt: -1 };
}

function revokeUserSessions(userId) {
  return Promise.all([
    RefreshToken.updateMany({ user: userId, revokedAt: null }, { $set: { revokedAt: new Date() } }),
    setUserRevokedAfter(userId),
  ]);
}

function snapshotUser(user) {
  return {
    role: user.role,
    status: user.status,
    isDeleted: user.isDeleted,
  };
}

async function writeUserAudit(actor, action, userId, before, after, context = {}) {
  await auditService.log({
    actor: actor.id,
    action,
    entityType: 'user',
    entityId: userId,
    before,
    after,
    ip: context.ip,
    userAgent: context.userAgent,
    requestId: context.requestId,
  });
}

async function findUserOrThrow(id) {
  const user = await User.findById(id);
  if (!user) {
    throw ApiError.notFound('User not found.');
  }
  return user;
}

export async function listUsers(query = {}) {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const filter = {};

  if (query.role) filter.role = query.role;
  if (query.status) filter.status = query.status;
  if (query.q) {
    const regex = new RegExp(escapeRegex(query.q), 'i');
    filter.$or = [{ name: regex }, { email: regex }];
  }

  const [items, total] = await Promise.all([
    User.find(filter)
      .sort(parseSort(query.sort))
      .skip((page - 1) * limit)
      .limit(limit),
    User.countDocuments(filter),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    items: items.map(doc => doc.toJSON()),
    meta: {
      page,
      limit,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
  };
}

export async function listPendingUsers(query = {}) {
  return listUsers({ ...query, status: 'pending' });
}

export async function getUserById(id) {
  const user = await findUserOrThrow(id);
  return user.toJSON();
}

export async function approveUser(id, dto = {}, actor, context = {}) {
  const user = await findUserOrThrow(id);
  const before = snapshotUser(user);

  user.status = 'approved';
  if (dto.role) {
    user.role = dto.role;
  }
  user.approvedBy = actor.id;
  user.approvedAt = new Date();
  user.rejectionReason = undefined;
  await user.save();

  await emailService.sendAccountApprovedEmail({
    to: user.email,
    name: user.name,
    role: user.role,
  });
  await notificationService.notify(user._id, {
    type: 'account',
    title: 'Account approved',
    message: `Your Capacity Connect account is active with the role "${user.role}".`,
    link: `/${user.role}/dashboard`,
  });
  await writeUserAudit(actor, 'user.approve', user._id, before, snapshotUser(user), context);
  return user.toJSON();
}

export async function rejectUser(id, dto = {}, actor, context = {}) {
  const user = await findUserOrThrow(id);
  const before = snapshotUser(user);

  user.status = 'rejected';
  user.rejectionReason = dto.reason || undefined;
  await user.save();

  await revokeUserSessions(user._id);
  await emailService.sendAccountRejectedEmail({
    to: user.email,
    name: user.name,
    reason: user.rejectionReason,
  });
  await writeUserAudit(actor, 'user.reject', user._id, before, snapshotUser(user), context);
  return user.toJSON();
}

export async function changeUserRole(id, { role }, actor, context = {}) {
  const user = await findUserOrThrow(id);
  if (String(user._id) === String(actor.id) && role !== 'admin') {
    throw ApiError.badRequest('Administrators cannot remove their own admin role.');
  }

  const before = snapshotUser(user);
  user.role = role;
  await user.save();

  await revokeUserSessions(user._id);
  await writeUserAudit(actor, 'user.role_change', user._id, before, snapshotUser(user), context);
  return user.toJSON();
}

export async function changeUserStatus(id, { status }, actor, context = {}) {
  const user = await findUserOrThrow(id);
  if (String(user._id) === String(actor.id) && status !== 'approved') {
    throw ApiError.badRequest('Administrators cannot suspend their own account.');
  }

  const before = snapshotUser(user);
  user.status = status;
  await user.save();

  if (status !== 'approved') {
    await revokeUserSessions(user._id);
  }
  await writeUserAudit(actor, 'user.status_change', user._id, before, snapshotUser(user), context);
  return user.toJSON();
}

export async function bulkApproveUsers({ ids }, actor, context = {}) {
  const users = await User.find({ _id: { $in: ids }, status: 'pending' });
  const now = new Date();
  const approved = [];

  for (const user of users) {
    const before = snapshotUser(user);
    user.status = 'approved';
    user.approvedBy = actor.id;
    user.approvedAt = now;
    user.rejectionReason = undefined;
    await user.save();

    await emailService.sendAccountApprovedEmail({
      to: user.email,
      name: user.name,
      role: user.role,
    });
    await notificationService.notify(user._id, {
      type: 'account',
      title: 'Account approved',
      message: `Your Capacity Connect account is active with the role "${user.role}".`,
      link: `/${user.role}/dashboard`,
    });
    await writeUserAudit(actor, 'user.approve', user._id, before, snapshotUser(user), context);
    approved.push(user.toJSON());
  }

  return { approvedCount: approved.length, users: approved };
}

export async function softDeleteUser(id, actor, context = {}) {
  const user = await findUserOrThrow(id);
  if (String(user._id) === String(actor.id)) {
    throw ApiError.badRequest('Administrators cannot delete their own account.');
  }

  const before = snapshotUser(user);
  user.isDeleted = true;
  user.deletedAt = new Date();
  await user.save();

  await revokeUserSessions(user._id);
  await writeUserAudit(actor, 'user.delete', user._id, before, snapshotUser(user), context);
  return { deleted: true, id: user.id };
}

export const usersService = {
  listUsers,
  listPendingUsers,
  getUserById,
  approveUser,
  rejectUser,
  changeUserRole,
  changeUserStatus,
  bulkApproveUsers,
  softDeleteUser,
};

export default usersService;
