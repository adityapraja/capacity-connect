import api from '../../services/api.js';

export const notificationsApi = {
  list: params => api.get('/notifications', { params }).then(res => res.data),
  markRead: id => api.patch(`/notifications/${id}/read`).then(res => res.data),
  markAllRead: () => api.patch('/notifications/read-all').then(res => res.data),
};
