import { expect, test } from '@playwright/test';
import { demo, endConsultation, signIn } from './support';

test.describe('a patient', () => {
  test('sees their consultations, prescriptions and profile', async ({ page }) => {
    await signIn(page, demo.patient);
    await expect(page.getByRole('heading', { name: /chioma/i }).first()).toBeVisible();
    await page.goto('/app/consultations');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.goto('/app/prescriptions');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.goto('/app/profile');
    await expect(page.getByText(/chioma/i).filter({ visible: true }).first()).toBeVisible();
  });

  test('a routine health check: the assistant asks follow-up questions', async ({ page }) => {
    await signIn(page, demo.newPatient);
    await page.getByRole('button', { name: /start now/i }).click();
    await expect(page).toHaveURL(/\/app\/consultations\/[0-9a-f-]{36}$/);
    await page.getByPlaceholder(/describe how you feel/i).fill('I have had a mild headache since yesterday');
    await page.getByRole('button', { name: /^send$/i }).click();
    await expect(page.getByText(/when did this start|when e start/i)).toBeVisible();
    await endConsultation(page);
  });

  test('asking for help says what is missing before sending', async ({ page }) => {
    await signIn(page, demo.patient);
    await page.goto('/app/support/new');
    await page.getByLabel('Subject').fill('Hey');
    await page.getByRole('button', { name: /send request/i }).click();
    await expect(page.getByText(/at least 4 characters/i)).toBeVisible();
  });

  test('signing out ends the session', async ({ page }) => {
    await signIn(page, demo.patient);
    await page.goto('/app/profile');
    await page.getByRole('button', { name: /sign out|log out/i }).first().click();
    await expect(page).not.toHaveURL(/\/app/);
    await page.goto('/app');
    await expect(page).toHaveURL(/\/login$/);
  });
});
