import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';
import { defineConfig, devices } from '@playwright/test';

const API_PORT = 4000;
const WEB_PORT = 4001;
const API_URL = `http://localhost:${API_PORT}`;
const WEB_URL = `http://localhost:${WEB_PORT}`;

const testEnv = parseEnv(readFileSync(path.join(__dirname, '../api/.env.test'), 'utf8'));

export const apiEnv: Record<string, string> = {
  ...(testEnv as Record<string, string>),
  DATABASE_URL: process.env.E2E_DATABASE_URL ?? testEnv.DATABASE_URL!.replace(/\/taskflow_test(\?|$)/, '/taskflow_e2e$1'),
  REDIS_URL: process.env.E2E_REDIS_URL ?? 'redis://localhost:6379/2',
  PORT: String(API_PORT),
  WEB_URL,
  LOG_LEVEL: 'warn',
  RATE_LIMIT_ENABLED: 'false',
};

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: WEB_URL,
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npm run start --prefix ../api',
      url: `${API_URL}/health/live`,
      env: apiEnv,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `npx next start -p ${WEB_PORT}`,
      url: `${WEB_URL}/login`,
      env: { API_URL },
      reuseExistingServer: !process.env.CI,
    },
  ],
});
