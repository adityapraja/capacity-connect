export { Enrollment } from './enrollment.model.js';

export const enrollmentService = {
  isEnrolled: async (_traineeId, _courseId) => {
    // Phase 1: implement with Enrollment.findOne({ trainee: traineeId, course: courseId, status: { $in: ['enrolled', 'in_progress', 'completed'] } })
    return false;
  },
  markResourceComplete: async (_traineeId, _itemId) => {
    // Phase 3: implement
    return { stub: true };
  },
};
