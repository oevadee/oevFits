import type { ActivityItem } from './api';
import { ago, sentenceOf } from './words';

const item = (patch: Partial<ActivityItem>): ActivityItem => ({
  kind: 'hearts', at: '2026-12-18T10:00:00Z', actor: { userId: 'm', username: 'maja.k', displayName: 'Maja', avatarPath: null },
  others: 0, post: null, body: null, commentId: null, ...patch,
});

test.each([
  [item({}), 'Maja liked your fit'],
  [item({ others: 1 }), 'Maja and 1 other liked your fit'],
  [item({ others: 4 }), 'Maja and 4 others liked your fit'],
  [item({ kind: 'request' }), 'Maja wants to be friends'],
  [item({ kind: 'accepted', actor: { userId: 'm', username: 'maja.k', displayName: '', avatarPath: null } }), '@maja.k accepted your request'],
  [item({ kind: 'comment', body: 'Love it' }), 'Maja commented: Love it'],
])('%#', (activity, sentence) => {
  expect(sentenceOf(activity)).toBe(sentence);
});

test('says how long ago in the shortest words', () => {
  const now = Date.parse('2026-12-18T10:00:00Z');
  expect(ago('2026-12-18T09:59:40Z', now)).toBe('now');
  expect(ago('2026-12-18T09:55:00Z', now)).toBe('5m');
  expect(ago('2026-12-18T07:00:00Z', now)).toBe('3h');
  expect(ago('2026-12-16T10:00:00Z', now)).toBe('2d');
  expect(ago('2026-11-20T10:00:00Z', now)).toBe('4w');
});
