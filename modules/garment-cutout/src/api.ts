import { CodedError } from 'expo';

import type {
  AlphaReport,
  AnalyzeResult,
  CutoutErrorCode,
  RenderOptions,
  RenderResult,
} from './GarmentCutout.types';
import GarmentCutoutModule from './GarmentCutoutModule';

const RENDER_DEFAULTS = { maxSize: 1200, thumbnailSize: 400, padding: 0.05 };

function cutoutError(code: CutoutErrorCode, message: string) {
  return new CodedError(code, message);
}

function native() {
  if (!GarmentCutoutModule) {
    throw cutoutError('ERR_CUTOUT_UNSUPPORTED', 'This build does not contain the GarmentCutout module');
  }
  return GarmentCutoutModule;
}

/** False on the simulator, where `analyze` returns one fake object instead of running Vision. */
export function isCutoutSupported(): boolean {
  return GarmentCutoutModule?.isCutoutSupported() ?? false;
}

/** Finds the objects in a local photo. The two most recent sessions stay usable. */
export async function analyze(uri: string): Promise<AnalyzeResult> {
  return native().analyze(uri);
}

/** Cuts the chosen objects out of the photo, as one image. */
export async function render(sessionId: string, options: RenderOptions): Promise<RenderResult> {
  const { instanceIds } = options;
  // Swift traps on converting NaN to Int, so bad ids must not get that far.
  if (instanceIds.length === 0 || !instanceIds.every(Number.isSafeInteger)) {
    throw cutoutError('ERR_CUTOUT_RENDER', 'Select at least one valid object');
  }
  return native().render(sessionId, {
    instanceIds,
    maxSize: options.maxSize ?? RENDER_DEFAULTS.maxSize,
    thumbnailSize: options.thumbnailSize ?? RENDER_DEFAULTS.thumbnailSize,
    padding: options.padding ?? RENDER_DEFAULTS.padding,
  });
}

/** The object at or right next to a point. `x` and `y` are 0..1 from the top left of the image. */
export async function instanceAt(sessionId: string, x: number, y: number): Promise<number | null> {
  return (await native().instanceAt(sessionId, x, y)) ?? null;
}

/** Measures the transparency of a local image, e.g. to check that a converted file kept its alpha. */
export async function inspectAlpha(uri: string): Promise<AlphaReport> {
  return native().inspectAlpha(uri);
}

/** Frees the session's memory. Its files stay in the cache directory. */
export async function release(sessionId: string): Promise<void> {
  await native().release(sessionId);
}
