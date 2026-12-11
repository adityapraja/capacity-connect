'use client';

import { useEffect } from 'react';
import './globals.css';
import { ServerErrorPage } from '@/features/errors';

export default function GlobalRootError({ error, retry, reset }) {
  useEffect(() => {
    console.error('Unhandled root error:', error);
  }, [error]);

  return (
    <html lang="en">
      <body className="bg-surface-subtle font-sans text-ink antialiased">
        <ServerErrorPage onRetry={() => (retry || reset)?.()} />
      </body>
    </html>
  );
}
