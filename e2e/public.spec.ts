import { expect, test } from '@playwright/test';
import { demo, emailOf } from './support';

test.describe('the public website', () => {
  test('home, about, privacy and terms load, with no language picker', async ({ page }) => {
    for (const path of ['/', '/about', '/privacy', '/terms']) {
      const res = await page.goto(path);
      expect(res?.ok()).toBe(true);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByRole('combobox', { name: /language/i })).toHaveCount(0);
    }
  });

  test('the API is reachable through the site', async ({ request }) => {
    const res = await request.get('/api/v1/auth/options');
    expect(res.ok()).toBe(true);
  });

  test('a wrong password is explained and does not sign in', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/^email/i).fill(emailOf(demo.patient));
    await page.getByLabel(/^password/i).fill('not-the-password-1A!');
    await page.getByRole('button', { name: /log in/i }).click();
    await expect(page.getByText(/incorrect|invalid|wrong/i).first()).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('app pages need a sign-in', async ({ page }) => {
    await page.goto('/app/consultations');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('the help centre and contact form work without an account', async ({ page }) => {
    await page.goto('/help');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.goto('/contact');
    await page.getByRole('button', { name: /send message/i }).click();
    // Says what is missing rather than silently refusing.
    await expect(page.getByText(/your name|required|add/i).first()).toBeVisible();
  });
});
