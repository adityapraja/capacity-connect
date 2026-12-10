import { AppShell } from '@/layouts';
import { NotFoundPage } from '@/features/errors';

export default function GlobalNotFound() {
  return (
    <AppShell>
      <NotFoundPage />
    </AppShell>
  );
}
