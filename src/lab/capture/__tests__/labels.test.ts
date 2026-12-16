import { summarize } from '@/lab/storage/summary';
import type { LabItem, Verdict } from '@/lab/types';

import { formatBytes } from '../../format';
import { describeInstance, summaryLine } from '../labels';

const summary = (kept: number, total: number) =>
  summarize(
    Array.from({ length: total }, (_, index) => {
      const verdict: Verdict = index < kept ? 'keep' : 'reject';
      return { verdict, scenario: 'plain', webpKeptAlpha: null } as LabItem;
    }),
  );

it('summarises progress towards the goal', () => {
  expect(summaryLine(summary(14, 18))).toBe('14 of 18 worth keeping, 77%. Goal: 80% of at least 20.');
  expect(summaryLine(summary(16, 20))).toBe('16 of 20 worth keeping, 80%. Goal reached: 80% of at least 20.');
  expect(summaryLine(summary(5, 5))).toContain('100%. Goal: ');
});

it('does not round up to the goal', () => {
  expect(summaryLine(summary(39, 49))).toContain('79%. Goal: ');
});

it('formats file sizes', () => {
  expect(formatBytes(1500)).toBe('2 KB');
  expect(formatBytes(2_340_000)).toBe('2.3 MB');
});

it('describes where an object is', () => {
  const at = (x: number, y: number, coverage = 0.2) =>
    describeInstance({ id: 1, maskUri: '', coverage, bounds: { x, y, width: 0.2, height: 0.2 } });
  expect(at(0, 0)).toBe('top left, 20% of the photo');
  expect(at(0.4, 0.4, 0.001)).toBe('centre, 1% of the photo');
});
