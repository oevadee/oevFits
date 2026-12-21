import { copyFileSync, createReadStream, existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const require = createRequire(import.meta.url);
// Neither package exports its package.json, so walk up from its entry file to the package root.
function packageDir(name: string): string {
  let dir = dirname(require.resolve(name));
  while (!existsSync(join(dir, 'package.json')) || !dir.replaceAll('\\', '/').endsWith(name)) dir = dirname(dir);
  return dir;
}

// The cutout test page runs MediaPipe, which fetches its WebAssembly at run time from a folder we name.
// It comes from our own origin (/vendor/...) rather than a CDN, and is only downloaded when someone uses
// that page. (ONNX Runtime's wasm needs nothing here: Vite bundles it as an asset.)
const VENDOR: Record<string, string> = {
  'mediapipe/vision_wasm_internal.js': join(packageDir('@mediapipe/tasks-vision'), 'wasm/vision_wasm_internal.js'),
  'mediapipe/vision_wasm_internal.wasm': join(packageDir('@mediapipe/tasks-vision'), 'wasm/vision_wasm_internal.wasm'),
};

function vendorWasm(): Plugin {
  let outDir = 'dist';
  return {
    name: 'vendor-wasm',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const file = VENDOR[(request.url ?? '').split('?')[0]!.replace(/^\/vendor\//, '')];
        if (!request.url?.startsWith('/vendor/') || !file) return next();
        response.setHeader('Content-Type', file.endsWith('.wasm') ? 'application/wasm' : 'text/javascript');
        createReadStream(file).pipe(response);
      });
    },
    closeBundle() {
      for (const [to, from] of Object.entries(VENDOR)) {
        const target = join(outDir, 'vendor', to);
        mkdirSync(dirname(target), { recursive: true });
        copyFileSync(from, target);
      }
    },
  };
}

// Reads EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY from the app's .env, so the
// site talks to the same project with no setup of its own. `@/` is the app's own src, for the plain
// TypeScript that both share (categories, types); nothing from React Native comes in.
export default defineConfig({
  plugins: [react(), vendorWasm()],
  envDir: '..',
  envPrefix: ['EXPO_PUBLIC_', 'VITE_'],
  resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
  server: { port: 5174, open: true },
});
