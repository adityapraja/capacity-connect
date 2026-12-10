import api from '@/lib/apiClient';

export const questionnairesApi = {
  list: (params = {}) => api.get('/questionnaires', { params }),
  create: data => api.post('/questionnaires', data),
  getById: id => api.get(`/questionnaires/${id}`),
  update: (id, data) => api.patch(`/questionnaires/${id}`, data),
  updateStatus: (id, status) => api.patch(`/questionnaires/${id}/status`, { status }),
  duplicate: id => api.post(`/questionnaires/${id}/duplicate`),
  delete: id => api.delete(`/questionnaires/${id}`),
  getQuestions: id => api.get(`/questionnaires/${id}/questions`),
};

export const questionsApi = {
  create: (questionnaireId, data) => api.post(`/questionnaires/${questionnaireId}/questions`, data),
  update: (questionnaireId, questionId, data) =>
    api.patch(`/questionnaires/${questionnaireId}/questions/${questionId}`, data),
  delete: (questionnaireId, questionId) =>
    api.delete(`/questionnaires/${questionnaireId}/questions/${questionId}`),
  reorder: (questionnaireId, order) =>
    api.patch(`/questionnaires/${questionnaireId}/questions/reorder`, { order }),
  import: (questionnaireId, csv) =>
    api.post(`/questionnaires/${questionnaireId}/questions/import`, { csv }),
};

const apiExports = { questionnairesApi, questionsApi };
export default apiExports;
