import { defineConfig } from '@playwright/test';

const SUPABASE = 'http://127.0.0.1:54997';

/** Builds the app against `e2e/server.mts`, so it needs no database. */
export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  workers: 1, // All tests share what the server knows.
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:3103',
    trace: 'retain-on-failure',
    launchOptions: { executablePath: process.env.CHROME_PATH },
  },
  webServer: [
    { command: 'node e2e/server.mts', url: `${SUPABASE}/reset` },
    {
      command: 'pnpm build && pnpm start --port 3103',
      url: 'http://localhost:3103',
      timeout: 180_000,
      env: { NEXT_PUBLIC_SUPABASE_URL: SUPABASE, NEXT_PUBLIC_SUPABASE_KEY: 'not-used' },
    },
  ],
});
