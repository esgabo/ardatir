// How a diorama is framed at `t` (staging.yaml `camera`): where the view looks and how much
// ground it holds, eased between the author's keys. Pure, like the light, so a scrub or a deep
// link lands on exactly the same shot.
//
// The camera itself is not moved here. The stage reports the framing and the app glides the
// view onto it, keeping whatever the visitor has panned or zoomed as an offset from it — the
// same trick "follow" uses, so an author's framing never fights a visitor's hand.

import type { CameraKey } from '../data/types';

/** Where the view looks, and the side of the square of ground it keeps in frame. */
export interface Framing {
  x: number;
  z: number;
  width: number;
  /** The width for a phone held upright; present only where the staging gave one (CameraKey.portrait). */
  portrait?: number;
}

/**
 * How wide and how tall a square of ground of side 1 draws on screen, in the camera's own units.
 *
 * The diorama camera is a true isometric: orthographic, on the (1, 1, 1) diagonal, up +Y. A
 * ground vector (dx, dz) lands at ((dx − dz)/√2, −(dx + dz)/√6), so a square of side w spans
 * w·√2 across and w·√(2/3) up the screen. Worth having exactly: guessing it either crops the
 * subject or leaves the shot loose, and both read as carelessness at this scale.
 */
export const GROUND_ACROSS = Math.SQRT2;
export const GROUND_UP = Math.sqrt(2 / 3);

/**
 * Room above the ground square for whatever stands on it, in the camera's own units.
 *
 * World +Y draws √(2/3) up the screen, so this is about two tile units of height: a wizard with
 * his hat, a doorway, the lip of a hill behind the subject. Without it a framing tight enough to
 * hold a room would cut the heads off everyone in it.
 */
export const HEADROOM = 2 * GROUND_UP;

/** How high above the ground the camera aims on a tile with a `set`: the shot's x and z are seen at this height. */
export const SET_LOOK = 0.9;

/** The frustum the stage builds at zoom 1: half-height 9, half-width 9 × aspect (dioramaStage.resize). */
export const HALF_HEIGHT = 9;

/**
 * The camera zoom that holds a square of ground `width` across, on a viewport of this aspect.
 *
 * Fits both ways and takes the tighter, so the square is visible whatever the window's shape: a
 * phone held upright shows more ground than a wide monitor rather than cropping the scene.
 */
export function zoomFor(width: number, aspect: number): number {
  const w = Math.max(width, 0.5);
  const a = aspect > 0 ? aspect : 1;
  const across = (2 * HALF_HEIGHT * a) / (w * GROUND_ACROSS);
  const up = (2 * HALF_HEIGHT) / (w * GROUND_UP + HEADROOM);
  return Math.min(across, up);
}

/** A phone held upright, 390×844: the window `portrait` is written for, and the narrowest it is blended to. */
export const PHONE_ASPECT = 390 / 844;

/**
 * The part of a phone's screen its own controls cover, as fractions of its height: the title bar
 * and date above, the narration card and the playback bar below. A figure under either is on
 * the screen but not seen, so `onScreen` can be asked to keep clear of them.
 */
export const PHONE_CHROME = { top: 0.12, bottom: 0.26 } as const;

/**
 * The width of ground this shot holds on a window of this aspect: `width` on a monitor or any
 * window as wide as it is tall, the shot's `portrait` on a phone, and between them the two
 * blended through their ratio, so rotating a tablet or dragging a window's edge glides rather
 * than jumps. A shot without a `portrait` is its width everywhere. Pure, so it follows `t`
 * and the window and nothing else.
 */
export function framingWidth(shot: Framing, aspect: number): number {
  if (shot.portrait === undefined) return shot.width;
  const k = Math.min(1, Math.max(0, (1 - aspect) / (1 - PHONE_ASPECT)));
  return shot.width * (shot.portrait / shot.width) ** k;
}

/** The camera zoom for a shot on a window of this aspect: `zoomFor` of the width it holds there. */
export function zoomForShot(shot: Framing, aspect: number): number {
  return zoomFor(framingWidth(shot, aspect), aspect);
}

const smooth = (u: number) => u * u * (3 - 2 * u);

const mix = (a: Framing, b: Framing, f: number): Framing => {
  const out: Framing = {
    x: a.x + (b.x - a.x) * f,
    z: a.z + (b.z - a.z) * f,
    // Widths read as a ratio, not a difference: halving the frame should feel the same move
    // whether it starts at the whole tile or at one room, so this eases through their logarithms.
    width: a.width * (b.width / a.width) ** f,
  };
  // A key without a portrait width means its width, so the move works between any two keys.
  if (a.portrait !== undefined || b.portrait !== undefined) {
    const from = a.portrait ?? a.width, to = b.portrait ?? b.width;
    out.portrait = from * (to / from) ** f;
  }
  return out;
};

/**
 * The framing at t: each key's shot at its own t, eased between keys, held before the first and
 * after the last. Without keys there is no staged framing and the view stays where it is.
 */
export function framingAt(keys: readonly CameraKey[] | undefined, t: number): Framing | undefined {
  if (!keys?.length) return undefined;
  const at = (k: CameraKey): Framing => (k.portrait === undefined ? { x: k.x, z: k.z, width: k.width } : { x: k.x, z: k.z, width: k.width, portrait: k.portrait });
  if (t <= keys[0].t) return at(keys[0]);
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t < b.t) {
      const u = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1;
      return mix(at(a), at(b), smooth(u));
    }
  }
  return at(keys[keys.length - 1]);
}

/**
 * Is the ground at (x, z) inside the shot, with `margin` to spare? The shot's promise is the
 * square of ground `width` across, centred on its look-at point, whatever the viewport's shape
 * (`zoomFor`), so that square is what counts as in frame. A point that merely lands on screen
 * beyond it, on a wide window, is not counted. This is the promise at the default, wide framing;
 * what a phone promises is `onScreen`.
 */
export function inFrame(shot: Framing | undefined, x: number, z: number, margin = 0): boolean {
  if (!shot) return false;
  const half = shot.width / 2 - margin;
  return Math.abs(x - shot.x) <= half + 1e-9 && Math.abs(z - shot.z) <= half + 1e-9;
}

// ---------- The world view's camera (scene/worldStage.ts) ----------
//
// The map is read, not stood in: orthographic, north at the top, looking down from MAP_ELEVATION
// above the ground with no rotation, so a place is always where the reader's memory of the map
// puts it. A ground vector (dx, dz) lands at (dx, −dz·sin(elevation)) on screen, so a square of
// side w spans w across and w·sin(elevation) up, and the peaks standing on it need headroom
// (a mountain of height h draws h·cos(elevation) above its foot).

/** Degrees the world camera looks down from the horizon: steeper than the tiles' isometric 35°, so the map stays a map. */
export const MAP_ELEVATION = 55;
const MAP_SIN = Math.sin((MAP_ELEVATION * Math.PI) / 180);
const MAP_COS = Math.cos((MAP_ELEVATION * Math.PI) / 180);
/** How much of the ground the world camera holds at zoom 1: half the height, in map units (ten miles). */
export const MAP_HALF_HEIGHT = 30;
/** Room above the ground square for the highest crests (height 5 reaches about 3 units), in the camera's own units. */
export const MAP_HEADROOM = 3 * MAP_COS;

/** Which way the world camera is from its target: due south and above, so it looks north. */
export const MAP_VIEW = { y: MAP_SIN, z: MAP_COS };

/** The camera zoom that holds a square of ground `width` (map units) across, on a viewport of this aspect: the map's `zoomFor`. */
export function mapZoomFor(width: number, aspect: number): number {
  const w = Math.max(width, 0.5);
  const a = aspect > 0 ? aspect : 1;
  const across = (2 * MAP_HALF_HEIGHT * a) / w;
  const up = (2 * MAP_HALF_HEIGHT) / (w * MAP_SIN + MAP_HEADROOM);
  return Math.min(across, up);
}

/**
 * Is the ground at (x, z) on the screen of a window of this aspect, with its figure whole there?
 *
 * The phone's promise, where `inFrame` is the monitor's: on an upright phone the shot holds a
 * column of ground as wide as the screen, not a square (`portrait` is how wide), and the ring
 * of figures it is written for may stand outside the square and inside the column. `margin` is
 * half a figure's width at the sides; a figure's head needs `HEADROOM` above the ground at the
 * top; and `chrome` (PHONE_CHROME) keeps feet and head clear of the controls that cover part of
 * the screen. The shot is centred in the window, as the app centres it.
 */
export function onScreen(
  shot: Framing | undefined, x: number, z: number, aspect: number, margin = 0, chrome?: { top: number; bottom: number },
): boolean {
  if (!shot) return false;
  const zoom = zoomForShot(shot, aspect);
  const halfAcross = (HALF_HEIGHT * aspect) / zoom, halfUp = HALF_HEIGHT / zoom;
  const dx = x - shot.x, dz = z - shot.z;
  const u = (dx - dz) / Math.SQRT2, v = -(dx + dz) / Math.sqrt(6);
  if (Math.abs(u) > halfAcross - margin + 1e-9) return false;
  // fractions of the screen's height from its top: the head above the point, the feet at it
  const head = 0.5 - (v + HEADROOM) / (2 * halfUp), feet = 0.5 - v / (2 * halfUp);
  return head >= (chrome?.top ?? 0) - 1e-9 && feet <= 1 - (chrome?.bottom ?? 0) + 1e-9;
}
