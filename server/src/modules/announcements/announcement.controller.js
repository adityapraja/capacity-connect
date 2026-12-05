import { ApiResponse } from '../../utils/ApiResponse.js';
import { announcementService } from './announcement.service.js';

function requestContext(req) {
  return {
    ip: req.ip,
    userAgent: req.get('user-agent'),
    requestId: req.headers['x-request-id'],
  };
}

export const list = async (req, res) => {
  const { items, meta } = await announcementService.listAnnouncements(req.query, req.user);
  return ApiResponse.paginated(res, items, meta);
};

export const detail = async (req, res) => {
  const item = await announcementService.getAnnouncementById(req.params.id, req.user);
  return ApiResponse.ok(res, item);
};

export const create = async (req, res) => {
  const item = await announcementService.createAnnouncement(
    req.body,
    req.user,
    requestContext(req)
  );
  return ApiResponse.created(res, item, 'Announcement created successfully');
};

export const update = async (req, res) => {
  const item = await announcementService.updateAnnouncement(
    req.params.id,
    req.body,
    req.user,
    requestContext(req)
  );
  return ApiResponse.ok(res, item, 'Announcement updated successfully');
};

export const remove = async (req, res) => {
  const result = await announcementService.deleteAnnouncement(
    req.params.id,
    req.user,
    requestContext(req)
  );
  return ApiResponse.ok(res, result, 'Announcement deleted successfully');
};

export const home = async (_req, res) => {
  const payload = await announcementService.getHomePayload();
  return ApiResponse.ok(res, payload);
};

export const announcementController = { list, detail, create, update, remove, home };
export default announcementController;
