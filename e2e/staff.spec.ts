import { expect, test } from '@playwright/test';
import { demo, signIn } from './support';

test.describe('staff', () => {
  test('a hospital administrator sees their dashboard and their doctors', async ({ page }) => {
    await signIn(page, demo.hospitalAdmin);
    await expect(page.getByText('Emergency (active)')).toBeVisible();
    await page.goto('/app/hospital/team');
    await expect(page.getByText(/Musa/).first()).toBeVisible();
  });

  test('a SmartDoc administrator can find a user and read the audit trail', async ({ page }) => {
    await signIn(page, demo.admin);
    await page.goto('/app/admin/users');
    await page.getByRole('textbox', { name: /search/i }).fill('chioma');
    await expect(page.getByText(/Chioma/).first()).toBeVisible();
    await page.goto('/app/admin/audit');
    await expect(page.getByText(/auth\.login|signed in/i).first()).toBeVisible();
  });
});

test.describe('role boundaries', () => {
  test('a patient cannot open staff pages', async ({ page }) => {
    await signIn(page, demo.patient);
    for (const path of ['/app/admin/users', '/app/hospital/team', '/app/patients']) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/app$/);
    }
  });

  test('the API refuses a patient’s token on admin endpoints, whatever the website shows', async ({ page }) => {
    await signIn(page, demo.patient);
    const status = await page.evaluate(async () => {
      const refresh = await fetch('/api/v1/auth/refresh', { method: 'POST', credentials: 'include' });
      const { accessToken } = (await refresh.json()) as { accessToken: string };
      const res = await fetch('/api/v1/admin/users', { headers: { Authorization: `Bearer ${accessToken}` } });
      return res.status;
    });
    expect(status).toBe(403);
  });
});
