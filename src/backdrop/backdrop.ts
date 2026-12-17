import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import { createChanges } from '@/db/changes';

import { SCENES } from './scenes';

/** What lies behind clothes: on Today, in the wardrobe and in the history. Exactly one of `color` and `scene`, or neither for the usual tile. */
export type Backdrop = { id: string; label: string; color?: string; scene?: keyof typeof SCENES };

/** Colours of middling brightness, so that black and white clothes both stand out. */
export const BACKDROPS = [
  { id: 'default', label: 'Default' },
  { id: 'room', label: 'Room', scene: 'room' },
  { id: 'park', label: 'Park', scene: 'park' },
  { id: 'city', label: 'City', scene: 'city' },
  { id: 'snow', label: 'Snow', scene: 'snow' },
  { id: 'sand', label: 'Sand', color: '#B8A88F' },
  { id: 'sage', label: 'Sage', color: '#8FA08A' },
  { id: 'sky', label: 'Sky', color: '#8FA5BC' },
  { id: 'lilac', label: 'Lilac', color: '#A497C4' },
  { id: 'rose', label: 'Rose', color: '#C09A98' },
] as const satisfies readonly Backdrop[];
export type BackdropId = (typeof BACKDROPS)[number]['id'];

const KEY = 'today.backdrop';
const DEFAULT: Backdrop = BACKDROPS[0];

const { subscribe, notify } = createChanges();
let current: Backdrop | null = null;

function read(): Backdrop {
  if (current !== null) return current;
  current = DEFAULT;
  try {
    const saved = Storage.getItemSync(KEY);
    current = BACKDROPS.find(({ id }) => id === saved) ?? DEFAULT;
  } catch (error) {
    console.warn('Could not read the background', error);
  }
  return current;
}

export function setBackdrop(id: BackdropId): void {
  current = BACKDROPS.find((backdrop) => backdrop.id === id) ?? DEFAULT;
  try {
    Storage.setItemSync(KEY, id);
  } catch (error) {
    console.warn('Could not save the background', error);
  }
  notify();
}

export const useBackdrop = (): Backdrop => useSyncExternalStore(subscribe, read);
