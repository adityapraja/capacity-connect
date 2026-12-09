'use client';

import { usePathname } from 'next/navigation';
import PublicLayout from './PublicLayout';

export function AuthLayout({ children }) {
  const pathname = usePathname() || '/login';
  return (
    <PublicLayout currentPath={pathname}>
      <div className="mx-auto flex min-h-[70vh] max-w-md items-center justify-center">
        <div className="w-full">{children}</div>
      </div>
    </PublicLayout>
  );
}

export default AuthLayout;
