import { makeItem } from '@/lab/storage/testing';

import { defaultDetails } from '../categories';
import type { Garment } from '../types';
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
  labItems: [makeItem()],
  outfits: [{
    id: 'o', createdAt: 1, updatedAt: 2, date: '2026-01-02', position: 0, outcome: 'chosen', score: 0.5,
    breakdown: { warmth: 1, taste: 1, colour: 1, freshness: 1, pattern: 1 }, rare: false,
    items: [{ slot: 'shoes', garmentId: 'g' }],
  }],
  wears: [{ id: 'w', createdAt: 1, updatedAt: 2, date: '2026-01-02', outfitId: 'o', weather: null }],
};

it('lists every photo of garments and lab items', () => {
  expect(photoPaths(content)).toEqual([
    'garments/g/p/cutout.webp', 'garments/g/p/thumbnail.png', 'garments/g/p/original.jpg',
    'lab/a/cutout.webp', 'lab/a/thumbnail.png', 'lab/a/original.jpg',
  ]);
  expect(photoPaths({ garments: [], labItems: [] })).toEqual([]);
});

it('keeps all data readable after a round trip through JSON', () => {
  const manifest = buildManifest(content, {
    appVersion: '1.2.3',
    exportedAt: new Date(Date.UTC(2026, 0, 2, 3, 4, 5)),
    missingPhotos: ['lab/a/original.jpg'],
  });
  expect(JSON.parse(JSON.stringify(manifest))).toEqual({
    format: 'oevfits-backup',
    formatVersion: 2,
    appVersion: '1.2.3',
    exportedAt: '2026-01-02T03:04:05.000Z',
    missingPhotos: ['lab/a/original.jpg'],
    ...content,
  });
});

it('names the backup after the local date', () => {
  expect(backupName(new Date(2026, 0, 2, 23, 59))).toBe('oevfits-backup-2026-01-02');
});
