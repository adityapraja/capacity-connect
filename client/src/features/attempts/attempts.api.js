import api from '../../services/api.js';

export const attemptsApi = {
  start: questionnaireId => api.post(`/questionnaires/${questionnaireId}/attempts`),
  autosave: (attemptId, answers) => api.patch(`/attempts/${attemptId}/answers`, { answers }),
  submit: attemptId => api.post(`/attempts/${attemptId}/submit`),
  get: attemptId => api.get(`/attempts/${attemptId}`),
  listMy: (params = {}) => api.get('/attempts/me', { params }),
  listQuestionnaireAttempts: (questionnaireId, params = {}) =>
    api.get(`/questionnaires/${questionnaireId}/attempts`, { params }),
};

export default attemptsApi;
