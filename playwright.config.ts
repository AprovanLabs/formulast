import { defineConfig, devices } from '@playwright/test';

const port = 3890;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: `http://127.0.0.1:${port}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] }, grep: /@phone/ },
  ],
  webServer: {
    command: 'node dist/server.mjs',
    url: `http://127.0.0.1:${port}/health`,
    env: { PORT: String(port), RATE_PER_MINUTE: '10000' },
    reuseExistingServer: !process.env.CI,
  },
});
