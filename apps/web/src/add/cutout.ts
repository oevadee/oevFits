/**
 * Cuts a garment out of a photo in the browser with MediaPipe's Interactive Segmenter (Apache-2.0):
 * tap the garment, like on the phone. Loads on demand, so only the add page downloads it.
 */

/** A mask the size of the photo: 0 is background, 255 is the garment. */
export type Mask = { width: number; height: number; alpha: Uint8ClampedArray };

// ---------- MediaPipe Interactive Segmenter: tap the garment, like the phone. ----------

// BrushMode values; the package declares the enum in its types but does not export it at run time.
const POSITIVE = 1;
const NEGATIVE = 2;

const MEDIAPIPE_MODEL = 'https://storage.googleapis.com/mediapipe-models/interactive_segmenter_v2/magic_touch/int8/1/interactive_segmentation.task';

type Segmenter = import('@mediapipe/tasks-vision').InteractiveSegmenter;
let segmenter: Promise<Segmenter> | null = null;

export function loadSegmenter(): Promise<Segmenter> {
  segmenter ??= (async () => {
    const { FilesetResolver, InteractiveSegmenter } = await import('@mediapipe/tasks-vision');
    const files = await FilesetResolver.forVisionTasks(`${location.origin}/vendor/mediapipe`);
    return InteractiveSegmenter.createFromModelPath(files, MEDIAPIPE_MODEL);
  })();
  segmenter.catch(() => { segmenter = null; });
  return segmenter;
}

let current: HTMLCanvasElement | null = null;

/** Points are 0..1 of the photo: `on` lie on the garment, `off` on what should go. */
export async function mediapipeMask(image: HTMLCanvasElement, on: { x: number; y: number }[], off: { x: number; y: number }[]): Promise<Mask> {
  const model = await loadSegmenter();
  if (current !== image) {
    model.setImage(image);
    current = image;
  }
  const strokes = [
    ...on.map((point) => ({ brushMode: POSITIVE as import('@mediapipe/tasks-vision').BrushMode, point: [point], isCompleted: true })),
    ...off.map((point) => ({ brushMode: NEGATIVE as import('@mediapipe/tasks-vision').BrushMode, point: [point], isCompleted: true })),
  ];
  const mask = model.segment(strokes);
  try {
    return scaled(maskValues(mask), mask.width, mask.height, image.width, image.height);
  } finally {
    mask.close();
  }
}

/** The mask as 0..255, whether it came as confidences (0..1) or categories. */
function maskValues(mask: import('@mediapipe/tasks-vision').MPMask): Uint8ClampedArray {
  if (mask.hasFloat32Array() || !mask.hasUint8Array()) {
    const values = mask.getAsFloat32Array();
    const out = new Uint8ClampedArray(values.length);
    for (let i = 0; i < values.length; i++) out[i] = values[i]! * 255;
    return out;
  }
  const values = mask.getAsUint8Array();
  const max = values.reduce((top, value) => Math.max(top, value), 0);
  const out = new Uint8ClampedArray(values.length);
  for (let i = 0; i < values.length; i++) out[i] = max <= 1 ? values[i]! * 255 : values[i]!;
  return out;
}

/** Resizes a one-channel mask with the browser's own smoothing. */
function scaled(values: Uint8ClampedArray, width: number, height: number, toWidth: number, toHeight: number): Mask {
  if (width === toWidth && height === toHeight) return { width, height, alpha: values };
  const from = document.createElement('canvas');
  from.width = width;
  from.height = height;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < values.length; i++) rgba[i * 4 + 3] = values[i]!;
  from.getContext('2d')!.putImageData(new ImageData(rgba, width, height), 0, 0);
  const to = document.createElement('canvas');
  to.width = toWidth;
  to.height = toHeight;
  const context = to.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(from, 0, 0, toWidth, toHeight);
  const data = context.getImageData(0, 0, toWidth, toHeight).data;
  const alpha = new Uint8ClampedArray(toWidth * toHeight);
  for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3]!;
  return { width: toWidth, height: toHeight, alpha };
}
