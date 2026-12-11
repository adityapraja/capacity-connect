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

  const res = await getPublicCourses({ q, subject, level, page, limit: 12 });
  const initialCatalog =
    res.ok && res.data ? { success: true, data: res.data, meta: res.meta } : null;

  return (
    <CourseCatalogView
      initialCatalog={initialCatalog}
      initialFilters={{ q, subject, level, page }}
    />
  );
}

export default function CoursesCatalogRoute({ searchParams }) {
  return (
    <Suspense fallback={<CoursesLoading />}>
      <CoursesCatalogStream searchParams={searchParams} />
    </Suspense>
  );
}
