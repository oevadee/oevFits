import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Reads EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY from the app's .env, so the
// site talks to the same project with no setup of its own. `@/` is the app's own src, for the plain
// TypeScript that both share (categories, types); nothing from React Native comes in.
export default defineConfig({
  plugins: [react()],
  envDir: '..',
  envPrefix: ['EXPO_PUBLIC_', 'VITE_'],
  resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
  server: { port: 5174, open: true },
});
