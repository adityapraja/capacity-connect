import api, { requestTokenRefresh } from '../../services/api.js';

export const authApi = {
  register: payload => api.post('/auth/register', payload).then(res => res.data),
  login: payload => api.post('/auth/login', payload).then(res => res.data),
  refresh: () => requestTokenRefresh(),
  logout: () => api.post('/auth/logout').then(res => res.data),
  me: () => api.get('/auth/me').then(res => res.data),
  forgotPassword: payload => api.post('/auth/forgot-password', payload).then(res => res.data),
  resetPassword: payload => api.post('/auth/reset-password', payload).then(res => res.data),
  changePassword: payload => api.patch('/auth/change-password', payload).then(res => res.data),
  verifyEmail: payload => api.post('/auth/verify-email', payload).then(res => res.data),
  resendVerification: () => api.post('/auth/resend-verification').then(res => res.data),
};

export function getDashboardPathForRole(role) {
  if (role === 'admin') return '/admin/dashboard';
  if (role === 'trainer') return '/trainer/dashboard';
  return '/trainee/dashboard';
}
