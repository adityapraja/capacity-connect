import api from '@/lib/apiClient';

export const certificatesApi = {
  listMine: (params = {}) => api.get('/certificates/me', { params }).then(res => res.data),
  get: certificateId => api.get(`/certificates/${certificateId}`).then(res => res.data),
  getDownloadUrl: certificateId =>
    api.get(`/certificates/${certificateId}/download`).then(res => res.data),
  verify: code => api.get(`/certificates/verify/${code}`).then(res => res.data),
  issue: enrollmentId => api.post('/certificates/issue', { enrollmentId }).then(res => res.data),
  revoke: (certificateId, reason) =>
    api.post(`/certificates/${certificateId}/revoke`, { reason }).then(res => res.data),
  exportResults: questionnaireId =>
    api
      .get(`/certificates/questionnaires/${questionnaireId}/export`, {
        responseType: 'blob',
      })
      .then(res => res.data),
  importQuestions: (questionnaireId, csv) =>
    api
      .post(`/certificates/questionnaires/${questionnaireId}/import`, { csv })
      .then(res => res.data),
};

export default certificatesApi;
