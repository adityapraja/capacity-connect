import api from '../../services/api.js';

export const announcementsApi = {
  list: params => api.get('/announcements', { params }).then(res => res.data),
  getById: id => api.get(`/announcements/${id}`).then(res => res.data),
  create: payload => api.post('/announcements', payload).then(res => res.data),
  update: (id, payload) => api.patch(`/announcements/${id}`, payload).then(res => res.data),
  remove: id => api.delete(`/announcements/${id}`).then(res => res.data),
};
