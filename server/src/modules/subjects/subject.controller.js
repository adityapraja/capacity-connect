import { ApiResponse } from '../../utils/ApiResponse.js';
import { subjectService } from './subject.service.js';

function getRequestContext(req) {
  return {
    ip: req.ip,
    userAgent: req.get('user-agent'),
    requestId: req.headers['x-request-id'],
  };
}

export async function list(req, res) {
  const { items, meta } = await subjectService.listSubjects(req.query);
  return ApiResponse.paginated(res, items, meta);
}

export async function create(req, res) {
  const subject = await subjectService.createSubject(req.body, req.user, getRequestContext(req));
  return ApiResponse.created(res, subject, 'Subject created successfully');
}

export async function update(req, res) {
  const subject = await subjectService.updateSubject(
    req.params.id,
    req.body,
    req.user,
    getRequestContext(req)
  );
  return ApiResponse.ok(res, subject, 'Subject updated successfully');
}

export async function deactivate(req, res) {
  const data = await subjectService.deactivateSubject(
    req.params.id,
    req.user,
    getRequestContext(req)
  );
  return ApiResponse.ok(res, data, 'Subject deactivated successfully');
}

export const subjectController = { list, create, update, deactivate };
export default subjectController;
