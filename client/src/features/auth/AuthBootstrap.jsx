'use client';

import { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { authApi } from '@/features/auth/api';
import { finishBootstrap, setAuth, startBootstrap } from '@/store/authSlice';

let mswReadyPromise = null;

function ensureMswStarted() {
  if (
    typeof window === 'undefined' ||
    process.env.NODE_ENV === 'production' ||
    process.env.NEXT_PUBLIC_ENABLE_MSW !== 'true'
  ) {
    return Promise.resolve();
  }
  if (!mswReadyPromise) {
    mswReadyPromise = import('@/mocks/browser')
      .then(({ worker }) => worker.start({ onUnhandledRequest: 'bypass' }))
      .catch(err => {
        console.warn('MSW startup skipped:', err);
      });
  }
  return mswReadyPromise;
}

export default function AuthBootstrap({ children }) {
  const dispatch = useDispatch();

  useEffect(() => {
    let cancelled = false;

    async function restoreSession() {
      dispatch(startBootstrap());
      try {
        await ensureMswStarted();
        const res = await authApi.refresh();
        if (!cancelled && res?.data?.accessToken) {
          let user = res.data.user;
          dispatch(setAuth({ ...res.data, user }));
          if (!user) {
            const meRes = await authApi.me().catch(() => null);
            if (!cancelled && meRes?.data) {
              dispatch(setAuth({ ...res.data, user: meRes.data }));
            }
          }
          return;
        }
      } catch {
        // No active refresh cookie; remain signed out.
      }
      if (!cancelled) {
        dispatch(finishBootstrap());
      }
    }

    restoreSession();
    return () => {
      cancelled = true;
    };
  }, [dispatch]);

  return children;
}
