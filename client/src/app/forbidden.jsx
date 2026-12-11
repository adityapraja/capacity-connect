import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { AppShell } from '@/layouts';
import { Button, Card, CardContent } from '@/components';

export default function ForbiddenPage() {
  return (
    <AppShell>
      <section
        aria-labelledby="forbidden-heading"
        className="flex min-h-[60vh] items-center justify-center px-4 py-12"
      >
        <Card className="w-full max-w-md text-center">
          <CardContent className="space-y-5 p-6 sm:p-8">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger-50 text-danger-700">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-danger-700">
                403 — Access restricted
              </p>
              <h1 id="forbidden-heading" className="text-2xl font-bold text-ink">
                Permission denied
              </h1>
              <p className="text-sm text-ink-muted">
                Your current role does not have permission to view or modify this resource.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
              <Link href="/">
                <Button className="w-full sm:w-auto">Go to Home</Button>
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
