import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

/**
 * Unit and integration tests run in a simulated browser (jsdom). The API is faked with MSW, so tests never need a
 * backend, and any request a test didn't expect fails it. Coverage below the thresholds fails CI.
 */
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    env: { VITE_API_URL: 'http://api.test' },
    testTimeout: 20_000,
    css: false,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/api/schema.d.ts', 'src/main.tsx', 'src/types/**', 'src/**/*.d.ts'],
      reporter: ['text-summary', 'json-summary', 'html'],
      thresholds: { lines: 70, statements: 70, functions: 60, branches: 60 },
    },
  },
});
