import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests: the built website (vite preview) against a real API, a real Postgres database seeded with the
 * demo data, and real browsers. CI runs them on every pull request in both repositories (.github/workflows/e2e.yml).
 *
 * Locally: seed the API's database with a password of your choice in the SEED_PASSWORD environment variable, start
 * the API, build the site, then run `npm run test:e2e` with E2E_API_URL set to the API's address and E2E_PASSWORD
 * set to that same seed password.
 */
const CI = !!process.env.CI;
const API = process.env.E2E_API_URL ?? 'http://localhost:4000';
const WEB = 'http://localhost:4173';

export default defineConfig({
  testDir: 'e2e',
  // The tests share one seeded database and some of them change it, so they run one at a time.
  workers: 1,
  fullyParallel: false,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: { baseURL: WEB, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    // The public site and the patient's core screens on a phone-sized screen too.
    { name: 'phone', use: { ...devices['Pixel 7'] }, testMatch: /public|patient/ },
  ],
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: WEB,
    reuseExistingServer: !CI,
    env: { API_PROXY_TARGET: API },
    timeout: 60_000,
  },
});
