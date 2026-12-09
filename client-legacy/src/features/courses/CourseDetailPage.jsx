import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { ArrowLeft, Award, Calendar, Clock, Star, Users } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  SkeletonCard,
  useToast,
} from '../../components/index.js';
import { selectAuth } from '../auth/authSlice.js';
import { StarDisplay, StarPicker, feedbackApi } from '../feedback/index.js';
import { coursesApi } from './api.js';
import { enrollmentsApi } from './enrollments.api.js';

function formatDate(iso) {
  if (!iso) return 'Not scheduled';
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getSafeImageUrl(url) {
  if (!url) return null;
  if (url.startsWith('/') || /^https?:\/\//i.test(url)) return url;
  return null;
}

export function CourseDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { isAuthenticated, user } = useSelector(selectAuth);
  const isTrainee = isAuthenticated && user?.role === 'trainee';
  const catalogPath = location.pathname.startsWith('/trainee/') ? '/trainee/courses' : '/courses';

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['courses', 'detail', id],
    queryFn: () => coursesApi.getById(id),
    enabled: Boolean(id),
    retry: false,
  });

  const { data: enrollmentsData } = useQuery({
    queryKey: ['enrollments', 'me', 'course-detail'],
    queryFn: () => enrollmentsApi.getMyEnrollments({ limit: 100 }).then(r => r.data),
    enabled: isTrainee,
  });

  const { data: myFeedbackData } = useQuery({
    queryKey: ['feedback', 'mine', 'course', id],
    queryFn: () => feedbackApi.list({ targetType: 'course', targetId: id, limit: 1 }),
    enabled: isTrainee && Boolean(id),
  });

  const submitFeedbackMutation = useMutation({
    mutationFn: payload => feedbackApi.create(payload),
    onSuccess: () => {
      toast.success('Feedback submitted');
      setComment('');
      queryClient.invalidateQueries({ queryKey: ['feedback'] });
      queryClient.invalidateQueries({ queryKey: ['courses', 'detail', id] });
    },
    onError: err => {
      toast.error(
        'Could not submit feedback',
        err?.response?.data?.error?.message || 'Unable to save rating.'
      );
    },
  });

  const course = data?.data;
  const enrollments = enrollmentsData?.data || [];
  const isEnrolled = enrollments.some(
    e =>
      ['enrolled', 'in_progress', 'completed'].includes(e.status) &&
      String(e.course?.id || e.course?._id || e.course) === String(id)
  );
  const existingFeedback = myFeedbackData?.data?.[0] || null;

  useEffect(() => {
    if (course?.title) {
      document.title = `${course.title} — Capacity Connect`;
    }
  }, [course?.title]);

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

  const safeThumbnail = getSafeImageUrl(course.thumbnailUrl);

  const handleFeedbackSubmit = e => {
    e.preventDefault();
    submitFeedbackMutation.mutate({
      targetType: 'course',
      targetId: course.id,
      rating,
      ...(comment.trim() ? { comment: comment.trim() } : {}),
      isAnonymous,
    });
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link
        to={catalogPath}
        className="inline-flex items-center gap-1.5 rounded-control text-sm font-medium text-ink-muted hover:text-ink focus:outline-none focus:ring-2 focus:ring-primary-600"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to course catalog</span>
      </Link>

      <Card className="overflow-hidden">
        {safeThumbnail && (
          <img
            src={safeThumbnail}
            alt={`${course.title} banner`}
            loading="lazy"
            decoding="async"
            className="h-52 w-full border-b border-surface-border object-cover"
          />
        )}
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
            {course.isFeatured && <Badge variant="info">Featured</Badge>}
            <span className="inline-flex items-center gap-1 rounded-badge border border-surface-border bg-surface-subtle px-2.5 py-0.5 text-xs font-medium text-ink">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-hidden="true" />
              <span className="tabular-nums">
                {course.ratingCount
                  ? `${Number(course.avgRating || 0).toFixed(1)} (${course.ratingCount})`
                  : 'No ratings yet'}
              </span>
            </span>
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

      {isTrainee && (
        <Card>
          <CardContent className="space-y-4 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink">Course Rating &amp; Feedback</h2>
              <Link
                to="/trainee/feedback"
                className="text-xs font-semibold text-primary-700 hover:underline focus:outline-none focus:ring-2 focus:ring-primary-600"
              >
                View all my feedback
              </Link>
            </div>

            {existingFeedback ? (
              <div className="space-y-2 rounded-control border border-surface-border bg-surface-subtle p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <StarDisplay rating={existingFeedback.rating} showValue />
                  {existingFeedback.isAnonymous && <Badge variant="neutral">Anonymous</Badge>}
                </div>
                {existingFeedback.comment && (
                  <p className="text-sm text-ink">{existingFeedback.comment}</p>
                )}
              </div>
            ) : !isEnrolled ? (
              <p className="text-sm text-ink-muted">
                Enroll in this course to submit ratings and review comments.
              </p>
            ) : (
              <form onSubmit={handleFeedbackSubmit} className="space-y-3">
                <StarPicker value={rating} onChange={setRating} />
                <div>
                  <label
                    htmlFor="course-inline-feedback-comment"
                    className="mb-1 block text-xs font-medium text-ink"
                  >
                    Review comment (optional)
                  </label>
                  <textarea
                    id="course-inline-feedback-comment"
                    rows={2}
                    value={comment}
                    onChange={e => setComment(e.target.value)}
                    placeholder="Share optional feedback about course structure and delivery..."
                    className="block w-full rounded-control border border-surface-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-sm text-ink">
                    <input
                      type="checkbox"
                      checked={isAnonymous}
                      onChange={e => setIsAnonymous(e.target.checked)}
                      className="h-4 w-4 rounded border-surface-border text-primary-700 focus:ring-primary-600"
                    />
                    Submit anonymously
                  </label>
                  <Button type="submit" size="sm" loading={submitFeedbackMutation.isPending}>
                    Submit rating
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default CourseDetailPage;
