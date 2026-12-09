'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Award,
  ChartColumn,
  Bell,
  BookOpen,
  ClipboardList,
  FolderOpen,
  GraduationCap,
  CircleHelp,
  Home,
  LayoutGrid,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Shield,
  User,
  Users,
  X,
} from 'lucide-react';
import { Badge } from '@/components';
import { SkipLink } from '@/components/a11y';
import { getNavItemsForRole } from './navConfig';

const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'Capacity Connect';

const ICON_MAP = {
  home: Home,
  book: BookOpen,
  graduation: GraduationCap,
  clipboard: ClipboardList,
  folder: FolderOpen,
  award: Award,
  user: User,
  bell: Bell,
  message: MessageSquare,
  barChart: ChartColumn,
  users: Users,
  grid: LayoutGrid,
  megaphone: Megaphone,
  shield: Shield,
  helpCircle: CircleHelp,
};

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

export function DashboardLayout({
  children,
  user = { name: 'User', role: 'trainee' },
  currentPath = '/',
  unreadNotifications = 0,
  onNavigate,
  onLogout,
  renderLink,
  headerActions,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const LinkComponent = renderLink || NextOrCallbackLink;
  const navItems = getNavItemsForRole(user?.role);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const handleKeyDown = e => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  const handleNavClick = href => {
    setMobileOpen(false);
    onNavigate?.(href);
  };

  const renderNavList = () => (
    <nav aria-label="Dashboard navigation" className="flex-1 space-y-1 px-3 py-4">
      {navItems.map(item => {
        const Icon = ICON_MAP[item.icon] || Home;
        const active = currentPath === item.href || currentPath.startsWith(`${item.href}/`);
        return (
          <LinkComponent
            key={item.href}
            href={item.href}
            onNavigate={onNavigate ? handleNavClick : undefined}
            onClick={() => setMobileOpen(false)}
            aria-current={active ? 'page' : undefined}
            className={`flex items-center gap-3 rounded-control px-3 py-2 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-primary-600 ${
              active
                ? 'bg-primary-50 text-primary-700'
                : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="flex-1 truncate">{item.label}</span>
            {item.icon === 'bell' && unreadNotifications > 0 && (
              <Badge variant="primary" aria-label={`${unreadNotifications} unread notifications`}>
                {unreadNotifications}
              </Badge>
            )}
          </LinkComponent>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-surface-subtle text-ink">
      <SkipLink />

      {/* Desktop sidebar */}
      <aside
        aria-label="Sidebar"
        className="hidden w-64 shrink-0 flex-col border-r border-surface-border bg-surface/85 backdrop-blur-md lg:flex"
      >
        <div className="flex h-16 items-center gap-2.5 border-b border-surface-border px-5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary-700 text-[#f8f4ed]">
            <GraduationCap className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="font-bold text-ink">{APP_NAME}</span>
        </div>
        {renderNavList()}
        <div className="border-t border-surface-border p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{user?.name || 'User'}</p>
              <Badge variant="neutral" className="mt-1 capitalize">
                {user?.role || 'trainee'}
              </Badge>
            </div>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                aria-label="Log out"
                className="rounded-control p-2 text-ink-muted hover:bg-surface-muted hover:text-ink focus:outline-none focus:ring-2 focus:ring-primary-600"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-ink/40"
            aria-hidden="true"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-50 flex w-72 max-w-[85vw] flex-col bg-surface shadow-modal">
            <div className="flex h-16 items-center justify-between border-b border-surface-border px-4">
              <span className="font-bold text-ink">{APP_NAME}</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
                className="rounded-control p-2 text-ink-muted hover:bg-surface-muted hover:text-ink focus:outline-none focus:ring-2 focus:ring-primary-600"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            {renderNavList()}
          </div>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-surface-border bg-surface-subtle/80 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
              className="rounded-control p-2 text-ink-muted hover:bg-surface-muted hover:text-ink focus:outline-none focus:ring-2 focus:ring-primary-600 lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <span className="text-sm font-medium capitalize text-ink-muted">
              {user?.role || 'trainee'} portal
            </span>
          </div>

          <div className="flex items-center gap-3">
            {headerActions}
            <LinkComponent
              href="/notifications"
              onNavigate={onNavigate ? handleNavClick : undefined}
              aria-label={`Notifications${unreadNotifications > 0 ? `, ${unreadNotifications} unread` : ''}`}
              className="relative rounded-control p-2 text-ink-muted hover:bg-surface-muted hover:text-ink focus:outline-none focus:ring-2 focus:ring-primary-600"
            >
              <Bell className="h-5 w-5" aria-hidden="true" />
              {unreadNotifications > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-danger-600" />
              )}
            </LinkComponent>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="hidden items-center gap-1.5 rounded-control px-3 py-1.5 text-sm font-medium text-ink-muted hover:bg-surface-muted hover:text-ink focus:outline-none focus:ring-2 focus:ring-primary-600 sm:inline-flex lg:hidden"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Log out</span>
              </button>
            )}
          </div>
        </header>

        <main id="main-content" className="flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}

export default DashboardLayout;
