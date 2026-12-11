'use client';

import { useEffect } from 'react';
import { ServerErrorPage } from '@/features/errors';

export default function CoursesError({ error, retry, reset }) {
  useEffect(() => {
    console.error('Course catalog route error:', error);
  }, [error]);

  return <ServerErrorPage onRetry={() => (retry || reset)?.()} />;
}
