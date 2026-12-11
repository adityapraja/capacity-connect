import '@testing-library/jest-dom';
import { configure } from '@testing-library/react';
import React from 'react';
import { vi } from 'vitest';

configure({ asyncUtilTimeout: 3000 });

export const mockRouter = {
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
  refresh: vi.fn(),
  prefetch: vi.fn(),
};

const emptySearchParams = new URLSearchParams();
const emptyParams = {};

export const mockUsePathname = vi.fn(() => '/');
export const mockUseSearchParams = vi.fn(() => emptySearchParams);
export const mockUseParams = vi.fn(() => emptyParams);
export const mockUseLinkStatus = vi.fn(() => ({ pending: false }));

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => mockUsePathname(),
  useSearchParams: () => mockUseSearchParams(),
  useParams: () => mockUseParams(),
  redirect: vi.fn(),
  notFound: vi.fn(),
  unauthorized: vi.fn(),
  forbidden: vi.fn(),
}));

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }) => {
    const resolved = typeof href === 'object' ? href?.pathname || '/' : href;
    return React.createElement('a', { href: resolved, ...props }, children);
  },
  useLinkStatus: () => mockUseLinkStatus(),
}));

vi.mock('next/form', () => ({
  default: ({ action, onSubmit, children, ...props }) =>
    React.createElement(
      'form',
      {
        action: typeof action === 'string' ? action : undefined,
        onSubmit: e => {
          onSubmit?.(e);
          if (!e.defaultPrevented && typeof action === 'string') {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const params = new URLSearchParams();
            for (const [k, v] of fd.entries()) {
              const trimmed = String(v).trim();
              if (trimmed) params.set(k, trimmed);
            }
            const qs = params.toString();
            mockRouter.push(qs ? `${action}?${qs}` : action);
          }
        },
        ...props,
      },
      children
    ),
}));

vi.mock('next/image', () => ({
  default: ({ src, alt, fill: _fill, priority: _priority, unoptimized: _unoptimized, ...props }) =>
    React.createElement('img', {
      src: typeof src === 'string' ? src : src?.src || '',
      alt: alt || '',
      ...props,
    }),
}));

if (typeof window !== 'undefined' && !window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation(query => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

if (
  typeof Blob !== 'undefined' &&
  typeof Blob.prototype.stream !== 'function' &&
  typeof ReadableStream !== 'undefined'
) {
  Blob.prototype.stream = function stream() {
    return new ReadableStream({
      start: async controller => {
        try {
          const buffer = await this.arrayBuffer();
          controller.enqueue(new Uint8Array(buffer));
          controller.close();
        } catch (err) {
          controller.error(err);
        }
      },
    });
  };
}
