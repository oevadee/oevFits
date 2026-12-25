import { formatBytes } from './format';

it('formats file sizes', () => {
  expect(formatBytes(1500)).toBe('2 KB');
  expect(formatBytes(2_340_000)).toBe('2.3 MB');
});
