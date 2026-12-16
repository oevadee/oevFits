type Vector = { x: number; y: number; z: number };

export type Motion = {
  acceleration: Vector | null;
  accelerationIncludingGravity: Vector | null;
};

export type LevelState = {
  /** 'away' while the phone is clearly not pointing down, when a level only distracts. */
  status: 'level' | 'tilted' | 'away';
  /** Where the bubble sits, -1..1 of its travel. Right and down are positive. */
  x: number;
  y: number;
};

/** Below this counts as level. */
const ENTER_DEGREES = 4;
/** Above this it no longer does. The gap keeps a shaking hand from flickering the state. */
const LEAVE_DEGREES = 5;
const AWAY_DEGREES = 35;
/** The tilt at which the bubble reaches the edge. */
const FULL_TRAVEL_DEGREES = 20;

const degrees = (radians: number) => (radians * 180) / Math.PI;
// Steps of 1/20 hide jitter and avoid needless renders. `+ 0` turns -0 into 0.
const step = (value: number) => Math.round(Math.max(-1, Math.min(1, value)) * 20) / 20 + 0;

/** Null when the sample has no usable gravity, e.g. in free fall or on a simulator. */
export function levelFrom(motion: Motion, previous: LevelState | null): LevelState | null {
  const total = motion.accelerationIncludingGravity;
  if (!total) return null;
  const own = motion.acceleration ?? { x: 0, y: 0, z: 0 };
  const x = total.x - own.x;
  const y = total.y - own.y;
  const z = total.z - own.z;
  const length = Math.hypot(x, y, z);
  if (!(length > 1)) return null;

  // With the screen up and the camera pointing straight down, iOS reports gravity as (0, 0, -1).
  const tilt = degrees(Math.atan2(Math.hypot(x, y), -z));
  const limit = previous?.status === 'level' ? LEAVE_DEGREES : ENTER_DEGREES;
  const status = tilt <= limit ? 'level' : tilt <= AWAY_DEGREES ? 'tilted' : 'away';
  if (status === 'away') return { status, x: 0, y: 0 };

  // Like the bubble in a real level, it rises to the higher side, against gravity.
  const travel = (value: number) => step(degrees(Math.asin(value / length)) / FULL_TRAVEL_DEGREES);
  return { status, x: travel(-x), y: travel(y) };
}

export function sameLevel(a: LevelState | null, b: LevelState | null): boolean {
  return a === b || (!!a && !!b && a.status === b.status && a.x === b.x && a.y === b.y);
}
