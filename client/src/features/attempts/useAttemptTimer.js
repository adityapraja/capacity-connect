import { useState, useEffect, useRef, useCallback } from 'react';

export function useAttemptTimer(expiresAt) {
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [isExpired, setIsExpired] = useState(false);
  const intervalRef = useRef(null);

  const calculateRemaining = useCallback(() => {
    const now = new Date();
    const expires = new Date(expiresAt);
    const remaining = Math.max(0, Math.floor((expires - now) / 1000));
    return remaining;
  }, [expiresAt]);

  useEffect(() => {
    const updateTimer = () => {
      const remaining = calculateRemaining();
      setTimeRemaining(remaining);
      if (remaining <= 0) {
        setIsExpired(true);
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
      }
    };

    updateTimer();
    intervalRef.current = setInterval(updateTimer, 1000);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [calculateRemaining]);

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
