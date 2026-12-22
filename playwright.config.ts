import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/smoke',
  use: {
    baseURL: 'http://localhost:5199',
    channel: 'chrome', // uses the installed Chrome, so no browser download is needed
    viewport: { width: 1180, height: 820 },
    serviceWorkers: 'block', // only the app tests need it, and it saves the whole site each time
  },
  webServer: [
    {
      // Tests the built app, so it can run while `npm run dev` is open.
      command: 'npx vite build && npx vite preview --port 5199 --strictPort',
      url: 'http://localhost:5199',
      reuseExistingServer: false,
    },
    {
      // The same files with the relay for linked screens, as Cloudflare serves them.
      command: 'until curl -sf localhost:5199 >/dev/null; do sleep 0.2; done; npx wrangler dev --port 5198',
      url: 'http://localhost:5198/play/',
      reuseExistingServer: false,
    },
  ],
});
