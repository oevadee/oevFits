/** Width divided by height of the area every garment is shown in. The camera guide uses it too. */
export const FRAME_RATIO = 4 / 5;

/** Where garments of a category go inside the display area, in 0..1 units of it. */
export type Frame = {
  x: number;
  y: number;
  width: number;
  height: number;
  /** The edge that garments of this category share. */
  anchor: 'top' | 'center' | 'bottom';
};

export type Placement = { left: number; top: number; width: number; height: number };

/**
 * Fits a trimmed cutout into its category's frame. Runs on display rather than on save,
 * so frames can be tuned later without taking any photo again.
 */
export function placeInFrame(
  cutout: { width: number; height: number },
  frame: Frame,
  areaWidth: number,
): Placement {
  const areaHeight = areaWidth / FRAME_RATIO;
  const boxWidth = frame.width * areaWidth;
  const boxHeight = frame.height * areaHeight;
  if (!(cutout.width > 0 && cutout.height > 0)) {
    return { left: frame.x * areaWidth, top: frame.y * areaHeight, width: boxWidth, height: boxHeight };
  }
  const scale = Math.min(boxWidth / cutout.width, boxHeight / cutout.height);
  const width = cutout.width * scale;
  const height = cutout.height * scale;
  const spare = { top: 0, center: 0.5, bottom: 1 }[frame.anchor];
  return {
    left: frame.x * areaWidth + (boxWidth - width) / 2,
    top: frame.y * areaHeight + (boxHeight - height) * spare,
    width,
    height,
  };
}
