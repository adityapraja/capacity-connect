'use client';

import { Fragment, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Award,
  BookOpen,
  FileText,
  GraduationCap,
  Megaphone,
  Pin,
  Sparkles,
  Users,
} from 'lucide-react';
import { useSelector } from 'react-redux';
import { Badge, Card, CardContent, EmptyState, SkeletonCard } from '@/components';
import { selectAuth } from '@/store/authSlice';
import { getDashboardPathForRole } from '@/lib/redirect';
import { homeApi } from './api';

const ANNOUNCE_VARIANT = {
  announcement: 'primary',
  achievement: 'success',
  new_content: 'info',
  notification: 'warning',
};

const ANNOUNCE_LABEL = {
  announcement: 'Announcement',
  achievement: 'Achievement',
  new_content: 'New content',
  notification: 'Notice',
};

function formatDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function getSafeHref(link) {
  if (!link) return null;
  if (link.startsWith('/') || /^https?:\/\//i.test(link)) return link;
  return null;
}

function getSafeImageUrl(url) {
  if (!url) return null;
  if (url.startsWith('/') || /^https?:\/\//i.test(url)) return url;
  return null;
}

export function HomeView({ initialData = null }) {
  const { isAuthenticated, user } = useSelector(selectAuth);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const showUserDashboard = Boolean(mounted && isAuthenticated && user);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['home'],
    queryFn: () => homeApi.getHome(),
    ...(initialData ? { initialData: { success: true, data: initialData } } : {}),
  });

  const payload = data?.data || initialData || {};
  const pinnedAnnouncements = payload.pinnedAnnouncements || [];
  const allAnnouncements = payload.announcements || [];
  const heroNotices = pinnedAnnouncements.length
    ? pinnedAnnouncements
    : allAnnouncements.slice(0, 4);
  const noticesGridClass =
    heroNotices.length <= 2
      ? 'grid grid-cols-1 gap-3 sm:grid-cols-2'
      : heroNotices.length === 3
        ? 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3'
        : 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4';
  const achievements = payload.achievements || [];
  const newContent = payload.newContent || [];
  const featuredCourses = payload.featuredCourses || [];
  const stats = payload.stats || {};

  const dashboardHref = getDashboardPathForRole(user?.role);

  const statTiles = [
    { label: 'Courses', value: stats.courses ?? 0, Icon: BookOpen },
    { label: 'Trainers', value: stats.trainers ?? 0, Icon: GraduationCap },
    { label: 'Learners', value: stats.learners ?? 0, Icon: Users },
    { label: 'Certificates', value: stats.certificates ?? 0, Icon: Award },
  ];

  const heroHeadlineWords =
    'Build organizational capacity with structured courses and verified expertise'.split(' ');

  return (
    <div className="space-y-10">
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="rounded-[2rem] lg:col-span-7">
          <CardContent className="flex h-full flex-col justify-between gap-6 p-6 sm:p-8">
            <div className="space-y-4">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-surface-border bg-white/55 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-primary-700">
                Digital Capacity Building Portal
              </span>
              <h1 className="overflow-hidden text-2xl font-semibold leading-[1.08] tracking-tight text-ink sm:text-4xl">
                {heroHeadlineWords.map((word, idx) => (
                  <Fragment key={`${word}-${idx}`}>
                    <span className="cc-word-reveal" style={{ animationDelay: `${idx * 0.045}s` }}>
                      {word}
                    </span>
                    {idx < heroHeadlineWords.length - 1 ? ' ' : ''}
                  </Fragment>
                ))}
              </h1>
              <p className="max-w-xl text-sm leading-7 text-ink-muted sm:text-base">
                Develop practical skills, access curated training material, and earn verified
                certificates across departments.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/courses"
                className="cc-btn-primary inline-flex items-center justify-center gap-2 rounded-control px-5 py-2.5 text-sm font-medium text-[#f8f4ed] transition-colors focus:outline-none focus:ring-2 focus:ring-primary-600 focus:ring-offset-2"
              >
                Explore courses
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              {showUserDashboard ? (
                <Link
                  href={dashboardHref}
                  className="inline-flex items-center justify-center rounded-control border border-surface-border bg-white/55 px-4 py-2.5 text-sm font-medium text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] transition-colors hover:bg-white/80 focus:outline-none focus:ring-2 focus:ring-primary-600 focus:ring-offset-2"
                >
                  Open dashboard
                </Link>
              ) : (
                <>
                  <Link
                    href="/signup"
                    className="inline-flex items-center justify-center rounded-control border border-surface-border bg-white/55 px-4 py-2.5 text-sm font-medium text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] transition-colors hover:bg-white/80 focus:outline-none focus:ring-2 focus:ring-primary-600 focus:ring-offset-2"
                  >
                    Create account
                  </Link>
                  <Link
                    href="/login"
                    className="inline-flex items-center justify-center rounded-control px-3 py-2 text-sm font-medium text-ink-muted transition-colors hover:text-ink focus:outline-none focus:ring-2 focus:ring-primary-600"
                  >
                    Log in
                  </Link>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-[2rem] lg:col-span-5">
          <CardContent className="grid h-full grid-cols-2 gap-3 p-4 sm:gap-4 sm:p-6">
            {statTiles.map(({ label, value, Icon }) => (
              <div
                key={label}
                className="flex min-w-0 flex-col items-start gap-2.5 rounded-2xl border border-surface-border bg-white/45 p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] sm:flex-row sm:gap-3 sm:p-4"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-surface-border bg-primary-100/70 text-primary-700">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="w-full min-w-0">
                  <p className="truncate text-[11px] font-medium uppercase tracking-[0.12em] text-ink-muted sm:text-xs sm:tracking-[0.14em]">
                    {label}
                  </p>
                  <p className="mt-0.5 text-2xl font-bold text-ink">{value}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>

      {error && !initialData && (
        <div
          role="alert"
          className="rounded-control border border-danger-100 bg-danger-50 p-4 text-sm text-danger-700"
        >
          Unable to load homepage highlights.{' '}
          <button type="button" onClick={() => refetch()} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      {isLoading && !initialData ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : (
        <>
          <section aria-labelledby="home-announcements-heading" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="home-announcements-heading"
                className="flex items-center gap-2 text-lg font-semibold text-ink"
              >
                <Megaphone className="h-4 w-4 text-primary-700" aria-hidden="true" />
                {pinnedAnnouncements.length ? 'Pinned Announcements' : 'Latest Announcements'}
              </h2>
            </div>

            {heroNotices.length === 0 ? (
              <Card>
                <CardContent className="py-6 text-sm text-ink-muted">
                  No active announcements at the moment.
                </CardContent>
              </Card>
            ) : (
              <div className={noticesGridClass}>
                {heroNotices.map(item => {
                  const safeHref = getSafeHref(item.link);
                  return (
                    <Card key={item.id} className="flex flex-col justify-between">
                      <CardContent className="space-y-2 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant={ANNOUNCE_VARIANT[item.type] || 'neutral'}>
                            {ANNOUNCE_LABEL[item.type] || item.type}
                          </Badge>
                          {item.pinned && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-primary-700">
                              <Pin className="h-3 w-3" aria-hidden="true" />
                              Pinned
                            </span>
                          )}
                        </div>
                        <h3 className="line-clamp-2 text-sm font-semibold text-ink">
                          {item.title}
                        </h3>
                        {item.body && (
                          <p className="line-clamp-2 text-xs text-ink-muted">{item.body}</p>
                        )}
                        <div className="flex items-center justify-between pt-1 text-[11px] text-ink-subtle">
                          <span>{formatDate(item.publishAt)}</span>
                          {safeHref &&
                            (safeHref.startsWith('/') ? (
                              <Link
                                href={safeHref}
                                className="font-semibold text-primary-700 hover:underline focus:outline-none focus:ring-2 focus:ring-primary-600"
                              >
                                Details
                              </Link>
                            ) : (
                              <a
                                href={safeHref}
                                target="_blank"
                                rel="noreferrer"
                                className="font-semibold text-primary-700 hover:underline focus:outline-none focus:ring-2 focus:ring-primary-600"
                              >
                                Details
                              </a>
                            ))}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>

          <section aria-labelledby="home-courses-heading" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 id="home-courses-heading" className="text-lg font-semibold text-ink">
                Featured Courses
              </h2>
              <Link
                href="/courses"
                className="inline-flex items-center gap-1 text-sm font-medium text-primary-700 hover:underline focus:outline-none focus:ring-2 focus:ring-primary-600"
              >
                All courses
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {featuredCourses.length === 0 ? (
              <EmptyState
                icon={<BookOpen className="h-6 w-6 text-primary-700" aria-hidden="true" />}
                title="No published courses yet"
                description="Published capacity-building courses will appear here."
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {featuredCourses.slice(0, 6).map(course => {
                  const thumb = getSafeImageUrl(course.thumbnailUrl);
                  return (
                    <Card key={course.id} className="flex flex-col justify-between overflow-hidden">
                      <div>
                        {thumb && (
                          <Image
                            src={thumb}
                            alt={`${course.title} course banner`}
                            width={640}
                            height={240}
                            unoptimized
                            loading="lazy"
                            decoding="async"
                            className="h-36 w-full border-b border-surface-border object-cover"
                          />
                        )}
                        <CardContent className="space-y-3 pt-5">
                          <div className="flex items-center justify-between gap-2">
                            <Badge variant="primary">{course.subject?.name || 'Program'}</Badge>
                            <Badge variant="neutral">{course.level || 'beginner'}</Badge>
                          </div>
                          <div>
                            <h3 className="line-clamp-2 text-base font-semibold text-ink">
                              {course.title}
                            </h3>
                            <p className="mt-1 line-clamp-2 text-sm text-ink-muted">
                              {course.description}
                            </p>
                          </div>
                          <p className="text-xs text-ink-subtle">
                            {course.trainers?.length
                              ? `By ${course.trainers.map(t => t.name).join(', ')}`
                              : 'Capacity Connect Faculty'}
                          </p>
                        </CardContent>
                      </div>
                      <div className="flex items-center justify-between rounded-b-card border-t border-surface-border bg-white/45 px-5 py-3 text-xs">
                        <span className="text-ink-muted">
                          {course.durationHours ? `${course.durationHours} hrs` : 'Self-paced'}
                          {typeof course.enrolledCount === 'number'
                            ? ` · ${course.enrolledCount} enrolled`
                            : ''}
                        </span>
                        <Link
                          href={`/courses/${course.slug || course.id}`}
                          className="inline-flex items-center gap-1 font-semibold text-primary-700 hover:underline focus:outline-none focus:ring-2 focus:ring-primary-600"
                        >
                          View course
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>

          <section aria-label="Highlights" className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card>
              <CardContent className="space-y-4 p-6">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary-700" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-ink">Recent Achievements</h2>
                </div>
                {achievements.length === 0 ? (
                  <p className="text-sm text-ink-muted">
                    Department milestones and certification highlights will appear here.
                  </p>
                ) : (
                  <ul className="divide-y divide-surface-border">
                    {achievements.map(item => (
                      <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                        <p className="text-sm font-medium text-ink">{item.title}</p>
                        {item.body && <p className="mt-0.5 text-xs text-ink-muted">{item.body}</p>}
                        <span className="mt-1 block text-[11px] text-ink-subtle">
                          {formatDate(item.publishAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-4 p-6">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary-700" aria-hidden="true" />
                    <h2 className="text-base font-semibold text-ink">New Learning Content</h2>
                  </div>
                  <Link
                    href={showUserDashboard ? '/library' : '/courses'}
                    className="text-xs font-semibold text-primary-700 hover:underline focus:outline-none focus:ring-2 focus:ring-primary-600"
                  >
                    Browse library
                  </Link>
                </div>
                {newContent.length === 0 ? (
                  <p className="text-sm text-ink-muted">
                    Newly published guides, slide decks, and video modules will appear here.
                  </p>
                ) : (
                  <ul className="divide-y divide-surface-border">
                    {newContent.map(item => {
                      const safeHref = getSafeHref(item.link);
                      return (
                        <li
                          key={item.id}
                          className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-ink">{item.title}</p>
                            {item.body && (
                              <p className="mt-0.5 line-clamp-2 text-xs text-ink-muted">
                                {item.body}
                              </p>
                            )}
                          </div>
                          {safeHref && (
                            <Link
                              href={safeHref.startsWith('/') ? safeHref : '/library'}
                              className="shrink-0 text-xs font-semibold text-primary-700 hover:underline focus:outline-none focus:ring-2 focus:ring-primary-600"
                            >
                              Open
                            </Link>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          </section>
        </>
      )}
    </div>
  );
}

export default HomeView;
