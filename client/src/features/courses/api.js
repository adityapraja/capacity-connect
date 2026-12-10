import api from '@/lib/apiClient';

export const coursesApi = {
  listPublic: params => api.get('/courses/public', { params }).then(res => res.data),
  getPublic: idOrSlug => api.get(`/courses/public/${idOrSlug}`).then(res => res.data),
  list: params => api.get('/courses', { params }).then(res => res.data),
  getById: id => api.get(`/courses/${id}`).then(res => res.data),
  create: payload => api.post('/courses', payload).then(res => res.data),
  update: (id, payload) => api.patch(`/courses/${id}`, payload).then(res => res.data),
  changeStatus: (id, status) =>
    api.patch(`/courses/${id}/status`, { status }).then(res => res.data),
  assignTrainers: (id, trainerIds) =>
    api.put(`/courses/${id}/trainers`, { trainerIds }).then(res => res.data),
  remove: id => api.delete(`/courses/${id}`).then(res => res.data),
  participants: (id, params) =>
    api.get(`/courses/${id}/participants`, { params }).then(res => res.data),
};

export default coursesApi;
