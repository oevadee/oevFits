/** Rectangle in 0..1 units of the normalised image, origin at the top left. */
export type NormalizedRect = { x: number; y: number; width: number; height: number };

/** One separate object that Vision found in front of the background. */
export type CutoutInstance = {
  /** Vision's instance index, starting at 1 (0 is the background). */
  id: number;
  bounds: NormalizedRect;
  /** Share of the image covered by this object, 0..1. */
  coverage: number;
  /** White-on-transparent PNG, same aspect ratio as the image. Tint it to highlight the object. */
  maskUri: string;
};

export type AnalyzeResult = {
  /** Pass to `render` and `release`. */
  sessionId: string;
  /** Upright, downscaled JPEG of the input, in the cache directory. */
  imageUri: string;
  width: number;
  height: number;
  /** Empty when nothing stood out from the background. Not an error. */
  instances: CutoutInstance[];
  durationMs: number;
};

export type RenderOptions = {
  instanceIds: number[];
  /** Longest side of the cutout in px. Never upscales. Default 1200. */
  maxSize?: number;
  /** Longest side of the thumbnail in px. Default 400. */
  thumbnailSize?: number;
  /** Transparent margin as a share of the longest trimmed side. 0 trims to the garment. Default 0.05. */
  padding?: number;
};

export type RenderedImage = { uri: string; width: number; height: number; bytes: number };

export type RenderResult = {
  /** PNG with transparency, trimmed and padded, in the cache directory. */
  cutout: RenderedImage;
  thumbnail: RenderedImage;
  durationMs: number;
};

export type AlphaReport = {
  width: number;
  height: number;
  bytes: number;
  /** True when at least one pixel is not fully opaque. */
  hasTransparency: boolean;
  /** Share of pixels that are fully transparent, 0..1. */
  transparentShare: number;
};

export type ExtractedColor = {
  /** '#RRGGBB' in sRGB, uppercase. */
  hex: string;
  /** Share of the returned colours together, 0..1. They add up to 1. */
  share: number;
};

export type ZipResult = {
  /** In the cache directory. The next `zipDirectory` deletes it. */
  uri: string;
  bytes: number;
};

/** `error.code` values thrown while analysing, rendering and reading images. */
export type CutoutErrorCode =
  | 'ERR_CUTOUT_UNSUPPORTED'
  | 'ERR_CUTOUT_LOAD'
  | 'ERR_CUTOUT_VISION'
  | 'ERR_CUTOUT_SESSION'
  | 'ERR_CUTOUT_RENDER';

export type UnzipResult = {
  /** A folder in the cache directory. The next `unzip` with the same name replaces it. */
  uri: string;
};

/**
 * `error.code` when `zipDirectory` or `unzip` fails. Apart, because it never happens while cutting
 * out. 'ERR_CUTOUT_UNZIP' blames the zip file: not a zip, damaged, encrypted or unsafe.
 * 'ERR_CUTOUT_ZIP' is anything else, such as a full disk.
 */
export type ZipErrorCode = 'ERR_CUTOUT_ZIP' | 'ERR_CUTOUT_UNZIP';
