import axios from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api, { getCsrfTokenFromCookie, requestTokenRefresh } from '@/lib/apiClient';
import { store } from '@/store';
import { clearAuth, setAuth } from '@/store/authSlice';

const defaultAdapter = api.defaults.adapter;

describe('apiClient single-flight refresh & CSRF', () => {
  beforeEach(() => {
    store.dispatch(clearAuth());
    document.cookie = 'cc_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
  });

  afterEach(() => {
    api.defaults.adapter = defaultAdapter;
    vi.restoreAllMocks();
  });

  it('extracts cc_csrf cookie value cleanly', () => {
    document.cookie = 'cc_csrf=csrf-abc-123; path=/';
    expect(getCsrfTokenFromCookie()).toBe('csrf-abc-123');
  });

  it('deduplicates concurrent refresh calls into a single /auth/refresh request', async () => {
    document.cookie = 'cc_csrf=csrf-xyz; path=/';
    let resolvePost;
    const postSpy = vi.spyOn(axios, 'post').mockImplementation(
      () =>
        new Promise(resolve => {
          resolvePost = resolve;
        })
    );

    const p1 = requestTokenRefresh();
    const p2 = requestTokenRefresh();
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(postSpy).toHaveBeenCalledWith(
      '/api/v1/auth/refresh',
      {},
      expect.objectContaining({
        withCredentials: true,
        headers: { 'X-CSRF-Token': 'csrf-xyz' },
      })
    );

    resolvePost({
      data: {
        success: true,
        data: { accessToken: 'new-token', expiresIn: 900, user: { id: 'u1', role: 'trainee' } },
      },
    });
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1.data.accessToken).toBe('new-token');
    expect(r2.data.accessToken).toBe('new-token');
  });

  it('retries failed TOKEN_EXPIRED request once and clears auth if refresh fails', async () => {
    store.dispatch(
      setAuth({ accessToken: 'expired-token', expiresIn: 900, user: { id: 'u1', role: 'trainee' } })
    );
    document.cookie = 'cc_csrf=csrf-token; path=/';

    vi.spyOn(axios, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        data: { accessToken: 'fresh-token', expiresIn: 900, user: { id: 'u1', role: 'trainee' } },
      },
    });

    const adapterMock = vi
      .fn()
      .mockImplementationOnce(cfg =>
        Promise.reject({
          config: cfg,
          response: { status: 401, data: { error: { code: 'TOKEN_EXPIRED' } } },
        })
      )
      .mockImplementationOnce(cfg =>
        Promise.resolve({
          status: 200,
          data: { success: true, data: { id: 'u1' } },
          headers: {},
          config: cfg,
        })
      );
    api.defaults.adapter = adapterMock;

    const res = await api.get('/auth/me');
    expect(res.data.data.id).toBe('u1');
    expect(adapterMock).toHaveBeenCalledTimes(2);
    expect(store.getState().auth.accessToken).toBe('fresh-token');

    // Now test refresh failure -> clearAuth({ expired: true })
    vi.spyOn(axios, 'post').mockRejectedValueOnce(new Error('refresh rejected'));
    api.defaults.adapter = vi.fn().mockImplementationOnce(cfg =>
      Promise.reject({
        config: cfg,
        response: { status: 401, data: { error: { code: 'TOKEN_EXPIRED' } } },
      })
    );

    await expect(api.get('/auth/me')).rejects.toThrow('refresh rejected');
    expect(store.getState().auth.isAuthenticated).toBe(false);
    expect(store.getState().auth.sessionExpired).toBe(true);
  });
});
