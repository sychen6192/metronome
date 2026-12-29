import { defineConfig, devices } from '@playwright/test'

const PORT = 4174

/**
 * The built app in real browsers: `npm run e2e` (once, `npx playwright install`). Phones run only
 * what differs there: the layout, touch and the share sheet, in files named *.phone.spec.ts.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // A shared CI machine can stall for longer than any metronome schedules ahead.
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/`,
    locale: 'zh-TW',
    trace: 'on-first-retry',
  },
  webServer: {
    // A server of its own, so also beside one from `npm run preview`.
    command: `npx vite build && npx vite preview --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}/`,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], locale: 'zh-TW' }, testIgnore: '**/*.phone.spec.ts' },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], locale: 'zh-TW' }, testIgnore: '**/*.phone.spec.ts' },
    { name: 'webkit', use: { ...devices['Desktop Safari'], locale: 'zh-TW' }, testIgnore: '**/*.phone.spec.ts' },
    { name: 'android', use: { ...devices['Pixel 7'], locale: 'zh-TW' }, testMatch: '**/*.phone.spec.ts' },
    { name: 'iphone', use: { ...devices['iPhone 15'], locale: 'zh-TW' }, testMatch: '**/*.phone.spec.ts' },
  ],
})
