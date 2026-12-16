import { SCENARIOS } from '../types';
import { buildReport } from './report';
import { summarize } from './summary';
import { makeItem } from './testing';

const survival = {
  firstLaunchAt: Date.UTC(2026, 0, 2, 3, 4),
  launchCount: 7,
  containerMoves: 1,
  items: 2,
  missingFiles: 0,
};
const items = [
  makeItem({ id: 'a', note: 'sleeve\nis cut' }),
  makeItem({
    id: 'b', scenario: 'shoes', verdict: 'reject', format: 'png', webpBytes: null, webpKeptAlpha: null,
  }),
  makeItem({ id: 'c', scenario: 'shoes', verdict: 'fix', format: 'png', webpKeptAlpha: false }),
];

it('summarizes zero items without dividing by zero', () => {
  expect(summarize([])).toEqual({
    total: 0,
    kept: 0,
    keepRate: 0,
    byScenario: SCENARIOS.map((scenario) => ({ scenario, total: 0, kept: 0 })),
    webpTested: 0,
    webpKeptAlpha: 0,
  });
});

it('counts verdicts, scenarios and WebP results', () => {
  const summary = summarize(items);
  expect(summary).toMatchObject({ total: 3, kept: 1, webpTested: 2, webpKeptAlpha: 1 });
  expect(summary.keepRate).toBeCloseTo(1 / 3);
  expect(summary.byScenario).toContainEqual({ scenario: 'shoes', total: 2, kept: 0 });
});

it('writes a readable report', () => {
  const report = buildReport(items, survival);
  expect(report).toContain('Kept: 1 of 3 (33%)');
  expect(report).toContain('WebP kept transparency: 1 of 2 tested');
  expect(report).toContain('First launch: 2026-01-02 03:04 UTC');
  expect(report).toContain('App folder moved: 1');
  expect(report).toContain('PNG 200 KB, WebP 50 KB, transparency kept, stored as webp');
  expect(report).toContain('WebP not available');
  expect(report).toContain('Note: sleeve is cut');
});

it('writes a report without items or launches', () => {
  const report = buildReport([], { ...survival, firstLaunchAt: 0, items: 0 });
  expect(report).toContain('Kept: 0 of 0 (0%)');
  expect(report).toContain('First launch: not recorded');
  expect(report).toContain('None yet');
});
