/**
 * The phone's cutout framing in plain TypeScript, for the web app: the same trim and sizes as
 * `Bitmap.visibleBounds` and `Bitmap.padded` in modules/garment-cutout/ios/Bitmap.swift, with the
 * settings the add flow uses (src/wardrobe/add/controller.ts and garment-cutout's RENDER_DEFAULTS).
 */

/** Longest side of the photo the cutout is made from; also the stored original.jpg. */
export const MAX_IMAGE_SIZE = 2048;
export const ORIGINAL_JPEG_QUALITY = 0.9;
/** Longest side of the stored cutout and of the thumbnail the lists show. */
export const CUTOUT_MAX_SIZE = 1200;
export const THUMBNAIL_MAX_SIZE = 400;
/** The add flow renders with no margin around the garment. */
export const CUTOUT_PADDING = 0;
export const WEBP_QUALITY = 0.9;

/** Soft mask edges leave a nearly invisible haze that would defeat the trim. */
const VISIBLE_ALPHA = 12;

export type Bounds = { x: number; y: number; width: number; height: number };

/** The smallest box holding every visible pixel of RGBA `pixels`, or null when nothing is visible. */
export function visibleBounds(pixels: ArrayLike<number>, width: number, height: number): Bounds | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3]! < VISIBLE_ALPHA) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

export type Placement = { width: number; height: number; drawX: number; drawY: number; drawWidth: number; drawHeight: number };

/** Centres a `width` × `height` image in a transparent margin and scales the whole down to fit `maxSize`. */
export function padded(width: number, height: number, padding: number, maxSize: number): Placement {
  const margin = Math.max(width, height) * padding;
  const scale = Math.min(1, maxSize / (Math.max(width, height) + margin * 2));
  const outWidth = Math.max(1, Math.round((width + margin * 2) * scale));
  const outHeight = Math.max(1, Math.round((height + margin * 2) * scale));
  const drawWidth = width * scale;
  const drawHeight = height * scale;
  return { width: outWidth, height: outHeight, drawX: (outWidth - drawWidth) / 2, drawY: (outHeight - drawHeight) / 2, drawWidth, drawHeight };
}

/** The size to scale a photo to so that its longest side is at most `maxSize`. */
export function fitted(width: number, height: number, maxSize: number): { width: number; height: number } {
  const scale = Math.min(1, maxSize / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
