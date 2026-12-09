'use client';

import Link from 'next/link';
import { GraduationCap } from 'lucide-react';
import { SkipLink } from '@/components/a11y';

const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'Capacity Connect';

function NextOrCallbackLink({ href, onNavigate, className, children, ...rest }) {
  if (onNavigate) {
    return (
      <a
        href={href}
        onClick={e => {
          e.preventDefault();
          onNavigate(href);
        }}
        className={className}
        {...rest}
      >
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className} {...rest}>
      {children}
    </Link>
  );
}

export function PublicLayout({
  children,
  currentPath = '/',
  onNavigate,
  renderLink,
  showAuthActions = true,
}) {
  const LinkComponent = renderLink || NextOrCallbackLink;

  const navLinks = [
    { label: 'Home', href: '/' },
    { label: 'Courses', href: '/courses' },
    { label: 'Verify Certificate', href: '/certificates/verify' },
    { label: 'Help', href: '/help' },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-surface-subtle text-ink">
      <SkipLink />

      <header className="sticky top-0 z-30 border-b border-surface-border bg-surface-subtle/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
          <LinkComponent
            href="/"
            onNavigate={onNavigate}
            className="order-1 flex shrink-0 items-center gap-2 whitespace-nowrap rounded-control text-base font-bold text-ink focus:outline-none focus:ring-2 focus:ring-primary-600 sm:gap-2.5 sm:text-lg"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary-700 text-[#f8f4ed] sm:h-9 sm:w-9">
              <GraduationCap className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
            </span>
            <span>{APP_NAME}</span>
          </LinkComponent>

          <nav
            aria-label="Public navigation"
            className="order-3 flex w-full min-w-0 items-center gap-3 overflow-x-auto border-t border-surface-border pt-2 md:order-2 md:w-auto md:gap-6 md:border-t-0 md:pt-0"
          >
            {navLinks.map(item => {
              const active =
                currentPath === item.href ||
                (item.href !== '/' && currentPath.startsWith(`${item.href}/`));
              return (
                <LinkComponent
                  key={item.href}
                  href={item.href}
                  onNavigate={onNavigate}
                  aria-current={active ? 'page' : undefined}
                  className={`whitespace-nowrap rounded-control px-2.5 py-1.5 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-primary-600 ${
                    active ? 'bg-primary-50 text-primary-700' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {item.label}
                </LinkComponent>
              );
            })}
          </nav>

          {showAuthActions && (
            <div className="order-2 flex shrink-0 items-center gap-2 md:order-3">
              <LinkComponent
                href="/login"
                onNavigate={onNavigate}
                className="whitespace-nowrap rounded-control px-3 py-2 text-sm font-medium text-ink-muted hover:bg-surface-muted hover:text-ink focus:outline-none focus:ring-2 focus:ring-primary-600"
              >
                Log in
              </LinkComponent>
              <LinkComponent
                href="/signup"
                onNavigate={onNavigate}
                className="cc-btn-primary whitespace-nowrap rounded-control px-3.5 py-2 text-sm font-medium text-[#f8f4ed] transition-colors focus:outline-none focus:ring-2 focus:ring-primary-600 focus:ring-offset-2"
              >
                Sign up
              </LinkComponent>
            </div>
          )}
        </div>
      </header>

      <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {children}
      </main>

      <footer className="border-t border-surface-border bg-surface/65 py-6 text-center text-xs text-ink-subtle backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {APP_NAME} — Digital Capacity Building and Learning Management Portal
        </div>
      </footer>
    </div>
  );
}

export default PublicLayout;
