import api from '../../services/api.js';

export const profileApi = {
  getMe: () => api.get('/profiles/me').then(res => res.data),
  replaceMe: payload => api.put('/profiles/me', payload).then(res => res.data),
  uploadAvatar: file => {
    const formData = new FormData();
    formData.append('avatar', file);
    return api
      .patch('/profiles/me/avatar', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then(res => res.data);
  },
  addItem: (section, payload) => api.post(`/profiles/me/${section}`, payload).then(res => res.data),
  updateItem: (section, itemId, payload) =>
    api.patch(`/profiles/me/${section}/${itemId}`, payload).then(res => res.data),
  removeItem: (section, itemId) =>
    api.delete(`/profiles/me/${section}/${itemId}`).then(res => res.data),
  getPublicProfile: userId => api.get(`/profiles/${userId}`).then(res => res.data),
};
