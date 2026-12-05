import api from '../../services/api.js';

export const auditApi = {
  list: params => api.get('/admin/audit-logs', { params }).then(res => res.data),
};
