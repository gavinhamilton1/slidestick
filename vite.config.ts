import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Listen on every interface so a tablet on the same network can connect.
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
