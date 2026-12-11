import Link from 'next/link';
import { Lock } from 'lucide-react';
import { AppShell } from '@/layouts';
import { Button, Card, CardContent } from '@/components';

export default function UnauthorizedPage() {
  return (
    <AppShell>
      <section
        aria-labelledby="unauthorized-heading"
        className="flex min-h-[60vh] items-center justify-center px-4 py-12"
      >
        <Card className="w-full max-w-md text-center">
          <CardContent className="space-y-5 p-6 sm:p-8">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-warning-50 text-warning-700">
              <Lock className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-warning-700">
                401 — Sign in required
              </p>
              <h1 id="unauthorized-heading" className="text-2xl font-bold text-ink">
                Authentication required
              </h1>
              <p className="text-sm text-ink-muted">
                Please sign in with an active Capacity Connect account to continue.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
              <Link href="/login">
                <Button className="w-full sm:w-auto">Sign in</Button>
              </Link>
              <Link href="/courses">
                <Button variant="outline" className="w-full sm:w-auto">
                  Browse Courses
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </section>
    </AppShell>
  );
}
