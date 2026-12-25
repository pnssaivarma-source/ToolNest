import { existsSync } from 'node:fs';
import { defineConfig, devices, firefox, webkit } from '@playwright/test';

function hasInstalledBrowser(executablePath: string): boolean {
  try {
    return Boolean(executablePath) && existsSync(executablePath);
  } catch {
    return false;
  }
}

const enableFirefox = Boolean(process.env.CI) || hasInstalledBrowser(firefox.executablePath());
const enableWebKit = Boolean(process.env.CI) || hasInstalledBrowser(webkit.executablePath());

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'on-first-retry',
    acceptDownloads: true,
  },
  projects: [
    {
      name: 'chromium-desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'chromium-tablet',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 768, height: 1024 },
        hasTouch: true,
      },
    },
    {
      name: 'chromium-mobile',
      use: { ...devices['Pixel 5'] },
    },
    ...(enableFirefox
      ? [
          {
            name: 'firefox-desktop',
            use: {
              ...devices['Desktop Firefox'],
              viewport: { width: 1280, height: 800 },
              launchOptions: {
                firefoxUserPrefs: {
                  // Prevent Firefox from auto-opening .webp downloads in an internal viewer tab
                  // instead of passing them through the standard Save-to-Disk download flow.
                  'browser.download.viewableInternally.enabledTypes': '',
                },
              },
            },
          },
        ]
      : []),
    ...(enableWebKit
      ? [
          {
            name: 'webkit-desktop',
            use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 800 } },
          },
        ]
      : []),
  ],
  webServer: {
    command: 'node scripts/e2e-webserver.mjs',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: process.env.PW_EXTERNAL_SERVER === '1',
    timeout: 300000,
  },
});
