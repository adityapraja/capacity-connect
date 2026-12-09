import api from '../../services/api.js';

export const enrollmentsApi = {
  enroll: courseId => api.post(`/courses/${courseId}/enrollments`),
  drop: courseId => api.delete(`/courses/${courseId}/enrollments/me`),
  getMyEnrollments: (params = {}) => api.get('/enrollments/me', { params }),
  updateProgress: (enrollmentId, data) => api.patch(`/enrollments/${enrollmentId}/progress`, data),
  getParticipants: (courseId, params = {}) =>
    api.get(`/courses/${courseId}/participants`, { params }),
  getAllAdmin: (params = {}) => api.get('/enrollments', { params }),
};

export default enrollmentsApi;
