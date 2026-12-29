import { defineConfig } from '@playwright/test';
import { wait } from '../scripts/retry-timeout.js';

export default defineConfig({
  testDir: './tests/UI',
  timeout: wait(30_000),
  expect: { timeout: wait(5_000) },
  use: {
    baseURL: 'http://127.0.0.1:8080/YieldCurves/',
    headless: true,
  },
  webServer: {
    command: 'cmd /c npx serve .. -p 8080',
    port: 8080,
    reuseExistingServer: true,
    timeout: 10_000,
  },
});
