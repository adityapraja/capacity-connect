'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useSelector } from 'react-redux';
import { CircleCheckBig, LoaderCircle, LogIn, Play, Users, X } from 'lucide-react';
import { Badge, Button, useToast } from '@/components';
import { selectAuth } from '@/store/authSlice';
import { enrollmentsApi } from './enrollments.api';

export function EnrollmentActions({ course, enrollment, onEnrollmentChange }) {
  const pathname = usePathname() || '/';
  const queryClient = useQueryClient();
  const toast = useToast();
  const { isAuthenticated, user } = useSelector(selectAuth);
  const [isEnrolling, setIsEnrolling] = useState(false);
  const [isDropping, setIsDropping] = useState(false);

  const enrollMutation = useMutation({
    mutationFn: () => enrollmentsApi.enroll(course.id),
    onMutate: () => setIsEnrolling(true),
    onSuccess: response => {
      toast.success('Enrolled!', 'You have been enrolled in this course.');
      queryClient.invalidateQueries({ queryKey: ['enrollments'] });
      queryClient.invalidateQueries({ queryKey: ['courses', 'detail'] });
      onEnrollmentChange?.(response?.data?.data ?? response?.data);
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
      queryClient.invalidateQueries({ queryKey: ['enrollments'] });
      queryClient.invalidateQueries({ queryKey: ['courses', 'detail'] });
      onEnrollmentChange?.(null);
    },
    onError: error => {
      const message = error.response?.data?.error?.message || 'Failed to drop. Please try again.';
      toast.error('Drop failed', message);
    },
    onSettled: () => setIsDropping(false),
  });

  if (!course) return null;

  const isPublished = course.status === 'published';
  if (!isPublished) {
    return (
      <Badge variant="neutral" className="gap-1.5 text-sm">
        Course not published
      </Badge>
    );
  }

  if (!isAuthenticated) {
    return (
      <Link
        href={`/login?next=${encodeURIComponent(pathname)}`}
        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-control bg-primary-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-600 focus:ring-offset-2"
      >
        <LogIn className="h-4 w-4" aria-hidden="true" />
        Sign in to enroll
      </Link>
    );
  }

  if (user?.role !== 'trainee') {
    return null;
  }

  const isEnrolled =
    enrollment && ['enrolled', 'in_progress', 'completed'].includes(enrollment.status);
  const isFull = course.capacity && course.enrolledCount >= course.capacity;

  if (isEnrolled) {
    const config = {
      enrolled: { label: 'Enrolled', variant: 'info', icon: Play },
      in_progress: { label: 'In Progress', variant: 'warning', icon: LoaderCircle },
      completed: { label: 'Completed', variant: 'success', icon: CircleCheckBig },
      dropped: { label: 'Dropped', variant: 'neutral', icon: X },
    }[enrollment.status] || { label: enrollment.status, variant: 'neutral', icon: null };

    const Icon = config.icon;

    return (
      <div className="flex flex-col gap-2 sm:flex-row">
        <Badge variant={config.variant} className="justify-center gap-1">
          {Icon && <Icon className="h-3 w-3" aria-hidden="true" />}
          {config.label}
        </Badge>
        {enrollment.status !== 'completed' && enrollment.status !== 'dropped' && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => dropMutation.mutate()}
            disabled={isDropping}
          >
            {isDropping ? (
              <LoaderCircle className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <X className="mr-1 h-4 w-4" aria-hidden="true" />
            )}
            Drop Course
          </Button>
        )}
      </div>
    );
  }

  if (isFull) {
    return (
      <div className="flex flex-col gap-2 sm:flex-row">
        <Badge variant="danger" className="justify-center gap-1">
          <Users className="h-3 w-3" aria-hidden="true" />
          Course Full ({course.enrolledCount}/{course.capacity})
        </Badge>
        <Button variant="outline" size="sm" disabled>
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
        <LoaderCircle className="mr-2 h-5 w-5 animate-spin" aria-hidden="true" />
      ) : (
        <Play className="mr-2 h-5 w-5" aria-hidden="true" />
      )}
      Enroll in Course
    </Button>
  );
}

export default EnrollmentActions;
