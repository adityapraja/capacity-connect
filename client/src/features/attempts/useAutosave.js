'use client';

import { useRef, useCallback, useEffect } from 'react';

export function useAutosave(saveFn, deps = [], interval = 30000) {
  const pendingRef = useRef(null);
  const timeoutRef = useRef(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  // Memoize deps to avoid spread in dependency array
  const depsRef = useRef(deps);
  depsRef.current = deps;

  const save = useCallback(
    async data => {
      if (!isMountedRef.current) return;

      pendingRef.current = data;

      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }

      timeoutRef.current = setTimeout(async () => {
        if (!isMountedRef.current) return;
        try {
          await saveFn(pendingRef.current);
        } catch (err) {
          console.error('Autosave failed:', err);
        }
      }, interval);
    },
    [saveFn, interval]
  );

  const flush = useCallback(async () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (pendingRef.current && isMountedRef.current) {
      try {
        await saveFn(pendingRef.current);
      } catch (err) {
        console.error('Autosave flush failed:', err);
      }
    }
  }, [saveFn]);

  return { save, flush };
}

export default useAutosave;
