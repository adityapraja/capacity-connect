import api from '../../services/api.js';

export const libraryApi = {
  list: params => api.get('/library-items', { params }).then(res => res.data),
  mine: params => api.get('/library-items/mine', { params }).then(res => res.data),
  getById: id => api.get(`/library-items/${id}`).then(res => res.data),
  create: payload => api.post('/library-items', payload).then(res => res.data),
  update: (id, payload) => api.patch(`/library-items/${id}`, payload).then(res => res.data),
  remove: id => api.delete(`/library-items/${id}`).then(res => res.data),
  download: id => api.get(`/library-items/${id}/download`).then(res => res.data),
  complete: id => api.post(`/library-items/${id}/complete`).then(res => res.data),
};
