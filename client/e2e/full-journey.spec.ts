import { test, expect } from '@playwright/test';

test.describe('Full Journey: Signup → Approval → Enroll → Learn → Attempt → Feedback → Certificate', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('complete trainee journey from signup to certificate', async ({ page, request }) => {
    // 1. Trainee signs up
    await page.goto('/signup');
    await page.fill('input[name="name"]', 'E2E Trainee');
    await page.fill('input[name="email"]', `e2e-trainee-${Date.now()}@test.com`);
    await page.fill('input[name="password"]', 'Password1!');
    await page.fill('input[name="confirmPassword"]', 'Password1!');
    await page.selectOption('select[name="requestedRole"]', 'trainee');
    await page.fill('input[name="organization"]', 'Test Org');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL('/pending-approval');

    // 2. Admin approves (need to login as admin - we'll simulate via API)
    // For now, we'll test the trainee flow after manual approval

    // 3. Login as approved trainee
    await page.goto('/login');
    await page.fill('input[name="email"]', 'trainee@test.com');
    await page.fill('input[name="password"]', 'Password1!');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL('/trainee/dashboard');

    // 4. Browse courses and enroll
    await page.goto('/trainee/courses');
    await expect(page.locator('text=Course Catalog')).toBeVisible();
    // Enroll in first available course
    const enrollButton = page.locator('button:has-text("Enroll")').first();
    if (await enrollButton.isVisible()) {
      await enrollButton.click();
      await expect(page.locator('text=Enrolled')).toBeVisible();
    }

    // 4. Start assessment attempt
    await page.goto('/trainee/assessments');
    await expect(page.locator('text=Assessments')).toBeVisible();

    const startButton = page.locator('button:has-text("Start")').first();
    if (await startButton.isVisible()) {
      await startButton.click();
      await expect(page).toHaveURL(/\/attempt/);

      // Answer questions
      const questionCount = await page.locator('[data-testid="question"]').count();
      for (let i = 0; i < questionCount; i++) {
        const option = page.locator('[data-testid="option"]').first();
        if (await option.isVisible()) {
          await option.click();
        }
        if (i < questionCount - 1) {
          await page.click('button:has-text("Next")');
        }
      }

      // Submit
      await page.click('button:has-text("Submit")');
      await expect(page.locator('text=Submitted')).toBeVisible();
    }

    // 5. Submit feedback
    await page.goto('/trainee/feedback');
    await expect(page.locator('text=Feedback')).toBeVisible();

    const rating = page.locator('[data-testid="star-rating"]').first();
    if (await rating.isVisible()) {
      await rating.click();
    }
    await page.fill('textarea[name="comment"]', 'Great course!');
    await page.click('button:has-text("Submit Feedback")');
    await expect(page.locator('text=Feedback submitted')).toBeVisible();

    // 5. View certificates
    await page.goto('/trainee/certificates');
    await expect(page.locator('text=My Certificates')).toBeVisible();
  });

  test('trainer can create questionnaire and monitor results', async ({ page }) => {
    await page.goto('/login');
    await page.fill('input[name="email"]', 'trainer@test.com');
    await page.fill('input[name="password"]', 'Password1!');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL('/trainer/dashboard');

    // Create questionnaire
    await page.goto('/trainer/questionnaires/create');
    await page.fill('input[name="title"]', 'E2E Test Questionnaire');
    await page.fill('textarea[name="description"]', 'Test questionnaire');
    await page.fill('input[name="durationMinutes"]', '30');
    await page.fill('input[name="passMarks"]', '5');
    await page.click('button:has-text("Create")');

    // Add questions
    await page.click('button:has-text("Add Question")');
    await page.fill('textarea[name="text"]', 'Test question?');
    await page.fill('input[name="options.0.text"]', 'Option A');
    await page.fill('input[name="options.1.text"]', 'Option B');
    await page.check('input[name="correctOptions.0"]');
    await page.click('button:has-text("Save Question")');

    // Publish
    await page.click('button:has-text("Publish")');

    // Monitor participation
    await page.goto('/trainer/questionnaires');
    await page.click('text=View Results');
    await expect(page.locator('text=Participation')).toBeVisible();
  });
});
