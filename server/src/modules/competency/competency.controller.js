import { ApiResponse } from '../../utils/ApiResponse.js';
import { competencyService } from './competency.service.js';

function requestContext(req) {
  return {
    ip: req.ip,
    userAgent: req.get('user-agent'),
    requestId: req.headers['x-request-id'],
  };
}

export const list = async (req, res) => {
  const { items, meta } = await competencyService.listCompetencies(req.query, req.user);
  return ApiResponse.paginated(res, items, meta);
};

export const create = async (req, res) => {
  const created = await competencyService.declareCompetency(
    req.body,
    req.user,
    requestContext(req)
  );
  return ApiResponse.created(res, created, 'Competency declared successfully');
};

export const update = async (req, res) => {
  const updated = await competencyService.updateCompetency(
    req.params.id,
    req.body,
    req.user,
    requestContext(req)
  );
  return ApiResponse.ok(res, updated, 'Competency updated successfully');
};

export const verify = async (req, res) => {
  const updated = await competencyService.verifyCompetency(
    req.params.id,
    req.body,
    req.user,
    requestContext(req)
  );
  return ApiResponse.ok(res, updated, 'Competency verification updated successfully');
};

export const remove = async (req, res) => {
  const result = await competencyService.removeCompetency(
    req.params.id,
    req.user,
    requestContext(req)
  );
  return ApiResponse.ok(res, result, 'Competency deleted successfully');
};

export const match = async (req, res) => {
  const results = await competencyService.matchTrainers(req.query);
  return ApiResponse.ok(res, results);
};

export const matrix = async (req, res) => {
  const result = await competencyService.getCompetencyMatrix(req.query);
  return ApiResponse.ok(res, result);
};

export const recommendations = async (req, res) => {
  const results = await competencyService.recommendCoursesForUser(req.user.id, req.query);
  return ApiResponse.ok(res, results);
};

export const competencyController = {
  list,
  create,
  update,
  verify,
  remove,
  match,
  matrix,
  recommendations,
};
export default competencyController;
