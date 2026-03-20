const { defineConfig, devices } = require('@playwright/test');
const dotenv = require('dotenv');

dotenv.config();

const baseURL = process.env.BASE_URL || 'https://namodesi.com/in';
const retries = Number(process.env.PW_RETRIES || '0');
const workers = Number(process.env.PW_WORKERS || '1');

module.exports = defineConfig({
  testDir: './tests/web',
  timeout: 90_000,
  fullyParallel: false,
  retries,
  workers,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'reports/playwright-html' }],
    ['json', { outputFile: 'reports/playwright-report.json' }],
    ['junit', { outputFile: 'reports/playwright-junit.xml' }],
  ],
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    ignoreHTTPSErrors: true,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
