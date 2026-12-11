'use client';

import Form from 'next/form';
import Link from 'next/link';
import { useSelector } from 'react-redux';
import { Compass, Home, Search } from 'lucide-react';
import { Button, Card, CardContent, Input, SubmitButton } from '@/components';
import { selectAuth } from '@/store/authSlice';

export function NotFoundPage() {
  const { isAuthenticated, user } = useSelector(selectAuth);
  const dashboardHref = isAuthenticated && user?.role ? `/${user.role}/dashboard` : '/';

  return (
    <section
      aria-labelledby="not-found-heading"
      className="flex min-h-[65vh] items-center justify-center px-4 py-12"
    >
      <Card className="w-full max-w-lg text-center">
        <CardContent className="space-y-6 p-6 sm:p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary-50 text-primary-700">
            <Compass className="h-7 w-7" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <p className="text-sm font-semibold uppercase tracking-wider text-primary-700">
              404 — Page Not Found
            </p>
            <h1 id="not-found-heading" className="text-2xl font-bold text-ink sm:text-3xl">
              We couldn&apos;t find that page
            </h1>
            <p className="text-sm text-ink-muted">
              The link may be broken or the page may have moved. Try searching our course catalog or
              heading back to your home screen.
            </p>
          </div>

          <Form action="/courses" className="flex flex-col gap-2 sm:flex-row">
            <Input
              name="q"
              aria-label="Search courses"
              placeholder="Search courses (e.g., Leadership, Python)..."
              containerClassName="flex-1 text-left"
            />
            <SubmitButton
              variant="outline"
              leftIcon={<Search className="h-4 w-4" />}
              className="min-h-[44px] w-full sm:w-auto"
            >
              Search Courses
            </SubmitButton>
          </Form>

          <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:justify-center">
            <Link href={dashboardHref} className="w-full sm:w-auto">
              <Button
                leftIcon={<Home className="h-4 w-4" />}
                className="min-h-[44px] w-full sm:w-auto"
              >
                {isAuthenticated ? 'Back to Dashboard' : 'Go to Home'}
              </Button>
            </Link>
            <Link href="/courses" className="w-full sm:w-auto">
              <Button variant="outline" className="min-h-[44px] w-full sm:w-auto">
                Browse Catalog
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}

export default NotFoundPage;
