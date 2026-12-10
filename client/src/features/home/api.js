import api from '@/lib/apiClient';

export const homeApi = {
  getHome: () => api.get('/home').then(res => res.data),
};

export default homeApi;
