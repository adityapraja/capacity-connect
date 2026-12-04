import api from '../../services/api.js';

export const adminUsersApi = {
  list: params => api.get('/admin/users', { params }).then(res => res.data),
  listPending: params => api.get('/admin/users/pending', { params }).then(res => res.data),
  getById: id => api.get(`/admin/users/${id}`).then(res => res.data),
  approve: (id, payload = {}) =>
    api.patch(`/admin/users/${id}/approve`, payload).then(res => res.data),
  reject: (id, payload = {}) =>
    api.patch(`/admin/users/${id}/reject`, payload).then(res => res.data),
  changeRole: (id, role) => api.patch(`/admin/users/${id}/role`, { role }).then(res => res.data),
  changeStatus: (id, status) =>
    api.patch(`/admin/users/${id}/status`, { status }).then(res => res.data),
  bulkApprove: ids => api.post('/admin/users/bulk-approve', { ids }).then(res => res.data),
  remove: id => api.delete(`/admin/users/${id}`).then(res => res.data),
};
