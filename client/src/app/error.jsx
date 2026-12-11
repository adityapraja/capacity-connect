'use client';

import { useEffect } from 'react';
import { AppShell } from '@/layouts';
import { ServerErrorPage } from '@/features/errors';

export default function GlobalError({ error, retry, reset }) {
  useEffect(() => {
    console.error('Unhandled route error:', error);
  }, [error]);

  return (
    <AppShell>
      <ServerErrorPage onRetry={() => (retry || reset)?.()} />
    </AppShell>
  );
}
