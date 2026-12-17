import { getDb } from '@/db/db';
import { isId, isTime, toPhoto, type Fields } from '@/wardrobe/storage/validate';

import { SCENARIOS, type LabItem, type Verdict } from '../types';
import { insertItem } from './items';

const VERDICTS: readonly Verdict[] = ['keep', 'fix', 'reject'];
const amount = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;

/** Reads an item from a backup. Null when it cannot be used. */
export function parseLabItem(value: Fields): LabItem | null {
  const { id, createdAt, webpBytes, webpKeptAlpha } = value;
  const photo = toPhoto('lab', value);
  if (!isId(id) || !isTime(createdAt) || !photo) return null;
  return {
    id,
    createdAt,
    scenario: SCENARIOS.find((scenario) => scenario === value.scenario) ?? 'other',
    verdict: VERDICTS.find((verdict) => verdict === value.verdict) ?? 'keep',
    note: typeof value.note === 'string' ? value.note : '',
    format: photo.cutoutPath.endsWith('.webp') ? 'webp' : 'png',
    ...photo,
    pngBytes: Math.round(amount(value.pngBytes)),
    webpBytes: typeof webpBytes === 'number' ? Math.round(amount(webpBytes)) : null,
    webpKeptAlpha: typeof webpKeptAlpha === 'boolean' ? webpKeptAlpha : null,
    instanceCount: Math.round(amount(value.instanceCount)),
    analyzeMs: amount(value.analyzeMs),
    renderMs: amount(value.renderMs),
  };
}

/** Saves an item whose files are already in place. Throws when the id is taken. */
export async function insertRestoredItem(item: LabItem): Promise<void> {
  await insertItem(await getDb(), item);
}

export { notifyLabItems } from './store';
