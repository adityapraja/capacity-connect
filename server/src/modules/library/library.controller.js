import { ApiResponse } from '../../utils/ApiResponse.js';
import { libraryService } from './library.service.js';

export const list = async (req, res) => {
  const { items, meta } = await libraryService.listItems(req.query, req.user);
  return ApiResponse.paginated(res, items, meta);
};

export const create = async (req, res) => {
  const item = await libraryService.createItem(req.body, req.user, {
    ip: req.ip,
    userAgent: req.get('user-agent'),
    requestId: req.headers['x-request-id'],
  });
  return ApiResponse.created(res, item, 'Library item created successfully');
};

export const libraryController = { list, create };
export default libraryController;
