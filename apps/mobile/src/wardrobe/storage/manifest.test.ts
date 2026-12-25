import { defaultDetails } from '@oevfits/core/wardrobe/categories';
import type { Garment } from '@oevfits/core/wardrobe/types';

import { backupName, buildManifest, photoPaths, type BackupContent } from './manifest';

const garment: Garment = {
  ...defaultDetails('shoes'),
  id: 'g',
  createdAt: 1,
  updatedAt: 2,
  photo: {
    cutoutPath: 'garments/g/p/cutout.webp',
    thumbnailPath: 'garments/g/p/thumbnail.png',
    originalPath: 'garments/g/p/original.jpg',
    width: 10,
    height: 20,
  },
};
const content: BackupContent = {
  garments: [garment],
  deletedGarments: [{ id: 'd', createdAt: 1, updatedAt: 3, deletedAt: 3, category: 'hoodie', warmth: 3 }],
  outfits: [{
    id: 'o', createdAt: 1, updatedAt: 2, date: '2026-01-02', position: 0, outcome: 'chosen', score: 0.5,
    breakdown: { warmth: 1, taste: 1, colour: 1, freshness: 1, pattern: 1 }, rare: false,
    items: [{ slot: 'shoes', garmentId: 'g' }],
  }],
  wears: [{ id: 'w', createdAt: 1, updatedAt: 2, date: '2026-01-02', outfitId: 'o', weather: null }],
  ratings: [{
    id: 'r', wearId: 'w', createdAt: 1, updatedAt: 2, look: 5, feel: 4, comfort: 3, warmth: 'right', note: 'ok',
  }],
};

it('lists every photo of the garments', () => {
  expect(photoPaths(content.garments)).toEqual([
    'garments/g/p/cutout.webp', 'garments/g/p/thumbnail.png', 'garments/g/p/original.jpg',
  ]);
  expect(photoPaths([])).toEqual([]);
});

it('keeps all data readable after a round trip through JSON', () => {
  const manifest = buildManifest(content, {
    appVersion: '1.2.3',
    exportedAt: new Date(Date.UTC(2026, 0, 2, 3, 4, 5)),
    missingPhotos: ['garments/g/p/original.jpg'],
  });
  expect(JSON.parse(JSON.stringify(manifest))).toEqual({
    format: 'oevfits-backup',
    formatVersion: 3,
    appVersion: '1.2.3',
    exportedAt: '2026-01-02T03:04:05.000Z',
    missingPhotos: ['garments/g/p/original.jpg'],
    ...content,
  });
});

it('names the backup after the local date', () => {
  expect(backupName(new Date(2026, 0, 2, 23, 59))).toBe('oevfits-backup-2026-01-02');
});
