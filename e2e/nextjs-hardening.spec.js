import { expect, test } from '@playwright/test';

const MOCK_USERS = {
  trainee: {
    id: '665f00000000000000000002',
    name: 'Anita Sharma',
    email: 'anita@org.in',
    role: 'trainee',
  },
  trainer: {
    id: '665f00000000000000000003',
    name: 'Rahul Verma',
    email: 'rahul@org.in',
    role: 'trainer',
  },
  admin: {
    id: '665f00000000000000000001',
    name: 'Meera Admin',
    email: 'admin@capacity-connect.local',
    role: 'admin',
  },
};

async function setupApiStubs(page, role) {
  await page.route('**/api/v1/**', async route => {
    const req = route.request();
    const url = req.url();
    const method = req.method();

    if (url.includes('/auth/refresh') || url.includes('/auth/me')) {
      if (!role) {
        return route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({
            success: false,
            error: { code: 'UNAUTHORIZED', message: 'No active session' },
          }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            accessToken: 'pw-memory-token',
            expiresIn: 900,
            user: MOCK_USERS[role],
          },
        }),
      });
    }

    if (url.includes('/notifications/unread-count')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { count: 1 } }),
      });
    }

    if (url.includes('/home')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { featuredCourses: [], announcements: [], featuredResources: [], stats: {} },
        }),
      });
    }

    if (url.includes('/analytics/admin')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            kpis: {
              activeUsers: 857,
              totalEnrollments: 3120,
              certificatesIssued: 540,
              avgScore: 81,
            },
            trends: [],
            bySubject: [],
            topCourses: [],
            feedbackSummary: { avgRating: 4.6, totalCount: 12 },
          },
        }),
      });
    }

    if (method === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: [],
          meta: { page: 1, limit: 20, total: 0, totalPages: 1 },
        }),
      });
    }

    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: {} }),
    });
  });
}

async function assertCleanPage(page, urlPath, { allowUnauthRefresh401 = false } = {}) {
  const consoleErrors = [];
  const pageErrors = [];
  const onConsole = msg => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (allowUnauthRefresh401 && text.includes('status of 401')) return;
      consoleErrors.push(text);
    }
  };
  const onPageError = err => pageErrors.push(err.message);
  page.on('console', onConsole);
  page.on('pageerror', onPageError);

  const response = await page.goto(urlPath, { waitUntil: 'load' });
  expect(response.status()).toBeLessThan(400);

  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator('main').first()).toBeVisible();
  await expect(page.locator('h1').first()).toBeVisible();
  expect(await page.locator('html').getAttribute('lang')).toBe('en');

  const desktopOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth
  );
  expect(desktopOverflow).toBe(false);

  await page.setViewportSize({ width: 360, height: 800 });
  const mobileOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth
  );
  expect(mobileOverflow).toBe(false);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);

  page.off('console', onConsole);
  page.off('pageerror', onPageError);
}

test.describe('Phase M8 Next.js Security, SSR, RBAC & Responsive/a11y Verification', () => {
  test('Public & auth routes return CSP + security headers, SSR content, robots, and sitemap', async ({
    request,
    page,
  }) => {
    const homeRes = await request.get('/');
    expect(homeRes.status()).toBe(200);
    const headers = homeRes.headers();
    expect(headers['content-security-policy']).toContain("default-src 'self'");
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['permissions-policy']).toContain('camera=()');
    expect(headers['x-powered-by']).toBeUndefined();

    const html = await homeRes.text();
    expect(html).toContain('Capacity Connect');

    const robotsRes = await request.get('/robots.txt');
    expect(robotsRes.status()).toBe(200);
    expect(await robotsRes.text()).toContain('Disallow: /admin');

    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    expect(await sitemapRes.text()).toContain('<urlset');

    await setupApiStubs(page, null);
    for (const path of [
      '/',
      '/courses',
      '/help',
      '/login',
      '/signup',
      '/forgot-password',
      '/reset-password',
      '/pending-approval',
      '/verify-email',
      '/certificates/verify',
    ]) {
      await assertCleanPage(page, path, { allowUnauthRefresh401: true });
    }
  });

  test('RBAC middleware enforces unauthenticated redirects and cross-role isolation', async ({
    request,
  }) => {
    for (const protectedPath of ['/trainee/dashboard', '/trainer/dashboard', '/admin/dashboard']) {
      const res = await request.get(protectedPath, { maxRedirects: 0 });
      expect(res.status()).toBe(307);
      expect(res.headers()['location']).toContain(
        `/login?next=${encodeURIComponent(protectedPath)}`
      );
    }

    const matrix = [
      { role: 'trainee', path: '/admin/dashboard', expectLocation: '/trainee/dashboard' },
      { role: 'trainee', path: '/trainer/dashboard', expectLocation: '/trainee/dashboard' },
      { role: 'trainer', path: '/admin/dashboard', expectLocation: '/trainer/dashboard' },
      { role: 'trainer', path: '/trainee/dashboard', expectLocation: '/trainer/dashboard' },
      { role: 'admin', path: '/trainee/dashboard', expectLocation: '/admin/dashboard' },
      { role: 'admin', path: '/trainer/dashboard', expectLocation: '/admin/dashboard' },
    ];

    for (const row of matrix) {
      const res = await request.get(row.path, {
        maxRedirects: 0,
        headers: { Cookie: `cc_auth=1; cc_role=${row.role}` },
      });
      expect(res.status()).toBe(307);
      expect(res.headers()['location']).toContain(row.expectLocation);
    }
  });

  test('Trainee, portal, trainer, and admin routes render cleanly at 360px/1280px with zero console/hydration errors', async ({
    context,
    page,
  }) => {
    await setupApiStubs(page, 'trainee');
    await context.addCookies([
      { name: 'cc_auth', value: '1', url: 'http://localhost:3000' },
      { name: 'cc_role', value: 'trainee', url: 'http://localhost:3000' },
    ]);
    for (const path of [
      '/trainee/dashboard',
      '/trainee/assessments',
      '/trainee/certificates',
      '/profile',
      '/settings',
      '/notifications',
    ]) {
      await assertCleanPage(page, path);
    }

    await setupApiStubs(page, 'trainer');
    await context.addCookies([{ name: 'cc_role', value: 'trainer', url: 'http://localhost:3000' }]);
    for (const path of [
      '/trainer/dashboard',
      '/trainer/questionnaires',
      '/trainer/competency',
      '/trainer/library',
      '/trainer/feedback',
    ]) {
      await assertCleanPage(page, path);
    }

    await setupApiStubs(page, 'admin');
    await context.addCookies([{ name: 'cc_role', value: 'admin', url: 'http://localhost:3000' }]);
    for (const path of [
      '/admin/dashboard',
      '/admin/users',
      '/admin/subjects',
      '/admin/courses',
      '/admin/competency',
      '/admin/announcements',
      '/admin/moderation',
      '/admin/audit-logs',
    ]) {
      await assertCleanPage(page, path);
    }
  });
});
