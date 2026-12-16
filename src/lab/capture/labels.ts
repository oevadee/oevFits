import type { CutoutInstance } from 'garment-cutout';

import type { LabSummary, Scenario, Verdict } from '@/lab/types';

import { formatPercent } from '../format';

export const GOAL = { rate: 0.8, garments: 20 };

export const VERDICTS: Record<Verdict, { label: string; mark: string }> = {
  keep: { label: 'Keep', mark: '✓' },
  fix: { label: 'Needs fixing', mark: '!' },
  reject: { label: 'Reject', mark: '×' },
};

export const SCENARIO_LABELS: Record<Scenario, string> = {
  plain: 'Plain',
  'white-on-white': 'White on white',
  black: 'Black',
  patterned: 'Patterned',
  hanger: 'On a hanger',
  shoes: 'Shoes',
  other: 'Other',
};

export function summaryLine({ total, kept, keepRate }: LabSummary): string {
  const goal = `${GOAL.rate * 100}% of at least ${GOAL.garments}`;
  const reached = total >= GOAL.garments && keepRate >= GOAL.rate;
  return `${kept} of ${total} worth keeping, ${formatPercent(keepRate)}. ${reached ? 'Goal reached' : 'Goal'}: ${goal}.`;
}

/** Where an object sits in the photo, so the list makes sense without seeing it. */
export function describeInstance({ bounds, coverage }: CutoutInstance): string {
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  const vertical = y < 1 / 3 ? 'top' : y > 2 / 3 ? 'bottom' : '';
  const horizontal = x < 1 / 3 ? 'left' : x > 2 / 3 ? 'right' : '';
  const place = [vertical, horizontal].filter(Boolean).join(' ') || 'centre';
  return `${place}, ${Math.max(1, Math.round(coverage * 100))}% of the photo`;
}
