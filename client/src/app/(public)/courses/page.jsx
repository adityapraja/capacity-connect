import { serverFetchJson } from '@/lib/serverApi';
import { CourseCatalogView } from '@/features/courses';

export const metadata = {
  title: 'Course Catalog',
  description:
    'Browse published training courses across subjects, proficiency levels, and schedules.',
};

export default async function CoursesCatalogRoute({ searchParams }) {
  const sp = (await searchParams) || {};
  const q = typeof sp.q === 'string' ? sp.q.trim() : '';
  const subject = typeof sp.subject === 'string' ? sp.subject.trim() : '';
  const level = typeof sp.level === 'string' ? sp.level.trim() : '';
  const page = Number(sp.page) > 0 ? Number(sp.page) : 1;

  const qs = new URLSearchParams({ page: String(page), limit: '12' });
  if (q) qs.set('q', q);
  if (subject) qs.set('subject', subject);
  if (level) qs.set('level', level);

  const res = await serverFetchJson(`/courses/public?${qs.toString()}`, { cache: 'no-store' });
  const initialCatalog =
    res.ok && res.data ? { success: true, data: res.data, meta: res.meta } : null;

  return (
    <CourseCatalogView
      initialCatalog={initialCatalog}
      initialFilters={{ q, subject, level, page }}
    />
  );
}
