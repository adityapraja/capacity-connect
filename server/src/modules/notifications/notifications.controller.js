import { ApiResponse } from '../../utils/ApiResponse.js';
import { notificationService } from './notification.service.js';

export async function list(req, res) {
  const { items, meta } = await notificationService.listMyNotifications(req.user.id, req.query);
  return ApiResponse.paginated(res, items, meta);
}

export async function markRead(req, res) {
  const item = await notificationService.markAsRead(req.params.id, req.user.id);
  return ApiResponse.ok(res, item, 'Notification marked as read.');
}

export async function markAllRead(req, res) {
  const data = await notificationService.markAllAsRead(req.user.id);
  return ApiResponse.ok(res, data, 'All notifications marked as read.');
}

export const notificationsController = {
  list,
  markRead,
  markAllRead,
};

export default notificationsController;
