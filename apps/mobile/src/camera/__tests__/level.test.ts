import { levelFrom, sameLevel, type LevelState } from '../level';

const G = 9.80665;
const rad = (degrees: number) => (degrees * Math.PI) / 180;
/** Screen up; positive `right` lowers the right side, positive `top` lowers the top. */
const held = (right: number, top = 0) => ({
  acceleration: { x: 0, y: 0, z: 0 },
  accelerationIncludingGravity: {
    x: G * Math.sin(rad(right)),
    y: G * Math.sin(rad(top)) * Math.cos(rad(right)),
    z: -G * Math.cos(rad(right)) * Math.cos(rad(top)),
  },
});
const level: LevelState = { status: 'level', x: 0, y: 0 };

test('is level straight down and within 4 degrees', () => {
  expect(levelFrom(held(0), null)).toEqual(level);
  expect(levelFrom(held(3.9), null)?.status).toBe('level');
  expect(levelFrom(held(0, -3.9), null)?.status).toBe('level');
  expect(levelFrom(held(4.2), null)?.status).toBe('tilted');
});

test('stays level a little longer than it takes to get there', () => {
  expect(levelFrom(held(4.8), level)?.status).toBe('level');
  expect(levelFrom(held(5.2), level)?.status).toBe('tilted');
});

test('moves the bubble to the higher side', () => {
  expect(levelFrom(held(10), null)).toEqual({ status: 'tilted', x: -0.5, y: 0 });
  expect(levelFrom(held(0, 10), null)).toEqual({ status: 'tilted', x: 0, y: 0.5 });
  expect(levelFrom(held(-30), null)?.x).toBe(1);
});

test('steps aside when the phone points forwards or upwards', () => {
  expect(levelFrom(held(0, -90), null)?.status).toBe('away');
  expect(levelFrom(held(180), null)?.status).toBe('away');
});

test('ignores the movement of the hand', () => {
  const still = held(0).accelerationIncludingGravity;
  const acceleration = { x: 3, y: -2, z: 1 };
  const shaken = {
    acceleration,
    accelerationIncludingGravity: { x: still.x + 3, y: still.y - 2, z: still.z + 1 },
  };
  expect(levelFrom(shaken, null)).toEqual(level);
});

test('has no opinion without usable gravity', () => {
  expect(levelFrom({ acceleration: null, accelerationIncludingGravity: null }, level)).toBeNull();
  expect(levelFrom({ acceleration: null, accelerationIncludingGravity: { x: 0, y: 0, z: 0 } }, level)).toBeNull();
  expect(levelFrom({ acceleration: null, accelerationIncludingGravity: { x: NaN, y: 0, z: -G } }, level)).toBeNull();
});

test('sameLevel compares by value', () => {
  expect(sameLevel(level, { ...level })).toBe(true);
  expect(sameLevel(level, { ...level, x: 0.05 })).toBe(false);
  expect(sameLevel(null, level)).toBe(false);
  expect(sameLevel(null, null)).toBe(true);
});
