import { studioLight } from '@oevfits/core/wardrobe/photo/studioLight';

export type LightJob = { pixels: Uint8ClampedArray<ArrayBuffer>; width: number; height: number; strength: number };

/** Runs apart from the page, so that the page keeps responding. Answers with the changed pixels. */
self.onmessage = ({ data }: MessageEvent<LightJob>) => {
  studioLight(data.pixels, data.width, data.height, data.strength);
  self.postMessage(data.pixels, { transfer: [data.pixels.buffer] });
};
