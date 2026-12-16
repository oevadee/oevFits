export type Size = { width: number; height: number };
export type Rect = Size & { x: number; y: number };
export type NormalizedPoint = { x: number; y: number };

/** Where an image lands inside a box when it is scaled to fit and centred. */
export function containRect(box: Size, image: Size): Rect {
  if (box.width <= 0 || box.height <= 0 || image.width <= 0 || image.height <= 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  const scale = Math.min(box.width / image.width, box.height / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  return { x: (box.width - width) / 2, y: (box.height - height) / 2, width, height };
}

/** Touch position in 0..1 image units, or null when it hit the empty bars around the image. */
export function touchToImage(
  touch: { x: number; y: number },
  box: Size,
  image: Size,
): NormalizedPoint | null {
  const rect = containRect(box, image);
  if (rect.width === 0) return null;
  const x = (touch.x - rect.x) / rect.width;
  const y = (touch.y - rect.y) / rect.height;
  return x >= 0 && x <= 1 && y >= 0 && y <= 1 ? { x, y } : null;
}
