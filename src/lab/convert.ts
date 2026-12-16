import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { inspectAlpha, type AlphaReport } from 'garment-cutout';

export type ConvertResult = {
  format: 'webp' | 'png';
  uri: string;
  pngBytes: number;
  webpBytes: number | null;
  webpKeptAlpha: boolean | null;
};

const QUALITY = 0.9;
const MAX_SHARE_DIFFERENCE = 0.02;

function keptAlpha(png: AlphaReport, webp: AlphaReport): boolean {
  const difference = Math.abs(png.transparentShare - webp.transparentShare);
  // The tiny extra absorbs floating point error at exactly the limit.
  return png.hasTransparency && webp.hasTransparency && difference <= MAX_SHARE_DIFFERENCE + 1e-9;
}

async function saveWebp(pngUri: string): Promise<string> {
  const context = ImageManipulator.manipulate(pngUri);
  try {
    const image = await context.renderAsync();
    try {
      return (await image.saveAsync({ format: SaveFormat.WEBP, compress: QUALITY })).uri;
    } finally {
      image.release();
    }
  } finally {
    // Frees the decoded bitmaps now instead of at the next garbage collection.
    context.release();
  }
}

function fileSize(uri: string): number {
  try {
    return new File(uri).size;
  } catch {
    return 0;
  }
}

function discard(uri: string): void {
  try {
    new File(uri).delete();
  } catch {
    // It is a cache file, so iOS removes it eventually.
  }
}

/** Converts a cutout to WebP, but keeps the PNG if transparency is lost. Never throws. */
export async function toWebp(pngUri: string): Promise<ConvertResult> {
  let webpUri: string | null = null;
  try {
    webpUri = await saveWebp(pngUri);
    const png = await inspectAlpha(pngUri);
    const webp = await inspectAlpha(webpUri);
    const kept = keptAlpha(png, webp);
    if (!kept) discard(webpUri);
    return {
      format: kept ? 'webp' : 'png',
      uri: kept ? webpUri : pngUri,
      pngBytes: png.bytes,
      webpBytes: webp.bytes,
      webpKeptAlpha: kept,
    };
  } catch (error) {
    console.warn('WebP conversion failed, keeping the PNG', error);
    if (webpUri) discard(webpUri);
    return {
      format: 'png',
      uri: pngUri,
      pngBytes: fileSize(pngUri),
      webpBytes: null,
      webpKeptAlpha: null,
    };
  }
}
