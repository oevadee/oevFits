import { garment, weather } from '@oevfits/core/outfits/engine/testing';

import { resetSync, setSync } from '@/sync/ui/testing';

import * as api from '../api';
import { resetSharedDays, shareDay, unshareDay } from '../shared';

jest.mock('@/sync', () => {
  const sync = jest.requireActual('@/sync/ui/testing').sync;
  return {
    ...sync,
    postFiles: {
      upload: jest.fn(async (path: string) => `me/${path}`),
      remove: jest.fn(async () => {}),
      sign: jest.fn(async () => new Map()),
    },
  };
});
jest.mock('expo-file-system', () => ({ File: class { delete() {} } }));
jest.mock('@/wardrobe/storage', () => ({ resolveUri: (path: string) => `file:///documents/${path}` }));
jest.mock('../prepare', () => ({
  prepareCutout: jest.fn(async (path: string) => ({ uri: `file:///cache/${path}.webp`, width: 600, height: 720 })),
  preparePhoto: jest.fn(async () => ({ uri: 'file:///cache/photo.jpg', width: 1080, height: 1440 })),
  discard: jest.fn(),
}));
jest.mock('../api', () => ({
  ...jest.requireActual('../api'),
  fetchSharedDays: jest.fn(async () => new Map()),
  sharePost: jest.fn(async () => ({ id: 'post-1', stale: ['me/old/0.webp'] })),
  unsharePost: jest.fn(async () => ['me/a/0.webp']),
}));

const { postFiles } = jest.requireMock('@/sync') as { postFiles: Record<'upload' | 'remove', jest.Mock> };
const sharePost = api.sharePost as jest.Mock;

const outfit = [
  garment('tee', 'tshirt', { colors: [{ hex: '#112233', share: 0.8 }], name: 'Old favourite' }),
  garment('jeans', 'pants'),
  garment('sneakers', 'shoes'),
];

beforeEach(() => {
  resetSync({ email: 'me@example.com', checked: true });
  setSync({ email: 'me@example.com' });
  resetSharedDays();
  jest.clearAllMocks();
});

test('shares copies of the cutouts with what Steal the look needs, and nothing that names the clothes', async () => {
  expect(await shareDay({ date: '2026-12-18', garments: outfit, weather: weather(4) })).toBe('ok');
  expect(postFiles.upload).toHaveBeenCalledTimes(3);
  const [{ date, items, weather: shared, photoPath }] = sharePost.mock.calls[0];
  expect(date).toBe('2026-12-18');
  expect(photoPath).toBeNull();
  expect(shared).toEqual({ feelsDay: 4, text: 'Feels like 4° \u00B7 Dry' });
  expect(items[0]).toEqual({
    slot: 'base', category: 'tshirt', colors: [{ hex: '#112233', share: 0.8 }], pattern: 'solid', warmth: expect.any(Number),
    path: expect.stringMatching(/^me\/2026-12-18-.+\/0\.webp$/), width: 600, height: 720,
  });
  expect(JSON.stringify(items)).not.toMatch(/Old favourite|tee/);
  // What the day used before goes.
  expect(postFiles.remove).toHaveBeenCalledWith(['me/old/0.webp']);
});

test('adds a photo, keeps it when the outfit is shared again, and removes it on request', async () => {
  await shareDay({ date: '2026-12-18', garments: outfit, weather: null, photo: { uri: 'file:///camera.jpg' } });
  expect(sharePost.mock.calls[0][0].photoPath).toMatch(/\/photo\.jpg$/);
  await shareDay({ date: '2026-12-18', garments: outfit, weather: null });
  expect(sharePost.mock.calls[1][0].photoPath).toBe(sharePost.mock.calls[0][0].photoPath);
  await shareDay({ date: '2026-12-18', garments: outfit, weather: null, photo: null });
  expect(sharePost.mock.calls[2][0].photoPath).toBeNull();
});

test('cleans up what it uploaded when sharing fails', async () => {
  sharePost.mockRejectedValueOnce(new Error('boom'));
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  expect(await shareDay({ date: '2026-12-18', garments: outfit, weather: null })).toBe('failed');
  expect(postFiles.remove).toHaveBeenCalledWith(expect.arrayContaining([expect.stringMatching(/0\.webp$/)]));
});

test('unsharing deletes the files of the post', async () => {
  expect(await unshareDay('2026-12-18')).toBe('ok');
  expect(postFiles.remove).toHaveBeenCalledWith(['me/a/0.webp']);
});
