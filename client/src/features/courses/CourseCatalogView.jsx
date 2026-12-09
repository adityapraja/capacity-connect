'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Calendar, Clock, Search, Sparkles, Users } from 'lucide-react';
import { useSelector } from 'react-redux';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Pagination,
  Select,
  SkeletonCard,
} from '@/components';
import { selectAuth } from '@/store/authSlice';
import { competencyApi } from '@/features/competency/api';
import { subjectsApi } from '@/features/subjects/api';
import { coursesApi } from './api';

const LEVEL_OPTIONS = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
];

const LEVEL_VARIANT = {
  beginner: 'neutral',
  intermediate: 'primary',
  advanced: 'warning',
};

function formatDateRange(startDate, endDate) {
  if (!startDate && !endDate) return 'Self-paced schedule';
  const fmt = d =>
    new Date(d).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
  if (startDate && endDate) return `${fmt(startDate)} – ${fmt(endDate)}`;
  return startDate ? `Starts ${fmt(startDate)}` : `Ends ${fmt(endDate)}`;
}

function getSafeImageUrl(url) {
  if (!url) return null;
  if (url.startsWith('/') || /^https?:\/\//i.test(url)) return url;
  return null;
}

export function CourseCatalogView({ initialCatalog = null, initialFilters = null }) {
  const pathname = usePathname() || '/courses';
  const router = useRouter();
  const { isAuthenticated, user } = useSelector(selectAuth);
  const isTrainee = Boolean(isAuthenticated && user?.role === 'trainee');
  const detailBase = pathname.startsWith('/trainee/') ? '/trainee/courses' : '/courses';

  const initPage = Number(initialFilters?.page) || 1;
  const initSearch = initialFilters?.q || '';
  const initSubject = initialFilters?.subject || '';
  const initLevel = initialFilters?.level || '';

  const [page, setPage] = useState(initPage);
  const [search, setSearch] = useState(initSearch);
  const [subjectFilter, setSubjectFilter] = useState(initSubject);
  const [levelFilter, setLevelFilter] = useState(initLevel);

  const syncUrl = nextState => {
    const params = new URLSearchParams();
    if (nextState.q?.trim()) params.set('q', nextState.q.trim());
    if (nextState.subject) params.set('subject', nextState.subject);
    if (nextState.level) params.set('level', nextState.level);
    if (nextState.page && nextState.page > 1) params.set('page', String(nextState.page));
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const queryParams = {
    page,
    limit: 12,
    ...(isAuthenticated ? { status: 'published' } : {}),
    ...(search.trim() ? { q: search.trim() } : {}),
    ...(subjectFilter ? { subject: subjectFilter } : {}),
    ...(levelFilter ? { level: levelFilter } : {}),
  };

  const matchesInitialFilters =
    page === initPage &&
    search === initSearch &&
    subjectFilter === initSubject &&
    levelFilter === initLevel;

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['courses', 'catalog', isAuthenticated ? 'auth' : 'public', queryParams],
    queryFn: () =>
      isAuthenticated ? coursesApi.list(queryParams) : coursesApi.listPublic(queryParams),
    ...(initialCatalog && matchesInitialFilters ? { initialData: initialCatalog } : {}),
    retry: false,
  });

  const { data: subjectsData } = useQuery({
    queryKey: ['subjects', 'catalog-options'],
    queryFn: () => subjectsApi.list({ isActive: 'true', limit: 100 }),
    enabled: isAuthenticated,
    retry: false,
  });

  const { data: recommendationsData } = useQuery({
    queryKey: ['competency', 'recommendations', user?.id],
    queryFn: () => competencyApi.recommendations({ limit: 3 }),
    enabled: isTrainee,
    retry: false,
  });

  const courses = useMemo(() => data?.data || [], [data?.data]);
  const meta = data?.meta;
  const recommendedCourses = recommendationsData?.data || [];

  const subjectOptions = useMemo(() => {
    if (subjectsData?.data?.length) {
      return subjectsData.data.map(s => ({
        value: s.id,
        label: `${s.name} (${s.code})`,
      }));
    }
    const seen = new Map();
    for (const c of courses) {
      if (c.subject?.id && !seen.has(c.subject.id)) {
        seen.set(
          c.subject.id,
          c.subject.code ? `${c.subject.name} (${c.subject.code})` : c.subject.name
        );
      }
    }
    return Array.from(seen.entries()).map(([value, label]) => ({ value, label }));
  }, [subjectsData?.data, courses]);

  const isAuthError = error?.response?.status === 401;
  const hasFilters = Boolean(search.trim() || subjectFilter || levelFilter);

  const handleResetFilters = () => {
    setSearch('');
    setSubjectFilter('');
    setLevelFilter('');
    setPage(1);
    syncUrl({ q: '', subject: '', level: '', page: 1 });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">Course Catalog</h1>
          <p className="text-sm text-ink-muted">
            Browse published training courses across subjects, levels, and schedules.
          </p>
        </div>
        {meta && !isLoading && (
          <p className="text-sm font-medium text-ink-muted tabular-nums">
            {meta.total} {meta.total === 1 ? 'course' : 'courses'} available
          </p>
        )}
      </div>

      {isTrainee && recommendedCourses.length > 0 && !hasFilters && page === 1 && (
        <section
          aria-labelledby="recommended-courses-heading"
          className="rounded-card border border-primary-200 bg-primary-50/40 p-4 sm:p-5"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2
              id="recommended-courses-heading"
              className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-primary-800"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Recommended for your skills
            </h2>
            <Link
              href="/trainee/profile"
              className="text-xs font-medium text-primary-700 hover:underline focus:outline-none focus:ring-2 focus:ring-primary-600"
            >
              Update profile skills
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {recommendedCourses.map(rec => (
              <Card key={rec.course.id} className="flex flex-col justify-between bg-surface">
                <CardContent className="space-y-2 p-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {rec.course.subject && (
                      <Badge variant="primary" size="sm">
                        {rec.course.subject.name}
                      </Badge>
                    )}
                    {rec.matchedSkills?.map(skill => (
                      <Badge key={skill} variant="success" size="sm">
                        Matches {skill}
                      </Badge>
                    ))}
                  </div>
                  <h3 className="line-clamp-1 text-sm font-semibold text-ink">
                    <Link
                      href={`${detailBase}/${rec.course.slug || rec.course.id}`}
                      className="hover:text-primary-700 focus:underline focus:outline-none"
                    >
                      {rec.course.title}
                    </Link>
                  </h3>
                  <p className="line-clamp-2 text-xs text-ink-muted">{rec.course.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Input
          label="Search catalog"
          placeholder="Search courses or tags..."
          leftAddon={<Search className="h-4 w-4" />}
          value={search}
          onChange={e => {
            const val = e.target.value;
            setSearch(val);
            setPage(1);
            syncUrl({ q: val, subject: subjectFilter, level: levelFilter, page: 1 });
          }}
          containerClassName="lg:col-span-2"
        />
        <Select
          label="Subject"
          placeholder="All subjects"
          options={subjectOptions}
          value={subjectFilter}
          onChange={e => {
            const val = e.target.value;
            setSubjectFilter(val);
            setPage(1);
            syncUrl({ q: search, subject: val, level: levelFilter, page: 1 });
          }}
        />
        <Select
          label="Level"
          placeholder="All levels"
          options={LEVEL_OPTIONS}
          value={levelFilter}
          onChange={e => {
            const val = e.target.value;
            setLevelFilter(val);
            setPage(1);
            syncUrl({ q: search, subject: subjectFilter, level: val, page: 1 });
          }}
        />
      </div>

      {hasFilters && (
        <div className="flex justify-end">
          <Button size="sm" variant="ghost" onClick={handleResetFilters}>
            Clear filters
          </Button>
        </div>
      )}

      {isAuthError ? (
        <EmptyState
          title="Sign in to browse the course catalog"
          description="Published courses and enrollment details are available to approved portal members."
          action={
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="inline-flex h-10 items-center rounded-control bg-primary-700 px-4 text-sm font-medium text-white hover:bg-primary-800"
              >
                Sign in
              </Link>
              <Link
                href="/signup"
                className="inline-flex h-10 items-center rounded-control border border-surface-border bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-subtle"
              >
                Create account
              </Link>
            </div>
          }
        />
      ) : error ? (
        <div
          role="alert"
          className="rounded-control border border-danger-100 bg-danger-50 p-4 text-sm text-danger-700"
        >
          Unable to load the course catalog right now.{' '}
          <button type="button" onClick={() => refetch()} className="font-semibold underline">
            Retry
          </button>
        </div>
      ) : isLoading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <SkeletonCard key={idx} />
          ))}
        </div>
      ) : courses.length === 0 ? (
        <EmptyState
          title="No matching courses"
          description="Try clearing a filter or searching with another keyword."
          action={
            hasFilters ? (
              <Button size="sm" variant="outline" onClick={handleResetFilters}>
                Reset filters
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {courses.map(course => {
            const thumb = getSafeImageUrl(course.thumbnailUrl);
            const courseHref = `${detailBase}/${course.slug || course.id}`;
            return (
              <Card
                key={course.id}
                className="flex h-full flex-col justify-between overflow-hidden"
              >
                <div>
                  {thumb && (
                    <Image
                      src={thumb}
                      alt={`${course.title} thumbnail`}
                      width={640}
                      height={240}
                      unoptimized
                      loading="lazy"
                      decoding="async"
                      className="h-36 w-full border-b border-surface-border object-cover"
                    />
                  )}
                  <CardHeader className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="primary">
                        {course.subject?.name || 'General'}
                        {course.subject?.code ? ` · ${course.subject.code}` : ''}
                      </Badge>
                      <Badge
                        variant={LEVEL_VARIANT[course.level] || 'neutral'}
                        className="capitalize"
                      >
                        {course.level || 'beginner'}
                      </Badge>
                    </div>
                    <CardTitle className="line-clamp-2 text-lg leading-snug">
                      <Link
                        href={courseHref}
                        className="hover:text-primary-700 focus:underline focus:outline-none"
                      >
                        {course.title}
                      </Link>
                    </CardTitle>
                  </CardHeader>

                  <CardContent className="space-y-3">
                    <p className="line-clamp-2 text-sm text-ink-muted">{course.description}</p>
                    <dl className="space-y-1.5 text-xs text-ink-muted">
                      <div className="flex items-center gap-2">
                        <Calendar
                          className="h-3.5 w-3.5 shrink-0 text-ink-subtle"
                          aria-hidden="true"
                        />
                        <span>{formatDateRange(course.startDate, course.endDate)}</span>
                      </div>
                      <div className="flex items-center gap-2 tabular-nums">
                        <Clock
                          className="h-3.5 w-3.5 shrink-0 text-ink-subtle"
                          aria-hidden="true"
                        />
                        <span>
                          {course.durationHours ? `${course.durationHours} hours` : 'Flexible pace'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 tabular-nums">
                        <Users
                          className="h-3.5 w-3.5 shrink-0 text-ink-subtle"
                          aria-hidden="true"
                        />
                        <span>
                          {course.capacity
                            ? `${course.enrolledCount ?? 0} / ${course.capacity} enrolled`
                            : `${course.enrolledCount ?? 0} enrolled`}
                        </span>
                      </div>
                    </dl>
                  </CardContent>
                </div>

                <CardFooter className="justify-between">
                  <span className="truncate text-xs text-ink-muted">
                    {(course.trainers || []).length > 0
                      ? course.trainers.map(t => t.name || t).join(', ')
                      : 'Trainer TBD'}
                  </span>
                  <Link
                    href={courseHref}
                    className="shrink-0 text-sm font-medium text-primary-700 hover:text-primary-800 hover:underline focus:outline-none focus:ring-2 focus:ring-primary-600"
                  >
                    View course
                  </Link>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      {meta && (
        <Pagination
          page={meta.page}
          totalPages={meta.totalPages}
          total={meta.total}
          limit={meta.limit}
          onPageChange={nextPage => {
            setPage(nextPage);
            syncUrl({ q: search, subject: subjectFilter, level: levelFilter, page: nextPage });
          }}
        />
      )}
    </div>
  );
}

export default CourseCatalogView;
