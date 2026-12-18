import { createKvStore } from '@/db/kv';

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

const DEFAULT: Backdrop = BACKDROPS[0];

const store = createKvStore<Backdrop>('today.backdrop', {
  parse: (saved) => BACKDROPS.find(({ id }) => id === saved) ?? DEFAULT,
  serialize: ({ id }) => id,
  fallback: DEFAULT,
  what: 'the background',
});

export function setBackdrop(id: BackdropId): void {
  store.set(BACKDROPS.find((backdrop) => backdrop.id === id) ?? DEFAULT);
}

export const useBackdrop = store.useValue;
