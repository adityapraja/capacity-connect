'use client';

import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';
import { LoaderCircle } from 'lucide-react';

function NavPendingIndicator() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <LoaderCircle
      className="ml-1 inline-block h-3.5 w-3.5 shrink-0 animate-spin opacity-75"
      aria-label="Loading page"
    />
  );
}

/**
 * Navigation link with automatic pathname active state and Next.js 16 link transition indicator.
 */
export function NavLink({
  href,
  children,
  onNavigate,
  isActive,
  exact = false,
  showPending = true,
  className = '',
  activeClassName = '',
  inactiveClassName = '',
  'aria-current': ariaCurrentProp,
  ...rest
}) {
  const pathname = usePathname() || '/';
  const computedActive =
    typeof isActive === 'boolean'
      ? isActive
      : exact
        ? pathname === href
        : pathname === href || (href !== '/' && pathname.startsWith(`${href}/`));

  const resolvedClass = [className, computedActive ? activeClassName : inactiveClassName]
    .filter(Boolean)
    .join(' ');
  const ariaCurrent = ariaCurrentProp ?? (computedActive ? 'page' : undefined);

  if (onNavigate) {
    return (
      <a
        href={href}
        onClick={e => {
          e.preventDefault();
          onNavigate(href);
        }}
        aria-current={ariaCurrent}
        className={resolvedClass}
        {...rest}
      >
        {children}
      </a>
    );
  }

  return (
    <Link href={href} aria-current={ariaCurrent} className={resolvedClass} {...rest}>
      {children}
      {showPending && <NavPendingIndicator />}
    </Link>
  );
}

export default NavLink;
