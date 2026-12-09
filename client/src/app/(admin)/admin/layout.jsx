import { AppShell } from '@/layouts';
import RoleGuard from '@/features/auth/RoleGuard';

const ADMIN_ROLES = ['admin'];

export default function AdminGroupLayout({ children }) {
  return (
    <RoleGuard roles={ADMIN_ROLES}>
      <AppShell>{children}</AppShell>
    </RoleGuard>
  );
}
