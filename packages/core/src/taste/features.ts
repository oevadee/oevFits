import { toneOf } from '../outfits/engine/colour';
import { coversBase } from '../outfits/engine/look';
import { colourName } from '../outfits/today/names';
import { CATEGORY_INFO } from '../wardrobe/categories';
import type { Garment } from '../wardrobe/types';

/**
 * What the taste model sees of an outfit: facts about the whole look that carry over to clothes it
 * has never seen, such as "navy with beige", "a sweater with a skirt" or "two patterns". Each is a
 * key, counted as often as it comes up.
 *
 * - `cat:<category>` a visible piece of that kind
 * - `with:<category>+<category>` two kinds worn together
 * - `col:<colour>` a piece mostly of that colour
 * - `cols:<colour>+<colour>` two colours worn together
 * - `ncol:<1..4>` how many colours (4 is 4 or more)
 * - `busy:<0..2>` how many patterned pieces (2 is 2 or more)
 * - `pat:<pattern>` a piece with that pattern
 * - `contrast:<high|low>` between the top and the legs
 */
export type Feature = string;

type Traits = { category: string; colour: string | null; lightness: number | null; busy: boolean; pattern: string };

/** Worked out once per garment version: outfits are scored thousands of times a day. */
const cache = new WeakMap<Garment, Traits>();

function traitsOf(garment: Garment): Traits {
  const known = cache.get(garment);
  if (known) return known;
  const { category, colors, pattern } = garment;
  const main = pattern === 'multicolor' ? null : colors[0];
  const traits: Traits = {
    category,
    colour: main ? colourName(main.hex) : null,
    lightness: toneOf(colors).lightness,
    busy: pattern !== 'solid' && pattern !== 'embroidery',
    pattern,
  };
  cache.set(garment, traits);
  return traits;
}

const pair = (a: string, b: string) => (a < b ? `${a}+${b}` : `${b}+${a}`);

/** Top to bottom, the layer you see first. */
const TOP_ORDER = ['outer', 'mid', 'dress', 'base'] as const;
const slotOf = (garment: Garment) => CATEGORY_INFO[garment.category].slot;

/** What can be seen: not socks, and not a base under a sweater or hoodie, as in the rest of the app. */
export function visibleOf(garments: readonly Garment[]): Garment[] {
  const covered = garments.some(({ category }) => coversBase(category));
  return garments.filter((garment) => {
    const slot = slotOf(garment);
    return slot !== 'socks' && !(slot === 'base' && covered);
  });
}

/** What one garment brings, whatever it is worn with. */
export function ownFeatures(garment: Garment): Feature[] {
  const { category, colour, busy, pattern } = traitsOf(garment);
  const features = [`cat:${category}`];
  if (colour) features.push(`col:${colour}`);
  if (busy) features.push(`pat:${pattern}`);
  return features;
}

/** What two garments bring together. */
export function pairFeatures(a: Garment, b: Garment): Feature[] {
  const x = traitsOf(a);
  const y = traitsOf(b);
  const features = [`with:${pair(x.category, y.category)}`];
  if (x.colour && y.colour && x.colour !== y.colour) features.push(`cols:${pair(x.colour, y.colour)}`);
  return features;
}

/** What only the whole outfit has: how many colours and patterns, and the contrast. */
export function wholeFeatures(visible: readonly Garment[]): Feature[] {
  const colours = new Set<string>();
  let busy = 0;
  for (const garment of visible) {
    const traits = traitsOf(garment);
    if (traits.colour) colours.add(traits.colour);
    if (traits.busy) busy += 1;
  }
  const features: Feature[] = [];
  if (colours.size > 0) features.push(NCOL[Math.min(4, colours.size)]!);
  features.push(BUSY[Math.min(2, busy)]!);
  const top = TOP_ORDER.map((slot) => visible.find((garment) => slotOf(garment) === slot)).find(Boolean);
  const legs = visible.find((garment) => slotOf(garment) === 'bottom') ?? visible.find((garment) => slotOf(garment) === 'dress');
  const a = top && traitsOf(top).lightness;
  const b = legs && traitsOf(legs).lightness;
  if (top !== legs && typeof a === 'number' && typeof b === 'number') {
    features.push(Math.abs(a - b) >= 0.25 ? 'contrast:high' : 'contrast:low');
  }
  return features;
}
const NCOL = ['', 'ncol:1', 'ncol:2', 'ncol:3', 'ncol:4'];
const BUSY = ['busy:0', 'busy:1', 'busy:2'];

/**
 * The features of an outfit. Each garment and each two of them add theirs, so a feature can come
 * more than once: two navy pieces are more navy than one. That also lets them be scored in parts.
 */
export function featuresOf(garments: readonly Garment[]): Feature[] {
  const visible = visibleOf(garments);
  const features: Feature[] = [];
  for (const [i, garment] of visible.entries()) {
    features.push(...ownFeatures(garment));
    for (const other of visible.slice(i + 1)) features.push(...pairFeatures(garment, other));
  }
  features.push(...wholeFeatures(visible));
  return features;
}

const noun = (category: string): string => {
  const info = CATEGORY_INFO[category as Garment['category']];
  if (!info) return category;
  return info.label === 'T-shirt' ? 'T-shirts' : info.plural.toLowerCase();
};

/** In words, to finish "You tend to like …". Null for features that make no sense to say. */
export function describe(feature: Feature): string | null {
  const [kind = '', value = ''] = feature.split(':');
  const [a = '', b = ''] = value.split('+');
  switch (kind) {
    case 'cols':
      return `${a} with ${b}`;
    case 'col':
      return `${a} clothes`;
    case 'with':
      return `${noun(a)} with ${noun(b)}`;
    case 'cat':
      return noun(a);
    case 'busy':
      return a === '0' ? 'outfits without patterns' : a === '1' ? 'one patterned piece' : 'mixing patterns';
    case 'contrast':
      return a === 'high' ? 'a light and dark contrast' : 'one tone from top to bottom';
    case 'ncol':
      return a === '1' ? 'one colour' : a === '4' ? 'many colours' : `${a} colours`;
    default:
      return null;
  }
}
