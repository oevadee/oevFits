/**
 * Two ways to cut a garment out of a photo in the browser, for the cutout test page only. Both load
 * on demand, so the rest of the site never downloads them.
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

// ---------- BiRefNet lite (MIT): finds the main subject by itself, no tap. ----------

const BIREFNET = [
  'https://huggingface.co/onnx-community/BiRefNet_lite-ONNX/resolve/main/onnx/',
  'https://huggingface.co/onnx-community/BiRefNet_lite/resolve/main/onnx/',
];
const SIZE = 1024;

type Ort = typeof import('onnxruntime-web/webgpu');
type Session = import('onnxruntime-web/webgpu').InferenceSession;
let birefnet: Promise<{ ort: Ort; session: Session; device: string; file: string }> | null = null;

export const hasWebGpu = () => 'gpu' in navigator;

function loadBirefnet(onProgress: (text: string) => void) {
  birefnet ??= (async () => {
    const ort = await import('onnxruntime-web/webgpu');
    const gpu = hasWebGpu();
    // Half precision is half the download, and WebGPU runs it well. Without WebGPU, full precision.
    const files = gpu ? ['model_fp16.onnx', 'model.onnx'] : ['model.onnx', 'model_fp16.onnx'];
    let lastError: unknown = null;
    for (const base of BIREFNET) {
      for (const file of files) {
        try {
          const bytes = await download(base + file, onProgress);
          const session = await ort.InferenceSession.create(bytes, { executionProviders: gpu ? ['webgpu', 'wasm'] : ['wasm'] });
          return { ort, session, device: gpu ? 'WebGPU' : 'CPU (no WebGPU in this browser)', file };
        } catch (error) {
          lastError = error;
        }
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Could not load BiRefNet');
  })();
  birefnet.catch(() => { birefnet = null; });
  return birefnet;
}

async function download(url: string, onProgress: (text: string) => void): Promise<Uint8Array> {
  const response = await fetch(url).catch(() => { throw new Error(`Could not reach ${new URL(url).host}`); });
  if (!response.ok || !response.body) throw new Error(`${response.status} for ${url}`);
  const total = Number(response.headers.get('content-length')) || 0;
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    received += value.length;
    onProgress(`Downloading the model: ${Math.round(received / 1e6)}${total ? ` of ${Math.round(total / 1e6)}` : ''} MB`);
  }
  const bytes = new Uint8Array(received);
  let at = 0;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.length;
  }
  return bytes;
}

export async function birefnetMask(image: HTMLCanvasElement, onProgress: (text: string) => void): Promise<{ mask: Mask; device: string; file: string }> {
  const { ort, session, device, file } = await loadBirefnet(onProgress);
  onProgress('Cutting out…');
  // 1024 × 1024, ImageNet normalisation, channels first.
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0, SIZE, SIZE);
  const { data } = context.getImageData(0, 0, SIZE, SIZE);
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  const input = new Float32Array(3 * SIZE * SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) {
    for (let c = 0; c < 3; c++) input[c * SIZE * SIZE + i] = (data[i * 4 + c]! / 255 - mean[c]!) / std[c]!;
  }
  const inputName = session.inputNames[0]!;
  const meta = session.inputMetadata[0];
  const half = meta?.isTensor && meta.type === 'float16';
  const tensor = half
    ? new ort.Tensor('float16', toHalf(input), [1, 3, SIZE, SIZE])
    : new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]);
  const outputs = await session.run({ [inputName]: tensor });
  const output = outputs[session.outputNames[session.outputNames.length - 1]!]!;
  const values = output.type === 'float16' ? fromHalf(output.data as Uint16Array) : (output.data as Float32Array);
  // Logits or probabilities, whichever the export gives.
  let min = Infinity;
  let max = -Infinity;
  for (const value of values) {
    if (value < min) min = value;
    if (value > max) max = value;
  }
  const logits = min < 0 || max > 1;
  const small = new Uint8ClampedArray(SIZE * SIZE);
  for (let i = 0; i < small.length; i++) small[i] = (logits ? 1 / (1 + Math.exp(-values[i]!)) : values[i]!) * 255;
  return { mask: scaled(small, SIZE, SIZE, image.width, image.height), device, file };
}

function toHalf(values: Float32Array): Uint16Array {
  const out = new Uint16Array(values.length);
  const f = new Float32Array(1);
  const u = new Uint32Array(f.buffer);
  for (let i = 0; i < values.length; i++) {
    f[0] = values[i]!;
    const x = u[0]!;
    const sign = (x >>> 16) & 0x8000;
    const exponent = ((x >>> 23) & 0xff) - 127 + 15;
    const mantissa = x & 0x7fffff;
    out[i] = exponent <= 0 ? sign : exponent >= 31 ? sign | 0x7c00 : sign | (exponent << 10) | (mantissa >>> 13);
  }
  return out;
}

function fromHalf(values: Uint16Array): Float32Array {
  const out = new Float32Array(values.length);
  for (let i = 0; i < values.length; i++) {
    const h = values[i]!;
    const sign = h & 0x8000 ? -1 : 1;
    const exponent = (h >> 10) & 0x1f;
    const mantissa = h & 0x3ff;
    out[i] = exponent === 0 ? sign * 2 ** -14 * (mantissa / 1024)
      : exponent === 31 ? (mantissa ? NaN : sign * Infinity)
      : sign * 2 ** (exponent - 15) * (1 + mantissa / 1024);
  }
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

/** The photo with the mask as its alpha, trimmed to the garment with a small margin, as a data URL. */
export function cutout(image: HTMLCanvasElement, mask: Mask): { url: string; coverage: number } {
  const context = image.getContext('2d')!;
  const pixels = context.getImageData(0, 0, image.width, image.height);
  let left = mask.width, top = mask.height, right = -1, bottom = -1, kept = 0;
  for (let y = 0; y < mask.height; y++) {
    for (let x = 0; x < mask.width; x++) {
      const a = mask.alpha[y * mask.width + x]!;
      pixels.data[(y * mask.width + x) * 4 + 3] = a;
      if (a > 127) {
        kept++;
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }
  if (right < 0) return { url: '', coverage: 0 };
  const margin = Math.round(Math.max(right - left, bottom - top) * 0.04);
  left = Math.max(0, left - margin); top = Math.max(0, top - margin);
  right = Math.min(mask.width - 1, right + margin); bottom = Math.min(mask.height - 1, bottom + margin);
  const out = document.createElement('canvas');
  out.width = right - left + 1;
  out.height = bottom - top + 1;
  out.getContext('2d')!.putImageData(pixels, -left, -top);
  return { url: out.toDataURL('image/png'), coverage: kept / (mask.width * mask.height) };
}
