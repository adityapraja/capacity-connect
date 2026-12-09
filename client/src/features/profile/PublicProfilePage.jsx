'use client';

import Image from 'next/image';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Award, MapPin } from 'lucide-react';
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  SkeletonCard,
} from '@/components';
import { profileApi } from './api';

export function PublicProfilePage() {
  const { userId } = useParams();

  const { data, isLoading, error } = useQuery({
    queryKey: ['profile', 'public', userId],
    queryFn: () => profileApi.getPublicProfile(userId),
    enabled: Boolean(userId),
  });

  if (isLoading) return <SkeletonCard />;

  if (error) {
    const msg = error?.response?.data?.error?.message || 'Unable to load this profile.';
    return (
      <div
        role="alert"
        className="rounded-control border border-danger-100 bg-danger-50 p-4 text-sm text-danger-700"
      >
        {msg}
      </div>
    );
  }

  const profile = data?.data;
  const user = profile?.user;

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="flex flex-wrap items-center gap-4 pt-6">
          {profile?.avatarUrl && (
            <Image
              src={profile.avatarUrl}
              alt={user?.name || 'User avatar'}
              width={64}
              height={64}
              unoptimized
              loading="lazy"
              className="h-16 w-16 rounded-full border border-surface-border object-cover"
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-ink">{user?.name}</h1>
              <Badge variant="primary" className="capitalize">
                {user?.role}
              </Badge>
            </div>
            {profile?.headline && (
              <p className="mt-1 text-sm font-medium text-ink-muted">{profile.headline}</p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-ink-subtle">
              {user?.organization && <span>{user.organization}</span>}
              {profile?.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {profile.location}
                </span>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {profile?.bio && (
        <Card>
          <CardHeader>
            <CardTitle>About</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="whitespace-pre-line text-sm text-ink-muted">{profile.bio}</p>
          </CardContent>
        </Card>
      )}

      {user?.role === 'trainer' && (
        <Card>
          <CardHeader>
            <CardTitle>Teaching Competencies</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {!profile?.competencies?.length ? (
              <EmptyState
                title="No competencies listed"
                description="This trainer has not declared competencies yet."
              />
            ) : (
              profile.competencies.map(comp => (
                <div
                  key={comp.id || comp._id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-surface-border p-3"
                >
                  <div className="flex items-center gap-2">
                    <Award className="h-4 w-4 text-primary-600" aria-hidden="true" />
                    <span className="font-medium text-ink">{comp.subject?.name || 'Subject'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <Badge variant="neutral">Level {comp.proficiency}/5</Badge>
                    {comp.verified && <Badge variant="success">Verified</Badge>}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Skills</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {!profile?.skills?.length ? (
              <p className="text-sm text-ink-muted">No skills listed.</p>
            ) : (
              profile.skills.map(skill => (
                <Badge key={skill.id || skill.name} variant="neutral">
                  {skill.name} ({skill.level})
                </Badge>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Qualifications</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {!profile?.qualifications?.length ? (
              <p className="text-sm text-ink-muted">No qualifications listed.</p>
            ) : (
              profile.qualifications.map(q => (
                <div key={q.id || q.degree} className="text-sm">
                  <p className="font-medium text-ink">{q.degree}</p>
                  <p className="text-xs text-ink-muted">
                    {q.institution}
                    {q.year ? ` · ${q.year}` : ''}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default PublicProfilePage;
