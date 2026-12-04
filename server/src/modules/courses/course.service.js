import Course from './course.model.js';

/**
 * Phase 0 stub for courseService (M1).
 * Full CRUD and workflow service lands in Phase 1.
 */
export const getById = async courseId => {
  if (!courseId) return null;
  return Course.findById(courseId).lean();
};

export const getTrainers = async courseId => {
  if (!courseId) return [];
  const course = await Course.findById(courseId).select('trainers').lean();
  return course?.trainers ?? [];
};

export const courseService = { getById, getTrainers };
export default courseService;
