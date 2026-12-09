import api from '@/lib/apiClient';

export const subjectsApi = {
  list: params => api.get('/subjects', { params }).then(res => res.data),
  create: payload => api.post('/subjects', payload).then(res => res.data),
  update: (id, payload) => api.patch(`/subjects/${id}`, payload).then(res => res.data),
  deactivate: id => api.delete(`/subjects/${id}`).then(res => res.data),
};

export default subjectsApi;
