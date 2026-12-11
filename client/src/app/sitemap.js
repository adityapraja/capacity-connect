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

  // During build time, API might not be available. Return static routes only.
  // Dynamic routes will be added via the dynamic sitemap endpoint in production.
  return staticRoutes;
}
