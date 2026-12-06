import api from '../../services/api.js';

export const analyticsApi = {
  getOverview: () => api.get('/admin/analytics/overview').then(res => res.data),
  getEnrollments: params =>
    api.get('/admin/analytics/enrollments', { params }).then(res => res.data),
  getAssessments: params =>
    api.get('/admin/analytics/assessments', { params }).then(res => res.data),
  getParticipation: params =>
    api.get('/admin/analytics/participation', { params }).then(res => res.data),
  getFeedback: params => api.get('/admin/analytics/feedback', { params }).then(res => res.data),
  getCertifications: params =>
    api.get('/admin/analytics/certifications', { params }).then(res => res.data),
  exportReport: (type, params) =>
    api
      .get(`/admin/reports/${type}/export`, { params, responseType: 'blob' })
      .then(res => res.data),
};
