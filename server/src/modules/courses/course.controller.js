import { ApiResponse } from '../../utils/ApiResponse.js';
import { courseService } from './course.service.js';

function getRequestContext(req) {
  return {
    ip: req.ip,
    userAgent: req.get('user-agent'),
    requestId: req.headers['x-request-id'],
  };
}

export async function listPublic(req, res) {
  const { items, meta } = await courseService.listPublicCourses(req.query);
  return ApiResponse.paginated(res, items, meta);
}

export async function getPublicDetail(req, res) {
  const course = await courseService.getPublicCourseDetail(req.params.idOrSlug);
  return ApiResponse.ok(res, course);
}

export async function list(req, res) {
  const { items, meta } = await courseService.listCourses(req.query, req.user);
  return ApiResponse.paginated(res, items, meta);
}

export async function getById(req, res) {
  const course = await courseService.getCourseDetail(req.params.id, req.user);
  return ApiResponse.ok(res, course);
}

export async function create(req, res) {
  const course = await courseService.createCourse(req.body, req.user, getRequestContext(req));
  return ApiResponse.created(res, course, 'Course created successfully');
}

export async function update(req, res) {
  const course = await courseService.updateCourse(
    req.params.id,
    req.body,
    req.user,
    getRequestContext(req)
  );
  return ApiResponse.ok(res, course, 'Course updated successfully');
}

export async function changeStatus(req, res) {
  const course = await courseService.changeCourseStatus(
    req.params.id,
    req.body,
    req.user,
    getRequestContext(req)
  );
  return ApiResponse.ok(res, course, 'Course status updated successfully');
}

export async function assignTrainers(req, res) {
  const course = await courseService.assignTrainers(
    req.params.id,
    req.body,
    req.user,
    getRequestContext(req)
  );
  return ApiResponse.ok(res, course, 'Course trainers updated successfully');
}

export async function remove(req, res) {
  const data = await courseService.softDeleteCourse(
    req.params.id,
    req.user,
    getRequestContext(req)
  );
  return ApiResponse.ok(res, data, 'Course deleted successfully');
}

export async function participants(req, res) {
  const { items, meta } = await courseService.listCourseParticipants(
    req.params.id,
    req.query,
    req.user
  );
  return ApiResponse.paginated(res, items, meta);
}

export const courseController = {
  listPublic,
  getPublicDetail,
  list,
  getById,
  create,
  update,
  changeStatus,
  assignTrainers,
  remove,
  participants,
};
export default courseController;
