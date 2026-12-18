import { readKv, writeKv } from '@/db/kv';

const KEY = 'camera.guide';
const WHAT = 'the camera guide setting';

/** On unless it was switched off. */
export const readGuideOn = (): boolean => readKv(KEY, WHAT) !== 'off';

export function writeGuideOn(on: boolean): void {
  writeKv(KEY, on ? 'on' : 'off', WHAT);
}
