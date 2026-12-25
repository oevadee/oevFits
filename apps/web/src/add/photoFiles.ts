import { COLOR_SAMPLE_SIZE, extractColors } from '@oevfits/core/wardrobe/photo/colorExtraction';
import {
  CUTOUT_MAX_SIZE, CUTOUT_PADDING, MAX_IMAGE_SIZE, ORIGINAL_JPEG_QUALITY, THUMBNAIL_MAX_SIZE, WEBP_QUALITY,
  fitted, padded, visibleBounds, type Bounds,
} from '@oevfits/core/wardrobe/photo/cutoutGeometry';
import { LOOK_STRENGTH, type Look } from '@oevfits/core/wardrobe/photo/looks';
import type { GarmentColor } from '@oevfits/core/wardrobe/types';

import type { LightJob } from './studioLight.worker';

/**
 * Turns a photo and a garment mask into the same files the iPhone stores for a piece: cutout.webp (or
 * .png where the browser can't write WebP with transparency), thumbnail.png and original.jpg, plus
 * the colours. Browser only.
 */

export type PhotoFiles = {
  cutout: Blob;
  format: 'webp' | 'png';
  thumbnail: Blob;
  original: Blob;
  /** Size of the cutout, as the phone stores it in garment_photos. */
  width: number;
  height: number;
  colors: GarmentColor[];
};

export function canvasOf(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.imageSmoothingQuality = 'high';
  return [canvas, context];
}

export function blobOf(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(`Could not encode ${type}`))), type, quality));
}

/** The photo upright and at most MAX_IMAGE_SIZE long: what the cutout is made from and stored as original.jpg. */
export async function loadPhoto(file: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const size = fitted(bitmap.width, bitmap.height, MAX_IMAGE_SIZE);
    const [canvas, context] = canvasOf(size.width, size.height);
    // JPEG has no transparency: a transparent PNG would otherwise turn black.
    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, size.width, size.height);
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    return canvas;
  } finally {
    bitmap.close();
  }
}

/** The garment drawn from `trimmed` into a canvas no longer than `maxSize`, as the phone frames it. */
function framed(trimmed: HTMLCanvasElement, maxSize: number): HTMLCanvasElement {
  const place = padded(trimmed.width, trimmed.height, CUTOUT_PADDING, maxSize);
  const [canvas, context] = canvasOf(place.width, place.height);
  context.drawImage(trimmed, place.drawX, place.drawY, place.drawWidth, place.drawHeight);
  return canvas;
}

/** WebP like the phone, unless the browser can't write it (Safari gives PNG back) or drops the transparency. */
async function encodeCutout(canvas: HTMLCanvasElement): Promise<{ blob: Blob; format: 'webp' | 'png' }> {
  const webp = await blobOf(canvas, 'image/webp', WEBP_QUALITY);
  if (webp.type === 'image/webp') return { blob: webp, format: 'webp' };
  return { blob: await blobOf(canvas, 'image/png'), format: 'png' };
}

/** The garment as the phone frames it, in the light of the photo. `alpha` is the mask the size of `photo`: 0 is background, 255 is the garment. */
export function frameCutout(photo: HTMLCanvasElement, alpha: Uint8ClampedArray): HTMLCanvasElement {
  const { width, height } = photo;
  const pixels = photo.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, width, height);
  for (let i = 0; i < alpha.length; i++) pixels.data[i * 4 + 3] = alpha[i]!;
  const bounds: Bounds | null = visibleBounds(pixels.data, width, height);
  if (!bounds) throw new Error('The cutout is empty');

  const [trimmed, trimmedContext] = canvasOf(bounds.width, bounds.height);
  trimmedContext.putImageData(pixels, -bounds.x, -bounds.y);
  return framed(trimmed, CUTOUT_MAX_SIZE);
}

/** The cutout with its light evened out, as a new canvas. Worked out in a worker, because it takes up to a few seconds. */
export async function withLook(cutout: HTMLCanvasElement, look: Look): Promise<HTMLCanvasElement> {
  if (look === 'original') return cutout;
  const { width, height } = cutout;
  const pixels = cutout.getContext('2d')!.getImageData(0, 0, width, height).data;
  const worker = new Worker(new URL('./studioLight.worker.ts', import.meta.url), { type: 'module' });
  try {
    const lit = await new Promise<Uint8ClampedArray<ArrayBuffer>>((resolve, reject) => {
      worker.onmessage = (event: MessageEvent<Uint8ClampedArray<ArrayBuffer>>) => resolve(event.data);
      worker.onerror = () => reject(new Error('The light could not be evened out'));
      const job: LightJob = { pixels, width, height, strength: LOOK_STRENGTH[look] };
      worker.postMessage(job, [pixels.buffer]);
    });
    const [canvas, context] = canvasOf(width, height);
    context.putImageData(new ImageData(lit, width, height), 0, 0);
    return canvas;
  } finally {
    worker.terminate();
  }
}

export async function makePhotoFiles(photo: HTMLCanvasElement, cutoutCanvas: HTMLCanvasElement): Promise<PhotoFiles> {
  const sample = framed(cutoutCanvas, COLOR_SAMPLE_SIZE);
  const samplePixels = sample.getContext('2d')!.getImageData(0, 0, sample.width, sample.height).data;

  const [cutout, thumbnail, original] = await Promise.all([
    encodeCutout(cutoutCanvas),
    blobOf(framed(cutoutCanvas, THUMBNAIL_MAX_SIZE), 'image/png'),
    blobOf(photo, 'image/jpeg', ORIGINAL_JPEG_QUALITY),
  ]);
  return {
    cutout: cutout.blob,
    format: cutout.format,
    thumbnail,
    original,
    width: cutoutCanvas.width,
    height: cutoutCanvas.height,
    colors: extractColors(samplePixels, sample.width, sample.height),
  };
}
