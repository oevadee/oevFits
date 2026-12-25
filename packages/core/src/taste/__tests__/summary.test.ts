import { expect, it } from 'vitest';

import { garment } from '../../outfits/engine/testing';

import type { History, Offer } from '../examples';
import { tasteLines } from '../summary';

const NAVY = { colors: [{ hex: '#1b2a4a', share: 1 }] };
const RED = { colors: [{ hex: '#c0262d', share: 1 }] };
const garments = new Map(
  [garment('navy', 'tshirt', NAVY), garment('red', 'tshirt', RED), garment('pants', 'pants'), garment('shoes', 'shoes')]
    .map((item) => [item.id, item]),
);

/** Wears navy every day and turns red down. */
function history(days: number): History {
  const offers = Array.from({ length: days }, (_, index): Offer[] => {
    const date = `2026-01-${String(index + 1).padStart(2, '0')}`;
    const offer = (top: string, outcome: Offer['outcome']): Offer => ({
      id: `${date}-${top}`, date, outcome, garmentIds: [top, 'pants', 'shoes'], score: 0.5, taste: 0.5,
    });
    return [offer('navy', 'chosen'), offer('red', 'rejected')];
  }).flat();
  return { offers, ratings: new Map(), garments };
}

it('says it needs more days while there is little to learn from', () => {
  expect(tasteLines(history(0))).toEqual([{ text: expect.stringContaining('needs a few more days'), muted: true }]);
  expect(tasteLines(history(2))).toHaveLength(1);
});

it('says what is liked and skipped once there is enough', () => {
  const words = tasteLines(history(12)).map(({ text }) => text);
  expect(words[0]).toBe('Learned from 24 outfits you wore, rated or turned down.');
  expect(words.find((line) => line.startsWith('You tend to like'))).toContain('navy');
  expect(words.find((line) => line.startsWith('You tend to skip'))).toContain('red');
  // Two outfits a day are too few to replay.
  expect(words.join()).not.toContain('Replaying');
});
