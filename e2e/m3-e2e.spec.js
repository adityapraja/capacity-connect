import { expect, test } from '@playwright/test';

async function loginAs(page, email, password = 'Password1!') {
  await page.goto('/login');
  await page.getByLabel(/Email/i).fill(email);
  await page.getByLabel(/Password/i).fill(password);
  await page.getByRole('button', { name: /Sign in/i }).click();
}

test.describe('Capacity Connect Real-Browser E2E Flows', () => {
  test('Public home, course catalog, signup password meter, and pending account gate', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByText('Capacity Connect').first()).toBeVisible();
    await expect(page.getByText('Data Analytics 101').first()).toBeVisible();

    await page.getByRole('link', { name: 'Courses', exact: true }).click();
    await expect(page).toHaveURL(/\/courses/);
    await expect(page.getByRole('heading', { name: 'Cyber Hygiene Essentials' })).toBeVisible();

    await page.getByRole('link', { name: 'Sign up' }).click();
    await expect(page).toHaveURL('/signup');

    await page.getByLabel(/Full name/i).fill('E2E Learner');
    await page.getByLabel(/Email/i).fill(`e2e-${Date.now()}@org.in`);
    await page.getByLabel(/Organization/i).fill('QA Directorate');

    const passwordInput = page.locator('input[type="password"]');
    await passwordInput.fill('abc');
    await expect(page.getByText('Weak')).toBeVisible();
    await passwordInput.fill('StrongPass1!');
    await expect(page.getByText('Strong')).toBeVisible();

    await page.getByRole('button', { name: /Submit registration/i }).click();
    await expect(page).toHaveURL('/pending-approval');

    await loginAs(page, 'pending@org.in');
    await expect(page.getByRole('alert')).toContainText(/awaiting approval/i);

    await page.goto('/certificates/verify/A1B2C3D4E5F6');
    await expect(page.getByRole('heading', { name: 'Certificate Valid' })).toBeVisible();
    await expect(page.getByText('CERT-2026-000001')).toBeVisible();
  });

  test('Admin analytics dashboard renders KPIs, charts, filters, CSV/PDF downloads, and pending approvals', async ({
    page,
  }) => {
    await loginAs(page, 'admin@capacity-connect.local');
    await expect(page).toHaveURL('/admin/dashboard');

    await expect(page.getByRole('heading', { name: 'Admin analytics dashboard' })).toBeVisible();
    await expect(page.getByText('857')).toBeVisible();
    await expect(page.getByText('3120')).toBeVisible();
    await expect(page.getByText('Enrollment & completion trends')).toBeVisible();
    await expect(page.getByText('4.6 / 5')).toBeVisible();

    await page.getByLabel(/Group by/i).selectOption('month');
    await page.getByLabel(/Report type/i).selectOption('users');

    const [csvDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Export CSV/i }).click(),
    ]);
    expect(csvDownload.suggestedFilename()).toContain('users-report.csv');

    const [pdfDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Export PDF/i }).click(),
    ]);
    expect(pdfDownload.suggestedFilename()).toContain('users-report.pdf');

    await page.getByRole('link', { name: 'Pending Approvals' }).click();
    await expect(page).toHaveURL('/admin/users/pending');
    await expect(page.getByText('Pending User')).toBeVisible();

    await page.getByRole('link', { name: 'Audit Logs' }).click();
    await expect(page).toHaveURL('/admin/audit-logs');
    await expect(page.getByRole('heading', { name: /Audit logs/i })).toBeVisible();
  });

  test('Trainee notifications bell, profile builder, and unified account settings flow', async ({
    page,
  }) => {
    await loginAs(page, 'anita@org.in');
    await expect(page).toHaveURL('/trainee/dashboard');

    const bell = page.getByRole('link', { name: /Notifications, 1 unread/i });
    await expect(bell).toBeVisible();
    await bell.click();

    await expect(page).toHaveURL('/notifications');
    await expect(page.getByText('Account approved')).toBeVisible();
    await page.getByRole('button', { name: 'Unread' }).click();
    await page.getByRole('button', { name: /Mark read/i }).click();
    await expect(page.getByText('0 unread')).toBeVisible();

    await page.getByRole('link', { name: 'Account Settings' }).click();
    await expect(page).toHaveURL('/settings');
    await expect(page.getByRole('heading', { name: 'Account settings' })).toBeVisible();
    await expect(page.getByText('anita@org.in')).toBeVisible();
    await expect(page.getByRole('link', { name: /Edit Profile/i })).toBeVisible();

    await page.getByRole('link', { name: /Edit Profile/i }).click();
    await expect(page).toHaveURL('/profile');
    await expect(page.getByRole('progressbar', { name: /Profile completeness/i })).toBeVisible();

    await page.getByRole('link', { name: 'Certificates' }).click();
    await expect(page).toHaveURL('/trainee/certificates');
    await expect(page.getByRole('heading', { name: 'My Certificates' })).toBeVisible();
    await expect(page.getByText('Total earned: 1')).toBeVisible();
    await expect(page.getByRole('table').getByText('CERT-2026-000001')).toBeVisible();
  });
});
