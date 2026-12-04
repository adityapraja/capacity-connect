import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { enrollmentsApi } from './enrollments.api.js';
import {
  Card,
  CardContent,
  Badge,
  Button,
  EmptyState,
  Skeleton,
  Pagination,
} from '../../components/index.js';
import { formatDistanceToNow } from 'date-fns';
import { Calendar, Play, AlertTriangle, CheckCircle, XCircle, Loader2 } from 'lucide-react';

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
    <div className="w-full h-2 bg-surface-subtle rounded-full overflow-hidden">
      <div
        className="h-full bg-primary transition-all duration-300"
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
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['my-enrollments', page, statusFilter],
    queryFn: () =>
      enrollmentsApi.getMyEnrollments({ page, limit: 10, status: statusFilter || undefined }),
    placeholderData: prev => prev,
  });

  const enrollments = data?.data || [];
  const meta = data?.meta || { page: 1, totalPages: 1, total: 0 };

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
        onAction={() => (window.location.href = '/trainee/courses')}
        icon={<Play className="h-12 w-12 text-muted-foreground" />}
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
            <Card key={enrollment.id} className="hover:shadow-md transition-shadow">
              <CardContent className="p-4">
                <div className="flex flex-col md:flex-row md:items-center gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="font-semibold text-lg truncate">
                          {course?.title || 'Unknown Course'}
                        </h3>
                        <p className="text-sm text-muted-foreground truncate max-w-md">
                          {course?.description}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <StatusBadge status={enrollment.status} />
                        {isOverdue && (
                          <Badge variant="danger" className="gap-1">
                            <AlertTriangle className="h-3 w-3" />
                            Overdue
                          </Badge>
                        )}
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {course?.startDate && course?.endDate
                          ? `${formatDistanceToNow(new Date(course.startDate), { addSuffix: true })} – ${formatDistanceToNow(new Date(course.endDate), { addSuffix: true })}`
                          : 'Dates not set'}
                      </span>
                      {enrollment.progressPercent !== undefined && (
                        <div className="flex items-center gap-2 w-48">
                          <ProgressBar percent={enrollment.progressPercent} />
                          <span className="text-xs font-mono w-10 text-right">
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
                          onClick={() => (window.location.href = `/trainee/courses/${course?.id}`)}
                        >
                          <Play className="h-4 w-4 mr-1" />
                          Continue
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            (window.location.href = `/trainee/learning/${enrollment.id}`)
                          }
                        >
                          Details
                        </Button>
                      </>
                    ) : enrollment.status === 'completed' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => (window.location.href = `/trainee/certificates`)}
                      >
                        <CheckCircle className="h-4 w-4 mr-1" />
                        View Certificate
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => (window.location.href = `/trainee/courses`)}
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
