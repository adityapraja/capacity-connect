import { Suspense } from 'react';
import { getPublicCourses } from '@/lib/data/public';
import { CourseCatalogView } from '@/features/courses';
import CoursesLoading from './loading.jsx';

export const metadata = {
  title: 'Course Catalog',
  description:
    'Browse published training courses across subjects, proficiency levels, and schedules.',
};

async function CoursesCatalogStream({ searchParams }) {
  const sp = (await searchParams) || {};
  const q = typeof sp.q === 'string' ? sp.q.trim() : '';
  const subject = typeof sp.subject === 'string' ? sp.subject.trim() : '';
  const level = typeof sp.level === 'string' ? sp.level.trim() : '';
  const page = Number(sp.page) > 0 ? Number(sp.page) : 1;

  const qs = new URLSearchParams({ page: String(page), limit: '12' });
  if (q) qs.set('q', q);
  if (subject) qs.set('subject', subject);
  if (level) qs.set('level', level);

  let initialCatalog = null;
  try {
    const res = await getPublicCourses({ q, subject, level, page, limit: 12 });
    initialCatalog = res.ok && res.data ? { success: true, data: res.data, meta: res.meta } : null;
  } catch (error) {
    // During build, API might not be available. Continue with empty initial data.
    console.warn('Course catalog page: Could not fetch initial catalog from API', error.message);
    initialCatalog = null;
  }

  return (
    <Suspense fallback={<CoursesLoading />}>
      <CourseCatalogView
        initialCatalog={initialCatalog}
        initialFilters={{ q, subject, level, page }}
      />
    </Suspense>
  );
}

export default async function CoursesCatalogRoute({ searchParams }) {
  return <CoursesCatalogStream searchParams={searchParams} />;
}
