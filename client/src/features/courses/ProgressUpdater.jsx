import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { enrollmentsApi } from './enrollments.api.js';
import { Badge, useToast } from '../../components/index.js';
import { CheckCircle, Loader2, AlertCircle, BookOpen, Video, FileText } from 'lucide-react';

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
    mutationFn: ({ enrollmentId, data }) => enrollmentsApi.updateProgress(enrollmentId, data),
    onMutate: async ({ enrollmentId, data }) => {
      await queryClient.cancelQueries({ queryKey: ['my-enrollments'] });
      const previous = queryClient.getQueryData(['my-enrollments']);
      queryClient.setQueryData(['my-enrollments'], old => {
        if (!old?.data) return old;
        return {
          ...old,
          data: old.data.map(e =>
            e.id === enrollmentId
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
    onSettled: ({ enrollmentId: eId }) => {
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
      <h4 className="font-medium text-sm text-foreground">Learning Resources</h4>
      <div className="space-y-2" role="list" aria-label="Course resources">
        {resources.map(resource => {
          const isCompleted = resources.some(r => r.id === resource.id);
          const Icon = RESOURCE_TYPE_ICONS[resource.type] || BookOpen;
          const isUpdatingResource = updating.has(enrollmentId);

          return (
            <div
              key={resource.id}
              className="flex items-center justify-between p-3 bg-surface rounded-lg border border-border transition-colors hover:border-primary/50"
              role="listitem"
            >
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <Icon className="h-4 w-4 text-primary" />
                </div>
                <div className="min-w-0">
                  <p className="font-medium truncate">{resource.title}</p>
                  <p className="text-xs text-muted-foreground capitalize">{resource.type}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge
                  variant={isCompleted ? 'success' : 'outline'}
                  className="gap-1 cursor-pointer transition-colors"
                  onClick={() => !isUpdatingResource && toggleResource(resource)}
                >
                  {isCompleted ? (
                    <CheckCircle className="h-3 w-3" />
                  ) : (
                    <AlertCircle className="h-3 w-3" />
                  )}
                  {isCompleted ? 'Completed' : 'Mark Complete'}
                </Badge>
                {isUpdatingResource && (
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="pt-2 border-t border-border">
        <label className="block text-sm font-medium mb-2">Overall Progress</label>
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
            onChange={e => updateProgressPercent(parseInt(e.target.value))}
            disabled={updating.has(enrollmentId)}
            className="flex-1 h-2 bg-surface-subtle rounded-lg appearance-none accent-primary cursor-pointer"
          />
          <span className="text-sm font-mono text-muted-foreground w-10 text-right">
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
