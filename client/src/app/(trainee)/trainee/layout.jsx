import { AppShell } from '@/layouts';
import RoleGuard from '@/features/auth/RoleGuard';

const TRAINEE_ROLES = ['trainee'];

export default function TraineeGroupLayout({ children }) {
  return (
    <RoleGuard roles={TRAINEE_ROLES}>
      <AppShell>{children}</AppShell>
    </RoleGuard>
  );
}
