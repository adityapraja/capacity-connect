import api from '../../services/api.js';

export const libraryApi = {
  list: params => api.get('/library-items', { params }).then(res => res.data),
  create: payload => api.post('/library-items', payload).then(res => res.data),
};
