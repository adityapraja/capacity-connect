import api from '@/lib/apiClient';

export const competencyApi = {
  list: params => api.get('/competency', { params }).then(res => res.data),
  declare: payload => api.post('/competency', payload).then(res => res.data),
  update: (id, payload) => api.patch(`/competency/${id}`, payload).then(res => res.data),
  verify: (id, payload) => api.patch(`/competency/${id}/verify`, payload).then(res => res.data),
  remove: id => api.delete(`/competency/${id}`).then(res => res.data),
  match: params => api.get('/competency/match', { params }).then(res => res.data),
  matrix: params => api.get('/competency/matrix', { params }).then(res => res.data),
  recommendations: params =>
    api.get('/competency/recommendations', { params }).then(res => res.data),
};

export default competencyApi;
