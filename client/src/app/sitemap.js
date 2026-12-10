import { serverGet } from '@/lib/serverApi';

export const revalidate = 3600;

export default async function sitemap() {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
  const now = new Date();

  const staticRoutes = ['', '/courses', '/certificates/verify', '/help'].map(route => ({
    url: `${siteUrl}${route || '/'}`,
    lastModified: now,
    changeFrequency: route === '/courses' ? 'daily' : 'weekly',
    priority: route === '' ? 1 : 0.8,
  }));

  const courses = (await serverGet('/courses/public?limit=100', { revalidate: 3600 })) || [];
  const courseRoutes = Array.isArray(courses)
    ? courses.map(course => ({
        url: `${siteUrl}/courses/${course.slug || course.id}`,
        lastModified: course.updatedAt ? new Date(course.updatedAt) : now,
        changeFrequency: 'weekly',
        priority: 0.7,
      }))
    : [];

  return [...staticRoutes, ...courseRoutes];
}
