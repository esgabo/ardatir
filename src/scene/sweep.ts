// How far a visitor may turn a diorama, and how it comes back (docs/DESIGN.md §9.6). Pure, like
// framing: the app reads the camera's resting angle once, clamps OrbitControls to a small sweep
// round it, and eases the view home each frame the visitor's hand is off it.
//
// Every tile is dressed for one view — the south-east quarter, from the isometric corner the
// camera sits at — so a turn is a look round a made object, never a way to the back of it.

/** Azimuth as OrbitControls measures it: round the vertical axis from +z, so +x is 90°. */
export const azimuthOf = (offset: { x: number; y?: number; z: number }): number => Math.atan2(offset.x, offset.z);

/**
 * How far either side of the staged angle a visitor may turn the diorama: 20°.
 *
 * Every kit is dressed for the quarter between +z and +x (Bag End's cut face looks east and its
 * door south; the Trollshaws keep their south edge open), so a face goes edge-on at 45° from the
 * staged angle and the tile shows a side nobody built. At 20° the worst face is 25° from
 * edge-on and still shows about 60% of its width, enough to see into Bag End's rooms; at 25°
 * that falls under half.
 */
export const SWEEP = (20 * Math.PI) / 180;

/** The time a released turn takes to come back: it has settled in about four of these. */
export const SPRING_SECONDS = 0.25;

/** Close enough to rest to stop: the resting view is the staged angle, not a hair beside it. */
const SETTLED = (0.05 * Math.PI) / 180;

/** The angle the author staged, read off where the camera starts: round (azimuth) and down (polar). */
export function restOf(offset: { x: number; y: number; z: number }): { azimuth: number; polar: number } {
  return { azimuth: azimuthOf(offset), polar: Math.acos(offset.y / Math.hypot(offset.x, offset.y, offset.z)) };
}

/** The azimuth OrbitControls is clamped to: the staged angle, give or take the sweep. */
export function sweepLimits(rest: number, sweep = SWEEP): { min: number; max: number } {
  return { min: rest - sweep, max: rest + sweep };
}

/**
 * The turn, in radians, to apply this frame to bring a released view back to rest: a share of
 * what is left, exponential so it is the same at any frame rate, snapping the last hair.
 */
export function turnStep(azimuth: number, rest: number, dt: number, seconds = SPRING_SECONDS): number {
  const left = rest - azimuth;
  if (Math.abs(left) < SETTLED) return left;
  if (dt <= 0) return 0;
  return left * (1 - Math.exp(-dt / seconds));
}

/** A camera offset from its target turned by `delta` round the vertical axis: same height, same distance. */
export function turnedOffset(offset: { x: number; y: number; z: number }, delta: number): { x: number; y: number; z: number } {
  const radius = Math.hypot(offset.x, offset.z);
  const azimuth = azimuthOf(offset) + delta;
  return { x: radius * Math.sin(azimuth), y: offset.y, z: radius * Math.cos(azimuth) };
}

/**
 * How far a press may move and still be a tap that selects a character, in pixels. A fingertip
 * wobbles more than a mouse, and a wobble turns the scene by well under a degree and springs back.
 */
export function tapSlop(pointerType: string): number {
  return pointerType === 'touch' ? 10 : 5;
}
