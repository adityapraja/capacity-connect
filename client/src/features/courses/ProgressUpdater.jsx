'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CircleAlert, BookOpen, CircleCheckBig, FileText, LoaderCircle, Video } from 'lucide-react';
import { Badge, useToast } from '@/components';
import { enrollmentsApi } from './enrollments.api';

const RESOURCE_TYPE_ICONS = {
  video: Video,
  presentation: FileText,
  document: FileText,
  link: BookOpen,
};

export function ProgressUpdater({ enrollmentId, resources = [], onProgressChange }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [updating, setUpdating] = useState(new Set());

  const updateMutation = useMutation({
    mutationFn: ({ enrollmentId: eId, data }) => enrollmentsApi.updateProgress(eId, data),
    onMutate: async ({ enrollmentId: eId, data }) => {
      await queryClient.cancelQueries({ queryKey: ['my-enrollments'] });
      const previous = queryClient.getQueryData(['my-enrollments']);
      queryClient.setQueryData(['my-enrollments'], old => {
        if (!old?.data) return old;
        return {
          ...old,
          data: old.data.map(e =>
            e.id === eId
              ? {
                  ...e,
                  progressPercent: data.progressPercent ?? e.progressPercent,
                  completedResources: data.completedResourceId
                    ? [...new Set([...(e.completedResources || []), data.completedResourceId])]
                    : e.completedResources,
                }
              : e
          ),
        };
      });
      return { previous };
    },
    onError: (err, _, context) => {
      if (context?.previous) queryClient.setQueryData(['my-enrollments'], context.previous);
      toast.error(
        'Update failed',
        err.response?.data?.error?.message || 'Could not update progress'
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-enrollments'] });
      onProgressChange?.();
    },
    onSettled: (_data, _err, { enrollmentId: eId }) => {
      setUpdating(prev => {
        const next = new Set(prev);
        next.delete(eId);
        return next;
      });
    },
  });

  const toggleResource = resource => {
    const isCompleted = resources.some(r => r.id === resource.id);
    setUpdating(prev => new Set(prev).add(enrollmentId));
    updateMutation.mutate({
      enrollmentId,
      data: { completedResourceId: resource.id },
    });
    toast.success(
      isCompleted ? 'Marked incomplete' : 'Marked complete',
      isCompleted
        ? `${resource.title} marked as incomplete`
        : `${resource.title} marked as complete`
    );
  };

  const updateProgressPercent = percent => {
    setUpdating(prev => new Set(prev).add(enrollmentId));
    updateMutation.mutate({ enrollmentId, data: { progressPercent: percent } });
  };

  if (!resources.length) return null;

  return (
    <div className="space-y-3">
      <h4 className="text-sm font-medium text-ink">Learning Resources</h4>
      <div className="space-y-2" role="list" aria-label="Course resources">
        {resources.map(resource => {
          const isCompleted = resources.some(r => r.id === resource.id);
          const Icon = RESOURCE_TYPE_ICONS[resource.type] || BookOpen;
          const isUpdatingResource = updating.has(enrollmentId);

          return (
            <div
              key={resource.id}
              className="flex items-center justify-between rounded-lg border border-surface-border bg-surface p-3 transition-colors hover:border-primary-500"
              role="listitem"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-50">
                  <Icon className="h-4 w-4 text-primary-700" />
                </div>
                <div className="min-w-0">
                  <p className="truncate font-medium">{resource.title}</p>
                  <p className="text-xs capitalize text-ink-muted">{resource.type}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge
                  variant={isCompleted ? 'success' : 'outline'}
                  className="cursor-pointer gap-1 transition-colors"
                  onClick={() => !isUpdatingResource && toggleResource(resource)}
                >
                  {isCompleted ? (
                    <CircleCheckBig className="h-3 w-3" />
                  ) : (
                    <CircleAlert className="h-3 w-3" />
                  )}
                  {isCompleted ? 'Completed' : 'Mark Complete'}
                </Badge>
                {isUpdatingResource && (
                  <LoaderCircle className="h-4 w-4 animate-spin text-ink-muted" />
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="border-t border-surface-border pt-2">
        <label className="mb-2 block text-sm font-medium">Overall Progress</label>
        <div className="flex items-center gap-3">
          <input
            type="range"
            min="0"
            max="100"
            value={
              resources.length
                ? Math.round(
                    (resources.filter(r => resources.some(c => c.id === r.id)).length /
                      resources.length) *
                      100
                  )
                : 0
            }
            onChange={e => updateProgressPercent(parseInt(e.target.value, 10))}
            disabled={updating.has(enrollmentId)}
            className="h-2 flex-1 cursor-pointer appearance-none rounded-lg bg-surface-subtle accent-primary-600"
          />
          <span className="w-10 text-right font-mono text-sm text-ink-muted">
            {resources.length
              ? Math.round(
                  (resources.filter(r => resources.some(c => c.id === r.id)).length /
                    resources.length) *
                    100
                )
              : 0}
            %
          </span>
        </div>
      </div>
    </div>
  );
}

export default ProgressUpdater;
