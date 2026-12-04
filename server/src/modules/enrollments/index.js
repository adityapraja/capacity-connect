export { Enrollment } from './enrollment.model.js';

export const enrollmentService = {
  isEnrolled: async (traineeId, courseId) => {
    // Phase 1: implement with Enrollment.findOne({ trainee: traineeId, course: courseId, status: { $in: ['enrolled', 'in_progress', 'completed'] } })
    return false;
  },
  markResourceComplete: async (traineeId, itemId) => {
    // Phase 3: implement
    return { stub: true };
  },
};