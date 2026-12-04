import { ApiResponse } from '../../utils/ApiResponse.js';
import { usersService } from './users.service.js';

function getRequestContext(req) {
  return {
    ip: req.ip,
    userAgent: req.get('user-agent'),
    requestId: req.headers['x-request-id'],
  };
}

export async function list(req, res) {
  const { items, meta } = await usersService.listUsers(req.query);
  return ApiResponse.paginated(res, items, meta);
}

export async function listPending(req, res) {
  const { items, meta } = await usersService.listPendingUsers(req.query);
  return ApiResponse.paginated(res, items, meta);
}

export async function getById(req, res) {
  const user = await usersService.getUserById(req.params.id);
  return ApiResponse.ok(res, user);
}

export async function approve(req, res) {
  const user = await usersService.approveUser(
    req.params.id,
    req.body,
    req.user,
    getRequestContext(req)
  );
  return ApiResponse.ok(res, user, 'User approved successfully.');
}

export async function reject(req, res) {
  const user = await usersService.rejectUser(
    req.params.id,
    req.body,
    req.user,
    getRequestContext(req)
  );
  return ApiResponse.ok(res, user, 'User rejected.');
}

export async function changeRole(req, res) {
  const user = await usersService.changeUserRole(
    req.params.id,
    req.body,
    req.user,
    getRequestContext(req)
  );
  return ApiResponse.ok(res, user, 'User role updated successfully.');
}

export async function changeStatus(req, res) {
  const user = await usersService.changeUserStatus(
    req.params.id,
    req.body,
    req.user,
    getRequestContext(req)
  );
  return ApiResponse.ok(res, user, 'User status updated successfully.');
}

export async function bulkApprove(req, res) {
  const data = await usersService.bulkApproveUsers(req.body, req.user, getRequestContext(req));
  return ApiResponse.ok(res, data, 'Users approved successfully.');
}

export async function remove(req, res) {
  const data = await usersService.softDeleteUser(req.params.id, req.user, getRequestContext(req));
  return ApiResponse.ok(res, data, 'User deleted successfully.');
}

export const usersController = {
  list,
  listPending,
  getById,
  approve,
  reject,
  changeRole,
  changeStatus,
  bulkApprove,
  remove,
};

export default usersController;
