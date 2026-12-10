export default function robots() {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin/', '/trainer/', '/trainee/', '/api/', '/settings', '/change-password'],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
