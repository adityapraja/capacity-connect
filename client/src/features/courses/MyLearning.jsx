'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { AlertTriangle, Calendar, CheckCircle, Loader2, Play, XCircle } from 'lucide-react';
import { Badge, Button, Card, CardContent, EmptyState, Pagination, Skeleton } from '@/components';
import { enrollmentsApi } from './enrollments.api';

const STATUS_CONFIG = {
  enrolled: { label: 'Enrolled', variant: 'info', icon: Play },
  in_progress: { label: 'In Progress', variant: 'warning', icon: Loader2 },
  completed: { label: 'Completed', variant: 'success', icon: CheckCircle },
  dropped: { label: 'Dropped', variant: 'danger', icon: XCircle },
};

function StatusBadge({ status }) {
  const config = STATUS_CONFIG[status] || { label: status, variant: 'default', icon: null };
  const Icon = config.icon;
  return (
    <Badge variant={config.variant} className="gap-1">
      {Icon && <Icon className="h-3 w-3" />}
      {config.label}
    </Badge>
  );
}

function ProgressBar({ percent }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
      <div
        className="h-full bg-primary-600 transition-all duration-300"
        style={{ width: `${percent}%` }}
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
      />
    </div>
  );
}

export function MyLearning() {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['my-enrollments', page, statusFilter],
    queryFn: () =>
      enrollmentsApi
        .getMyEnrollments({ page, limit: 10, status: statusFilter || undefined })
        .then(r => r.data),
    placeholderData: prev => prev,
  });

  const enrollments = Array.isArray(data?.data) ? data.data : [];
  const meta = data?.meta || { page: 1, totalPages: 1, total: enrollments.length };

  if (isLoading) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading enrollments">
        {[...Array(5)].map((_, i) => (
          <Card key={i}>
            <CardContent className="p-4">
              <div className="flex items-center gap-4">
                <Skeleton className="h-12 w-12 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                  <Skeleton className="h-2 w-1/4" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        title="Failed to load courses"
        description="Please try again later."
        actionLabel="Retry"
        onAction={refetch}
      />
    );
  }

  if (enrollments.length === 0) {
    return (
      <EmptyState
        title={statusFilter ? `No ${statusFilter} courses` : 'No enrolled courses'}
        description={
          statusFilter
            ? `You don't have any ${statusFilter} courses right now.`
            : 'Browse the course catalog to start learning.'
        }
        actionLabel="Browse Catalog"
        onAction={() => router.push('/trainee/courses')}
        icon={<Play className="h-12 w-12 text-ink-muted" />}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <Button
          variant={statusFilter === '' ? 'primary' : 'outline'}
          onClick={() => setStatusFilter('')}
          className="whitespace-nowrap"
        >
          All ({meta.total})
        </Button>
        {Object.keys(STATUS_CONFIG).map(status => (
          <Button
            key={status}
            variant={statusFilter === status ? 'primary' : 'outline'}
            onClick={() => setStatusFilter(status)}
            className="whitespace-nowrap"
          >
            {STATUS_CONFIG[status].label}
          </Button>
        ))}
      </div>

      <div className="space-y-4" role="list" aria-label="Enrolled courses">
        {enrollments.map(enrollment => {
          const course = enrollment.course;
          const isOverdue =
            course?.endDate &&
            new Date(course.endDate) < new Date() &&
            enrollment.status !== 'completed';

          return (
            <Card key={enrollment.id} className="transition-shadow hover:shadow-md">
              <CardContent className="p-4">
                <div className="flex flex-col gap-4 md:flex-row md:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="truncate text-lg font-semibold">
                          {course?.title || 'Unknown Course'}
                        </h3>
                        <p className="max-w-md truncate text-sm text-ink-muted">
                          {course?.description}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <StatusBadge status={enrollment.status} />
                        {isOverdue && (
                          <Badge variant="danger" className="gap-1">
                            <AlertTriangle className="h-3 w-3" />
                            Overdue
                          </Badge>
                        )}
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-ink-muted">
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {course?.startDate && course?.endDate
                          ? `${formatDistanceToNow(new Date(course.startDate), { addSuffix: true })} – ${formatDistanceToNow(new Date(course.endDate), { addSuffix: true })}`
                          : 'Dates not set'}
                      </span>
                      {enrollment.progressPercent !== undefined && (
                        <div className="flex w-48 items-center gap-2">
                          <ProgressBar percent={enrollment.progressPercent} />
                          <span className="w-10 text-right font-mono text-xs">
                            {enrollment.progressPercent}%
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 md:ml-4">
                    {enrollment.status === 'enrolled' || enrollment.status === 'in_progress' ? (
                      <>
                        <Button
                          size="sm"
                          onClick={() => router.push(`/trainee/courses/${course?.id}`)}
                        >
                          <Play className="mr-1 h-4 w-4" />
                          Continue
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => router.push(`/trainee/courses/${course?.id}`)}
                        >
                          Details
                        </Button>
                      </>
                    ) : enrollment.status === 'completed' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => router.push('/trainee/certificates')}
                      >
                        <CheckCircle className="mr-1 h-4 w-4" />
                        View Certificate
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => router.push('/trainee/courses')}
                      >
                        Browse Courses
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {meta.totalPages > 1 && (
        <Pagination
          page={meta.page}
          totalPages={meta.totalPages}
          total={meta.total}
          limit={10}
          onPageChange={setPage}
          aria-label="Enrollment pages"
        />
      )}
    </div>
  );
}

export default MyLearning;
