import { OUTFIT_SLOTS } from '@oevfits/core/outfits/types';
import { CATEGORY_INFO } from '@oevfits/core/wardrobe/categories';
import { FRAME_RATIO, placeInFrame, type Placement } from '@oevfits/core/wardrobe/framing';
import type { Category, Garment, Slot } from '@oevfits/core/wardrobe/types';


/**
 * Width of the display area per category, in centimetres, so that clothes keep believable
 * proportions. Pants are a little short and shoes and hats a little large, to read well.
 */
const AREA_CM: Record<Category, number> = {
  tshirt: 82, top: 76, shirt: 78, sweater: 76, hoodie: 78, cardigan: 76, jacket: 82, coat: 84,
  dress: 80, pants: 80, shorts: 66, skirt: 66, socks: 34, tights: 60,
  shoes: 46, heels: 42, flats: 42, boots: 48, hat: 40, beanie: 38, handbag: 44,
};
const MARGIN = 0.04;

type Box = { x: number; y: number; width: number; height: number };
export type PlacedGarment = {
  garment: Garment;
  /** Where its display area goes on the tile, in points. */
  area: { left: number; top: number; width: number };
  /** Where the garment itself is. */
  shape: Placement;
};

/** The part of the display area that a category fills, in centimetres. */
function frameOf(category: Category): Box {
  const { frame } = CATEGORY_INFO[category];
  const width = AREA_CM[category];
  const height = width / FRAME_RATIO;
  return { x: frame.x * width, y: frame.y * height, width: frame.width * width, height: frame.height * height };
}

/**
 * Lays an outfit out flat: head at the top, tops side by side with the base or the dress in front,
 * bottom tucked under them, shoes at the foot and the bag beside them. The first one is drawn first, so it lies lowest.
 */
export function layOut(garments: readonly Garment[], tile: { width: number; height: number }): PlacedGarment[] {
  const bySlot = new Map<Slot, Garment>(garments.map((garment) => [CATEGORY_INFO[garment.category].slot, garment]));
  const placed: { garment: Garment; frame: Box }[] = [];
  const put = (slot: Slot, centre: number, top: number) => {
    const garment = bySlot.get(slot);
    if (!garment) return;
    const { width, height } = frameOf(garment.category);
    placed.push({ garment, frame: { x: centre - width / 2, y: top, width, height } });
  };
  const heightOf = (slot: Slot) => {
    const garment = bySlot.get(slot);
    return garment ? frameOf(garment.category).height : 0;
  };

  const layers = Number(bySlot.has('outer')) + Number(bySlot.has('mid'));
  const bottomTop = layers === 0 ? 56 : 62;
  const bodyTop = layers === 0 ? 0 : 6;
  // A dress is one tall piece in place of the base and the bottom.
  const foot = bySlot.has('dress') ? bodyTop + heightOf('dress') : bottomTop + heightOf('bottom');
  const legs = (bySlot.get('dress') ?? bySlot.get('bottom'))?.category;
  const short = legs === 'shorts' || legs === 'skirt' || legs === 'dress';

  put('bottom', 0, bottomTop);
  put('outer', layers === 2 ? -46 : -27, 0);
  put('mid', layers === 2 ? 46 : -27, 0);
  // The base lies in front, a little lower, so the collars behind it stay visible.
  put('base', layers === 1 ? 29 : 0, bodyTop);
  put('dress', layers === 1 ? 29 : 0, bodyTop);
  put('head', layers === 1 ? 29 : 0, layers === 0 ? -30 : -26);
  // Beside the legs, or below shorts, a skirt or a dress.
  put('socks', short ? -22 : -36, short ? foot + 2 : foot - heightOf('socks'));
  put('shoes', short ? (bySlot.has('socks') ? 20 : 0) : 50, short ? foot + 2 : foot - heightOf('shoes'));
  // Beside the outfit, at the height of the hand.
  put('bag', layers === 2 ? 84 : 64, bottomTop - 6);
  if (placed.length === 0) return [];

  const left = Math.min(...placed.map(({ frame }) => frame.x));
  const right = Math.max(...placed.map(({ frame }) => frame.x + frame.width));
  const top = Math.min(...placed.map(({ frame }) => frame.y));
  const end = Math.max(...placed.map(({ frame }) => frame.y + frame.height));
  const margin = MARGIN * tile.width;
  const scale = Math.min((tile.width - 2 * margin) / (right - left), (tile.height - 2 * margin) / (end - top));
  const offsetX = (tile.width - (right + left) * scale) / 2;
  const offsetY = (tile.height - (end + top) * scale) / 2;

  return placed.map(({ garment, frame }) => {
    const own = frameOf(garment.category);
    const area = {
      left: (frame.x - own.x) * scale + offsetX,
      top: (frame.y - own.y) * scale + offsetY,
      width: AREA_CM[garment.category] * scale,
    };
    const inside = placeInFrame(garment.photo, CATEGORY_INFO[garment.category].frame, area.width);
    return { garment, area, shape: { ...inside, left: area.left + inside.left, top: area.top + inside.top } };
  });
}

/**
 * Where to tap, top to bottom as VoiceOver reads them. A later one lies over an earlier one, so the
 * bottom starts below the base that covers its waist.
 */
export function touchAreas(placed: readonly PlacedGarment[]): { garment: Garment; area: Placement }[] {
  const slotOf = ({ garment }: PlacedGarment) => CATEGORY_INFO[garment.category].slot;
  const base = placed.find((item) => slotOf(item) === 'base')?.shape;
  return [...placed]
    .sort((a, b) => OUTFIT_SLOTS.indexOf(slotOf(a)) - OUTFIT_SLOTS.indexOf(slotOf(b)))
    .map((item) => {
      const { garment, shape } = item;
      const covered = base && slotOf(item) === 'bottom' ? Math.max(0, base.top + base.height - shape.top) : 0;
      return { garment, area: { ...shape, top: shape.top + covered, height: shape.height - covered } };
    });
}
