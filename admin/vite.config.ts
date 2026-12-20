import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Reads EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY from the app's .env, so the
// panel talks to the same project with no setup of its own.
export default defineConfig({
  plugins: [react()],
  envDir: '..',
  envPrefix: ['EXPO_PUBLIC_', 'VITE_'],
  server: { port: 5174, open: true },
});
