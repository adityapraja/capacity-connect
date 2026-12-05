import api from '../../services/api.js';

export const homeApi = {
  getHome: () => api.get('/home').then(res => res.data),
};
