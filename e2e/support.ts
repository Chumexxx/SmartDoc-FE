import { expect, type Page } from '@playwright/test';

/**
 * The demo accounts created by the API's seed (`npm run db:seed`). CI seeds a fresh database with a throwaway
 * password for each run and hands it to the tests as E2E_PASSWORD; it is never stored anywhere.
 */
export const demo = {
  patient: 'patient.chioma',
  newPatient: 'patient.grace',
  doctor: 'dr.musa',
  hospitalAdmin: 'admin.bola',
  admin: 'admin.tunde',
} as const;

export const emailOf = (who: string) => `${who}@demo.smartdoc.ng`;

function password() {
  const pw = process.env.E2E_PASSWORD;
  if (!pw) throw new Error('Set E2E_PASSWORD to the password the API was seeded with (SEED_PASSWORD).');
  return pw;
}

/** Sign in through the real sign-in page, as a person would. */
export async function signIn(page: Page, who: string) {
  await page.goto('/login');
  await page.getByLabel(/^email/i).fill(emailOf(who));
  await page.getByLabel(/^password/i).fill(password());
  await page.getByRole('button', { name: /log in/i }).click();
  await expect(page).toHaveURL(/\/app(\/|$)/);
  // Wait until the app has loaded who is signed in (its page heading shows) before doing anything else.
  await expect(page.getByRole('main').getByRole('heading', { level: 1 }).first()).toBeVisible();
}

/** End the open consultation on this page (tests clean up after themselves: patients may only have a few open). */
export async function endConsultation(page: Page) {
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: /end consultation/i }).click();
  await expect(page.getByText(/this consultation is closed/i)).toBeVisible();
}
