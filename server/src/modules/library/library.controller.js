import { ApiResponse } from '../../utils/ApiResponse.js';
import { libraryService } from './library.service.js';

function requestContext(req) {
  return {
    ip: req.ip,
    userAgent: req.get('user-agent'),
    requestId: req.headers['x-request-id'],
  };
}

export const list = async (req, res) => {
  const { items, meta } = await libraryService.listItems(req.query, req.user);
  return ApiResponse.paginated(res, items, meta);
};

export const listMine = async (req, res) => {
  const { items, meta } = await libraryService.listMyItems(req.query, req.user);
  return ApiResponse.paginated(res, items, meta);
};

export const detail = async (req, res) => {
  const item = await libraryService.getItemById(req.params.id, req.user);
  return ApiResponse.ok(res, item);
};

export const create = async (req, res) => {
  const item = await libraryService.createItem(req.body, req.user, requestContext(req));
  return ApiResponse.created(res, item, 'Library item created successfully');
};

export const update = async (req, res) => {
  const item = await libraryService.updateItem(
    req.params.id,
    req.body,
    req.user,
    requestContext(req)
  );
  return ApiResponse.ok(res, item, 'Library item updated successfully');
};

export const remove = async (req, res) => {
  const result = await libraryService.deleteItem(req.params.id, req.user, requestContext(req));
  return ApiResponse.ok(res, result, 'Library item deleted successfully');
};

export const download = async (req, res) => {
  const result = await libraryService.getDownloadUrl(req.params.id, req.user);
  return ApiResponse.ok(res, result);
};

export const complete = async (req, res) => {
  const result = await libraryService.completeItem(req.params.id, req.user);
  return ApiResponse.ok(res, result, 'Resource marked as complete');
};

export const libraryController = {
  list,
  listMine,
  detail,
  create,
  update,
  remove,
  download,
  complete,
};
export default libraryController;
