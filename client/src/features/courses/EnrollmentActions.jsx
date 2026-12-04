import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { enrollmentsApi } from './enrollments.api.js';
import { Button, Badge, useToast } from '../../components/index.js';
import { Play, X, Loader2, Users, CheckCircle } from 'lucide-react';

export function EnrollmentActions({ course, enrollment, onEnrollmentChange }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [isEnrolling, setIsEnrolling] = useState(false);
  const [isDropping, setIsDropping] = useState(false);

  const enrollMutation = useMutation({
    mutationFn: () => enrollmentsApi.enroll(course.id),
    onMutate: () => setIsEnrolling(true),
    onSuccess: response => {
      toast.success('Enrolled!', 'You have been enrolled in this course.');
      queryClient.invalidateQueries({ queryKey: ['my-enrollments'] });
      queryClient.invalidateQueries({ queryKey: ['course', course.id] });
      onEnrollmentChange?.(response.data);
    },
    onError: error => {
      const message = error.response?.data?.error?.message || 'Failed to enroll. Please try again.';
      toast.error('Enrollment failed', message);
    },
    onSettled: () => setIsEnrolling(false),
  });

  const dropMutation = useMutation({
    mutationFn: () => enrollmentsApi.drop(course.id),
    onMutate: () => setIsDropping(true),
    onSuccess: () => {
      toast.success('Dropped', 'You have been unenrolled from this course.');
      queryClient.invalidateQueries({ queryKey: ['my-enrollments'] });
      queryClient.invalidateQueries({ queryKey: ['course', course.id] });
      onEnrollmentChange?.(null);
    },
    onError: error => {
      const message = error.response?.data?.error?.message || 'Failed to drop. Please try again.';
      toast.error('Drop failed', message);
    },
    onSettled: () => setIsDropping(false),
  });

  if (!course) return null;

  const isEnrolled =
    enrollment && ['enrolled', 'in_progress', 'completed'].includes(enrollment.status);
  const isFull = course.capacity && course.enrolledCount >= course.capacity;
  const isPublished = course.status === 'published';

  if (!isPublished) {
    return (
      <Badge variant="secondary" className="gap-1 text-sm">
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
        </span>
        Course not published
      </Badge>
    );
  }

  if (isEnrolled) {
    const config = {
      enrolled: { label: 'Enrolled', variant: 'info', icon: Play },
      in_progress: { label: 'In Progress', variant: 'warning', icon: Loader2 },
      completed: { label: 'Completed', variant: 'success', icon: CheckCircle },
      dropped: { label: 'Dropped', variant: 'secondary', icon: X },
    }[enrollment.status] || { label: enrollment.status, variant: 'default', icon: null };

    const Icon = config.icon;

    return (
      <div className="flex flex-col sm:flex-row gap-2">
        <Badge variant={config.variant} className="gap-1 flex-1 sm:flex-none justify-center">
          {Icon && <Icon className="h-3 w-3" />}
          {config.label}
        </Badge>
        {enrollment.status !== 'completed' && enrollment.status !== 'dropped' && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => dropMutation.mutate()}
            disabled={isDropping}
            className="flex-1 sm:flex-none"
          >
            {isDropping ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <X className="h-4 w-4 mr-1" />
            )}
            Drop Course
          </Button>
        )}
      </div>
    );
  }

  if (isFull) {
    return (
      <div className="flex flex-col sm:flex-row gap-2">
        <Badge variant="danger" className="gap-1 flex-1 sm:flex-none justify-center">
          <Users className="h-3 w-3" />
          Course Full ({course.enrolledCount}/{course.capacity})
        </Badge>
        <Button variant="outline" size="sm" disabled className="flex-1 sm:flex-none">
          Enroll (Full)
        </Button>
      </div>
    );
  }

  return (
    <Button
      size="lg"
      onClick={() => enrollMutation.mutate()}
      disabled={isEnrolling}
      className="w-full sm:w-auto"
    >
      {isEnrolling ? (
        <Loader2 className="h-5 w-5 animate-spin mr-2" />
      ) : (
        <Play className="h-5 w-5 mr-2" />
      )}
      Enroll in Course
    </Button>
  );
}

export default EnrollmentActions;
