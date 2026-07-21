import * as os from 'node:os';
import * as path from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';

// Load .env before config is evaluated (secrets, BASE_URL, EMAIL_DOMAIN, …).
dotenv.config({ path: path.resolve(__dirname, '.env') });

const BASE_URL = process.env.BASE_URL;
if (!BASE_URL) {
  throw new Error('BASE_URL is not set — copy .env.example to .env and set the stage origin.');
}
// CDP port so the Stagehand AI self-heal can connect to (and drive) the SAME browser
// as the Playwright test. Single worker keeps this port and real bookings serial.
const CDP_PORT = process.env.CDP_PORT || '9222';

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',

  // Never leak a committed test.only into CI; give flaky live steps a retry there.
  forbidOnly: !!process.env.CI,
  fullyParallel: false,
  retries: process.env.CI ? 2 : 0,
  // Serial: one CDP port shared with Stagehand, and real bookings must not run in parallel.
  workers: 1,

  // Allure-first. NOTE: `detail: true` is a DELIBERATE project deviation from the skill
  // default (`detail: false`) — the project logs low-level pw:api steps on purpose
  // (needed so AI `act()` sub-actions show up). Do not "fix" this back to false.
  // Never pass `--reporter=` on the CLI — it disables Allure.
  reporter: process.env.CI
    ? [
        ['line'],
        [
          'allure-playwright',
          {
            resultsDir: 'allure-results',
            detail: true,
            suiteTitle: true,
            environmentInfo: {
              OS: os.platform(),
              Node: process.version,
              Environment: process.env.TEST_ENV || 'stage',
            },
          },
        ],
        ['github'],
      ]
    : [
        ['line'],
        [
          'allure-playwright',
          {
            resultsDir: 'allure-results',
            detail: true,
            suiteTitle: true,
            environmentInfo: {
              OS: os.platform(),
              Node: process.version,
              Environment: process.env.TEST_ENV || 'stage',
            },
          },
        ],
      ],

  timeout: 90_000,
  expect: { timeout: 10_000 },

  use: {
    // Testing a DEPLOYED environment — no webServer. START_URL is used directly by the
    // quiz flow (Phase 3); baseURL supports any relative navigation.
    baseURL: BASE_URL,
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    trace: process.env.CI ? 'on-first-retry' : 'off',
    screenshot: process.env.CI ? 'only-on-failure' : 'off',
    video: process.env.CI ? 'retain-on-failure' : 'off',
    locale: 'uk-UA',
    // Expose a CDP endpoint on this browser so Stagehand can attach to it (see ai/stagehand.ts).
    launchOptions: { args: [`--remote-debugging-port=${CDP_PORT}`] },
  },

  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
