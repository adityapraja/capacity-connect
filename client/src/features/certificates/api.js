import api from '../../services/api.js';

export const certificatesApi = {
  /**
   * GET /api/v1/certificates/me
   * List current user's certificates
   */
  listMine: (params = {}) => api.get('/certificates/me', { params }).then(res => res.data),

  /**
   * GET /api/v1/certificates/:id
   * Get certificate details
   */
  get: certificateId => api.get(`/certificates/${certificateId}`).then(res => res.data),

  /**
   * GET /api/v1/certificates/:id/download
   * Get signed download URL for certificate PDF
   */
  getDownloadUrl: certificateId =>
    api.get(`/certificates/${certificateId}/download`).then(res => res.data),

  /**
   * GET /api/v1/certificates/verify/:code
   * Public endpoint to verify a certificate by verification code
   */
  verify: code => api.get(`/certificates/verify/${code}`).then(res => res.data),

  /**
   * POST /api/v1/certificates/issue
   * Issue a certificate for a completed enrollment (admin/trainer)
   */
  issue: enrollmentId => api.post('/certificates/issue', { enrollmentId }).then(res => res.data),

  /**
   * POST /api/v1/certificates/:id/revoke
   * Revoke a certificate (admin only)
   */
  revoke: (certificateId, reason) =>
    api.post(`/certificates/${certificateId}/revoke`, { reason }).then(res => res.data),

  /**
   * GET /api/v1/certificates/questionnaires/:id/export
   * Export questionnaire results as CSV
   */
  exportResults: questionnaireId =>
    api
      .get(`/certificates/questionnaires/${questionnaireId}/export`, {
        responseType: 'blob',
      })
      .then(res => res.data),

  /**
   * POST /api/v1/certificates/questionnaires/:id/import
   * Import questions from CSV for a questionnaire
   */
  importQuestions: (questionnaireId, csv) =>
    api
      .post(`/certificates/questionnaires/${questionnaireId}/import`, { csv })
      .then(res => res.data),
};

export default certificatesApi;
