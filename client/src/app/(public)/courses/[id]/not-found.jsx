import Link from 'next/link';
import { BookOpen } from 'lucide-react';
import { Button, Card, CardContent } from '@/components';

export default function CourseNotFound() {
  return (
    <section
      aria-labelledby="course-not-found-heading"
      className="flex min-h-[55vh] items-center justify-center px-4 py-12"
    >
      <Card className="w-full max-w-md text-center">
        <CardContent className="space-y-5 p-6 sm:p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary-50 text-primary-700">
            <BookOpen className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary-700">
              404 — Course Not Found
            </p>
            <h1 id="course-not-found-heading" className="text-2xl font-bold text-ink">
              This course is unavailable
            </h1>
            <p className="text-sm text-ink-muted">
              The course may have been unpublished, archived, or moved.
            </p>
          </div>
          <div className="flex justify-center">
            <Link href="/courses">
              <Button>Back to Course Catalog</Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
