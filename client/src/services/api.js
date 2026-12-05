import axios from 'axios';
import { store } from '../app/store.js';
import { setAuth, clearAuth } from '../features/auth/authSlice.js';

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

const api = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

export function getCsrfTokenFromCookie() {
  if (typeof document === 'undefined' || !document.cookie) return '';
  const match = document.cookie.split('; ').find(entry => entry.startsWith('cc_csrf='));
  return match ? decodeURIComponent(match.split('=')[1] || '') : '';
}

let refreshPromise = null;

export function requestTokenRefresh() {
  if (!refreshPromise) {
    const csrfToken = getCsrfTokenFromCookie();
    refreshPromise = axios
      .post(
        `${BASE_URL}/auth/refresh`,
        {},
        {
          withCredentials: true,
          headers: csrfToken ? { 'X-CSRF-Token': csrfToken } : {},
        }
      )
      .then(res => res.data)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.request.use(config => {
  const { accessToken } = store.getState().auth;
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use(
  response => response,
  async error => {
    const originalRequest = error.config;
    if (
      error.response?.status === 401 &&
      error.response?.data?.error?.code === 'TOKEN_EXPIRED' &&
      !originalRequest._retry
    ) {
      originalRequest._retry = true;
      try {
        const data = await requestTokenRefresh();
        const { accessToken, expiresIn, user } = data.data;
        store.dispatch(setAuth({ accessToken, user, expiresIn }));
        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        return api(originalRequest);
      } catch (err) {
        store.dispatch(clearAuth({ expired: true }));
        return Promise.reject(err);
      }
    }
    return Promise.reject(error);
  }
);

export default api;
