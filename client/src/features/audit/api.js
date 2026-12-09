import api from '@/lib/apiClient';

export const auditApi = {
  list: params => api.get('/admin/audit-logs', { params }).then(res => res.data),
};
