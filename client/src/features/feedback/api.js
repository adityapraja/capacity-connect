import api from '../../services/api.js';

export const feedbackApi = {
  list: params => api.get('/feedback', { params }).then(res => res.data),
  summary: params => api.get('/feedback/summary', { params }).then(res => res.data),
  create: payload => api.post('/feedback', payload).then(res => res.data),
  update: (id, payload) => api.patch(`/feedback/${id}`, payload).then(res => res.data),
  remove: id => api.delete(`/feedback/${id}`).then(res => res.data),
};

export default feedbackApi;
