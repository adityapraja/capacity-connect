'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Bell, Check, CheckCheck } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Pagination,
  SkeletonCard,
  useToast,
} from '@/components';
import { getSafeRedirectPath } from '@/lib/redirect';
import { notificationsApi } from './api';

const TYPE_META = {
  account: { label: 'Account', variant: 'primary' },
  enrollment: { label: 'Enrollment', variant: 'success' },
  content: { label: 'Content', variant: 'primary' },
  assessment: { label: 'Assessment', variant: 'warning' },
  deadline: { label: 'Deadline', variant: 'danger' },
  certificate: { label: 'Certificate', variant: 'success' },
  announcement: { label: 'Announcement', variant: 'neutral' },
  system: { label: 'System', variant: 'neutral' },
};

function formatDate(value) {
  if (!value) return '';
  try {
    return new Date(value).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'UTC',
    });
  } catch {
    return String(value);
  }
}

export function NotificationsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const limit = 15;

  const queryParams = {
    page,
    limit,
    ...(filter === 'unread' ? { unread: true } : {}),
  };

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['notifications', 'list', queryParams],
    queryFn: () => notificationsApi.list(queryParams),
  });

  const invalidateNotifications = () => {
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const markReadMutation = useMutation({
    mutationFn: id => notificationsApi.markRead(id),
    onSuccess: () => {
      invalidateNotifications();
    },
    onError: err => {
      toast.error(err?.response?.data?.error?.message || 'Failed to update notification');
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => {
      invalidateNotifications();
      toast.success('All notifications marked as read');
    },
    onError: err => {
      toast.error(err?.response?.data?.error?.message || 'Failed to mark notifications as read');
    },
  });

  const items = data?.data || [];
  const meta = data?.meta || {};
  const unreadCount = meta.unreadCount ?? items.filter(item => !item.readAt).length;

  const handleOpenLink = item => {
    if (!item.readAt) {
      markReadMutation.mutate(item.id);
    }
    if (item.link) {
      const target = getSafeRedirectPath(item.link, '');
      if (target) router.push(target);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-ink">Notifications</h1>
            <Badge variant={unreadCount > 0 ? 'primary' : 'neutral'}>{unreadCount} unread</Badge>
          </div>
          <p className="mt-1 text-sm text-ink-muted">
            Updates for enrollments, library resources, assessments, and account activity.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          leftIcon={<CheckCheck className="h-4 w-4" />}
          disabled={unreadCount === 0 || markAllMutation.isPending}
          loading={markAllMutation.isPending}
          onClick={() => markAllMutation.mutate()}
        >
          Mark all read
        </Button>
      </div>

      <div className="flex items-center gap-2 border-b border-surface-border pb-3">
        <Button
          size="sm"
          variant={filter === 'all' ? 'primary' : 'ghost'}
          onClick={() => {
            setFilter('all');
            setPage(1);
          }}
        >
          All
        </Button>
        <Button
          size="sm"
          variant={filter === 'unread' ? 'primary' : 'ghost'}
          onClick={() => {
            setFilter('unread');
            setPage(1);
          }}
        >
          Unread
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : isError ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title="Could not load notifications"
          description="Please check your connection and try again."
          action={
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Retry
            </Button>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title={filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
          description={
            filter === 'unread'
              ? 'You are all caught up on your alerts.'
              : 'Important course, assessment, and account notifications will appear here.'
          }
        />
      ) : (
        <div className="space-y-3">
          {items.map(item => {
            const typeInfo = TYPE_META[item.type] || TYPE_META.system;
            const isUnread = !item.readAt;
            return (
              <Card key={item.id} className={isUnread ? 'border-primary-200 bg-primary-50/30' : ''}>
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {isUnread && (
                        <span
                          aria-label="Unread notification"
                          className="h-2 w-2 shrink-0 rounded-full bg-primary-600"
                        />
                      )}
                      <Badge variant={typeInfo.variant}>{typeInfo.label}</Badge>
                      <span className="text-xs text-ink-subtle">{formatDate(item.createdAt)}</span>
                    </div>
                    <h2 className="text-sm font-semibold text-ink">{item.title}</h2>
                    <p className="text-sm text-ink-muted">{item.message}</p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {item.link && (
                      <Button
                        size="sm"
                        variant="ghost"
                        rightIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
                        onClick={() => handleOpenLink(item)}
                      >
                        Open
                      </Button>
                    )}
                    {isUnread && (
                      <Button
                        size="sm"
                        variant="outline"
                        leftIcon={<Check className="h-3.5 w-3.5" />}
                        disabled={markReadMutation.isPending}
                        onClick={() => markReadMutation.mutate(item.id)}
                      >
                        Mark read
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}

          <Pagination
            page={meta.page || page}
            totalPages={meta.totalPages || 1}
            total={meta.total || items.length}
            limit={meta.limit || limit}
            hasNext={meta.hasNext}
            hasPrev={meta.hasPrev}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}

export default NotificationsPage;
