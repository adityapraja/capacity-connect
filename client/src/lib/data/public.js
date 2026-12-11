import { serverFetchJson, serverGet } from '@/lib/serverApi';

export const PUBLIC_CACHE_TAGS = {
  home: 'home',
  courses: 'courses',
  course: id => `course:${id}`,
};

export async function getHomeData() {
  return serverGet('/home', {
    revalidate: 60,
    tags: [PUBLIC_CACHE_TAGS.home, PUBLIC_CACHE_TAGS.courses],
  });
}

export async function getPublicCourses({
  q = '',
  subject = '',
  level = '',
  page = 1,
  limit = 12,
} = {}) {
  const qs = new URLSearchParams({
    page: String(Number(page) > 0 ? Number(page) : 1),
    limit: String(limit),
  });
  if (q) qs.set('q', q);
  if (subject) qs.set('subject', subject);
  if (level) qs.set('level', level);

  return serverFetchJson(`/courses/public?${qs.toString()}`, {
    cache: 'no-store',
  });
}

export async function getPublicCourseById(id) {
  return serverFetchJson(`/courses/public/${encodeURIComponent(id)}`, {
    revalidate: 60,
    tags: [PUBLIC_CACHE_TAGS.courses, PUBLIC_CACHE_TAGS.course(id)],
  });
}

export async function verifyCertificateByCode(code) {
  return serverFetchJson(`/certificates/verify/${encodeURIComponent(code)}`, {
    cache: 'no-store',
  });
}
