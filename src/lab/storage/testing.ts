/** Test helpers only. Never import this from app code. */
import type { LabItem } from '../types';

export function makeItem(overrides: Partial<LabItem> = {}): LabItem {
  const id = overrides.id ?? 'a';
  return {
    id,
    createdAt: 1_000,
    scenario: 'plain',
    verdict: 'keep',
    note: '',
    format: 'webp',
    cutoutPath: `lab/${id}/cutout.webp`,
    thumbnailPath: `lab/${id}/thumbnail.png`,
    originalPath: `lab/${id}/original.jpg`,
    width: 900,
    height: 1200,
    pngBytes: 204_800,
    webpBytes: 51_200,
    webpKeptAlpha: true,
    instanceCount: 1,
    analyzeMs: 320.4,
    renderMs: 80.6,
    ...overrides,
  };
}
