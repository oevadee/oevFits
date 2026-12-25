// Removes packages in node_modules that pnpm didn't put there.
// npm nests packages (e.g. node_modules/expo/node_modules/@expo/metro-config)
// and pnpm's hoisted linker leaves those folders alone, so an old npm copy
// can shadow the version in pnpm-lock.yaml. pnpm records every folder it
// placed in node_modules/.modules.yaml; anything else is a leftover.
import { existsSync, lstatSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = process.cwd();
const modulesFile = join(root, 'node_modules', '.modules.yaml');
if (!existsSync(modulesFile)) process.exit(0);

let state;
try {
  state = JSON.parse(readFileSync(modulesFile, 'utf8'));
} catch {
  process.exit(0);
}
if (!state.hoistedLocations) process.exit(0);

const placed = new Set();
for (const dirs of Object.values(state.hoistedLocations)) {
  for (const dir of dirs) placed.add(dir.split('/').join(sep));
}

const removed = [];
function walk(modulesDir) {
  for (const name of readdirSync(modulesDir)) {
    if (name.startsWith('.')) continue;
    const full = join(modulesDir, name);
    if (!statSync(full).isDirectory()) continue;
    if (name.startsWith('@')) {
      for (const sub of readdirSync(full)) visit(join(full, sub));
    } else {
      visit(full);
    }
  }
}
function visit(pkgDir) {
  // Workspace packages, such as apps/web/, are links that pnpm makes: leave them be.
  if (lstatSync(pkgDir).isSymbolicLink()) return;
  if (!statSync(pkgDir).isDirectory()) return;
  const rel = relative(root, pkgDir);
  if (!placed.has(rel)) {
    rmSync(pkgDir, { recursive: true, force: true });
    removed.push(rel);
    return;
  }
  const nested = join(pkgDir, 'node_modules');
  if (existsSync(nested)) walk(nested);
}

walk(join(root, 'node_modules'));
if (removed.length) {
  console.log(`Removed ${removed.length} package(s) pnpm did not install:`);
  for (const rel of removed.slice(0, 20)) console.log(`  ${rel}`);
  if (removed.length > 20) console.log(`  ...and ${removed.length - 20} more`);
}
