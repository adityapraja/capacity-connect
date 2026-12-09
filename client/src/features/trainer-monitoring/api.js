import { api } from '@/lib/apiClient';

export const trainerMonitoringApi = {
  getDashboardSummary: () => api.get('/trainer/dashboard/summary').then(res => res.data),
  getParticipation: (questionnaireId, params = {}) =>
    api
      .get(`/trainer/questionnaires/${questionnaireId}/participation`, { params })
      .then(res => res.data),
  getPerformance: questionnaireId =>
    api.get(`/trainer/questionnaires/${questionnaireId}/performance`).then(res => res.data),
  getTraineeResults: (questionnaireId, params = {}) =>
    api
      .get(`/trainer/questionnaires/${questionnaireId}/trainee-results`, { params })
      .then(res => res.data),
  exportResults: questionnaireId =>
    api
      .get(`/trainer/questionnaires/${questionnaireId}/export`, {
        responseType: 'blob',
      })
      .then(res => res.data),
};

export default trainerMonitoringApi;
