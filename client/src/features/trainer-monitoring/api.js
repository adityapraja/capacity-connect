import api from '../../services/api.js';

export const trainerMonitoringApi = {
  /**
   * Get trainer dashboard summary
   * GET /api/v1/trainer/dashboard/summary
   */
  getDashboardSummary: () => api.get('/trainer/dashboard/summary').then(res => res.data),

  /**
   * Get participation data for a questionnaire
   * GET /api/v1/trainer/questionnaires/:id/participation
   */
  getParticipation: (questionnaireId, params = {}) =>
    api
      .get(`/trainer/questionnaires/${questionnaireId}/participation`, { params })
      .then(res => res.data),

  /**
   * Get performance analytics for a questionnaire
   * GET /api/v1/trainer/questionnaires/:id/performance
   */
  getPerformance: questionnaireId =>
    api.get(`/trainer/questionnaires/${questionnaireId}/performance`).then(res => res.data),

  /**
   * Get paginated trainee results for a questionnaire
   * GET /api/v1/trainer/questionnaires/:id/trainee-results
   */
  getTraineeResults: (questionnaireId, params = {}) =>
    api
      .get(`/trainer/questionnaires/${questionnaireId}/trainee-results`, { params })
      .then(res => res.data),

  /**
   * Export questionnaire results as CSV
   * GET /api/v1/trainer/questionnaires/:id/export
   */
  exportResults: questionnaireId =>
    api
      .get(`/trainer/questionnaires/${questionnaireId}/export`, {
        responseType: 'blob',
      })
      .then(res => res.data),
};

export default trainerMonitoringApi;
