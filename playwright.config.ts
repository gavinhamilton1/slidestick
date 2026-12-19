import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/smoke',
  use: {
    baseURL: 'http://localhost:5199',
    channel: 'chrome', // uses the installed Chrome, so no browser download is needed
    viewport: { width: 1180, height: 820 },
  },
  webServer: {
    // Tests the built app, so it can run while `npm run dev` is open.
    command: 'npx vite build && npx vite preview --port 5199 --strictPort',
    url: 'http://localhost:5199',
    reuseExistingServer: false,
  },
});
