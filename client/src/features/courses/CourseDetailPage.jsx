import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Award, Calendar, Clock, Users } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  SkeletonCard,
} from '../../components/index.js';
import { coursesApi } from './api.js';

function formatDate(iso) {
  if (!iso) return 'Not scheduled';
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function CourseDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const catalogPath = location.pathname.startsWith('/trainee/') ? '/trainee/courses' : '/courses';

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['courses', 'detail', id],
    queryFn: () => coursesApi.getById(id),
    enabled: Boolean(id),
    retry: false,
  });

  const course = data?.data;

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (error) {
    const status = error?.response?.status;
    if (status === 401) {
      return (
        <div className="mx-auto max-w-2xl py-6">
          <EmptyState
            title="Sign in to view this course"
            description="Course syllabus details require an approved portal session."
            action={
              <Link
                to="/login"
                className="inline-flex h-10 items-center rounded-control bg-primary-700 px-4 text-sm font-medium text-white hover:bg-primary-800"
              >
                Sign in
              </Link>
            }
          />
        </div>
      );
    }

    return (
      <div className="mx-auto max-w-2xl py-6">
        <EmptyState
          title={status === 404 ? 'Course not found' : 'Unable to load course'}
          description={
            error?.response?.data?.error?.message ||
            'The course may have been archived or is unavailable.'
          }
          action={
            <div className="flex items-center gap-2">
              <Link
                to={catalogPath}
                className="inline-flex h-10 items-center rounded-control border border-surface-border bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-subtle"
              >
                Back to catalog
              </Link>
              <Button size="sm" onClick={() => refetch()}>
                Retry
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  if (!course) return null;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link
        to={catalogPath}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to course catalog</span>
      </Link>

      <Card>
        <CardContent className="space-y-5 p-6">
          <div className="flex flex-wrap items-center gap-2">
            {course.subject && (
              <Badge variant="primary">
                {course.subject.name}
                {course.subject.code ? ` · ${course.subject.code}` : ''}
              </Badge>
            )}
            <Badge variant="neutral" className="capitalize">
              {course.level || 'beginner'}
            </Badge>
            <Badge
              variant={course.status === 'published' ? 'success' : 'warning'}
              dot
              className="capitalize"
            >
              {course.status}
            </Badge>
          </div>

          <div>
            <h1 className="text-2xl font-bold text-ink sm:text-3xl">{course.title}</h1>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-muted sm:text-base">
              {course.description}
            </p>
          </div>

          {Array.isArray(course.tags) && course.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {course.tags.map(tag => (
                <Badge key={tag} variant="neutral">
                  {tag}
                </Badge>
              ))}
            </div>
          )}

          <dl className="grid grid-cols-1 gap-4 border-t border-surface-border pt-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-start gap-3">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" aria-hidden="true" />
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-subtle">
                  Schedule
                </dt>
                <dd className="mt-0.5 text-sm font-medium text-ink">
                  {course.startDate || course.endDate
                    ? `${formatDate(course.startDate)} – ${formatDate(course.endDate)}`
                    : 'Self-paced'}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" aria-hidden="true" />
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-subtle">
                  Duration
                </dt>
                <dd className="mt-0.5 text-sm font-medium text-ink tabular-nums">
                  {course.durationHours ? `${course.durationHours} hours` : 'Flexible'}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Users className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" aria-hidden="true" />
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-subtle">
                  Enrollment
                </dt>
                <dd className="mt-0.5 text-sm font-medium text-ink tabular-nums">
                  {course.capacity
                    ? `${course.enrolledCount ?? 0} / ${course.capacity} seats`
                    : `${course.enrolledCount ?? 0} enrolled (Unlimited)`}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Award className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" aria-hidden="true" />
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-subtle">
                  Pass criteria
                </dt>
                <dd className="mt-0.5 text-sm font-medium text-ink tabular-nums">
                  {course.passPercentage ?? 60}% minimum
                </dd>
              </div>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 p-6">
          <h2 className="text-base font-semibold text-ink">Assigned Trainers</h2>
          {(course.trainers || []).length === 0 ? (
            <p className="text-sm text-ink-muted">No trainers assigned to this course yet.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {course.trainers.map(trainer => (
                <li
                  key={trainer.id || trainer.name}
                  className="rounded-control border border-surface-border bg-surface-subtle px-4 py-3"
                >
                  <p className="text-sm font-semibold text-ink">{trainer.name}</p>
                  {(trainer.organization || trainer.email) && (
                    <p className="text-xs text-ink-muted">
                      {trainer.organization || trainer.email}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default CourseDetailPage;
