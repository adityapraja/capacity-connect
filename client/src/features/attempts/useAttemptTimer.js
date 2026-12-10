'use client';

import { useState, useEffect, useRef, useCallback } from 'react';

export function useAttemptTimer(expiresAt) {
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [isExpired, setIsExpired] = useState(false);
  const intervalRef = useRef(null);

  const calculateRemaining = useCallback(() => {
    if (!expiresAt) return null;
    const now = Date.now();
    const expires = new Date(expiresAt).getTime();
    if (Number.isNaN(expires)) return null;
    return Math.max(0, Math.floor((expires - now) / 1000));
  }, [expiresAt]);

  useEffect(() => {
    if (!expiresAt) {
      setTimeRemaining(0);
      setIsExpired(false);
      return undefined;
    }

    const updateTimer = () => {
      const remaining = calculateRemaining();
      if (remaining === null) return;
      setTimeRemaining(remaining);
      if (remaining <= 0) {
        setIsExpired(true);
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
      } else {
        setIsExpired(false);
      }
    };

    updateTimer();
    intervalRef.current = setInterval(updateTimer, 1000);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [expiresAt, calculateRemaining]);

  const formatTime = useCallback(seconds => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }, []);

  return {
    timeRemaining,
    isExpired,
    formattedTime: formatTime(timeRemaining),
  };
}

export default useAttemptTimer;
