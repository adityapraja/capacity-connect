import { ApiResponse } from '../../utils/ApiResponse.js';
import { feedbackService } from './feedback.service.js';

function requestContext(req) {
  return {
    ip: req.ip,
    userAgent: req.get('user-agent'),
    requestId: req.headers['x-request-id'],
  };
}

export const create = async (req, res) => {
  const feedback = await feedbackService.createFeedback(req.body, req.user);
  return ApiResponse.created(res, feedback, 'Feedback submitted successfully');
};

export const list = async (req, res) => {
  const { items, meta } = await feedbackService.listFeedback(req.query, req.user);
  return ApiResponse.paginated(res, items, meta);
};

export const summary = async (req, res) => {
  const data = await feedbackService.getFeedbackSummary(req.query, req.user);
  return ApiResponse.ok(res, data);
};

export const update = async (req, res) => {
  const feedback = await feedbackService.updateFeedback(
    req.params.id,
    req.body,
    req.user,
    requestContext(req)
  );
  return ApiResponse.ok(res, feedback, 'Feedback updated successfully');
};

export const remove = async (req, res) => {
  const result = await feedbackService.deleteFeedback(req.params.id, req.user, requestContext(req));
  return ApiResponse.ok(res, result, 'Feedback deleted successfully');
};

export const feedbackController = {
  create,
  list,
  summary,
  update,
  remove,
};
export default feedbackController;
