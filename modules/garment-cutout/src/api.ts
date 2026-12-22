import { CodedError } from 'expo';

import type {
  AlphaReport,
  AnalyzeResult,
  CutoutErrorCode,
  ExtractedColor,
  RenderOptions,
  RenderResult,
  UnzipResult,
  ZipResult,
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

/**
 * Evens out the light on a finished cutout, lifts shadows and tidies its edge, as new files.
 * `strength` runs from 0 to 1 and only scales the light.
 */
export async function relight(cutoutUri: string, strength: number): Promise<RenderResult> {
  if (!(strength >= 0 && strength <= 1)) throw new RangeError('strength must be between 0 and 1');
  return native().relight(cutoutUri, { strength, thumbnailSize: RENDER_DEFAULTS.thumbnailSize });
}

/** The object at or right next to a point. `x` and `y` are 0..1 from the top left of the image. */
export async function instanceAt(sessionId: string, x: number, y: number): Promise<number | null> {
  return (await native().instanceAt(sessionId, x, y)) ?? null;
}

/** Measures the transparency of a local image, e.g. to check that a converted file kept its alpha. */
export async function inspectAlpha(uri: string): Promise<AlphaReport> {
  return native().inspectAlpha(uri);
}

/**
 * The main colours of a local image, largest share first. Only looks at opaque pixels, joins shades
 * of one colour and leaves out anything under 8%. Empty when the image has no opaque pixels.
 */
export async function extractColors(uri: string, maxColors = 3): Promise<ExtractedColor[]> {
  // Swift traps on converting NaN to Int.
  if (!Number.isSafeInteger(maxColors) || maxColors < 1) {
    throw new RangeError('maxColors must be a whole number of at least 1');
  }
  return native().extractColors(uri, maxColors);
}

/** Zips a local folder into the cache directory. Adds '.zip' to `fileName` when it is missing. */
export async function zipDirectory(directoryUri: string, fileName: string): Promise<ZipResult> {
  return native().zipDirectory(directoryUri, fileName);
}

/**
 * Unpacks a local zip file into a folder in the cache directory, and leaves nothing when it fails.
 * Every file is verified. The caller deletes the folder.
 */
export async function unzip(uri: string, directoryName: string): Promise<UnzipResult> {
  return native().unzip(uri, directoryName);
}

/** Frees the session's memory. Its files stay in the cache directory. */
export async function release(sessionId: string): Promise<void> {
  await native().release(sessionId);
}
