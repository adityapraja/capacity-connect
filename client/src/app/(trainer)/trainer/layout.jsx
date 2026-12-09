import { AppShell } from '@/layouts';
import RoleGuard from '@/features/auth/RoleGuard';

const TRAINER_ROLES = ['trainer'];

export default function TrainerGroupLayout({ children }) {
  return (
    <RoleGuard roles={TRAINER_ROLES}>
      <AppShell>{children}</AppShell>
    </RoleGuard>
  );
}
