import { defineConfig } from '@playwright/test';
import path from 'node:path';

const root = path.resolve(__dirname, '..');

export default defineConfig({
  testDir: __dirname,
  testMatch: /capture-visual.*\.spec\.ts/,
  timeout: 180_000,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  outputDir: path.join(__dirname, 'playwright-output'),
  use: {
    baseURL: process.env.VISUAL_BASE_URL || 'http://127.0.0.1:8871',
    timezoneId: 'America/Los_Angeles',
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : undefined,
  },
});
