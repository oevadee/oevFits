import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

// The add-a-piece page runs MediaPipe, which fetches its WebAssembly at run time from a folder we name.
// It comes from our own origin (/vendor/...) rather than a CDN, and is only downloaded when someone
// adds a piece. Runs before `dev` and `build`.
const from = join(dirname(createRequire(import.meta.url).resolve('@mediapipe/tasks-vision')), 'wasm');
const to = join(import.meta.dirname, '../public/vendor/mediapipe');

mkdirSync(to, { recursive: true });
for (const file of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) copyFileSync(join(from, file), join(to, file));
