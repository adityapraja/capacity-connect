import { AppShell } from '@/layouts';
import RoleGuard from '@/features/auth/RoleGuard';

const ALL_PORTAL_ROLES = ['trainee', 'trainer', 'admin'];

export default function PortalGroupLayout({ children }) {
  return (
    <RoleGuard roles={ALL_PORTAL_ROLES}>
      <AppShell>{children}</AppShell>
    </RoleGuard>
  );
}
