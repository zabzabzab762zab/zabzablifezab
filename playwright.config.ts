import { defineConfig, devices } from '@playwright/test';

// Uses the locally installed Chrome. WebKit (Safari engine) cannot be downloaded in this
// build environment: real-Safari checks are done on the iPhone itself (see TESTS.md).
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  use: {
    baseURL: 'http://localhost:4173/zabzablifezab/',
    launchOptions: { executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome' },
    acceptDownloads: true,
  },
  webServer: {
    command: 'BASE_PATH=/zabzablifezab/ npx vite build && npx vite preview --port 4173 --strictPort --base /zabzablifezab/',
    url: 'http://localhost:4173/zabzablifezab/',
    reuseExistingServer: true,
    timeout: 120_000,
  },
  projects: [
    { name: 'iphone-13', use: { ...devices['iPhone 13'], browserName: 'chromium', defaultBrowserType: 'chromium' } },
    { name: 'iphone-se', use: { ...devices['iPhone SE'], browserName: 'chromium', defaultBrowserType: 'chromium' } },
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
  ],
});
