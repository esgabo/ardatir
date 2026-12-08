// How much render to ask for. One setting turns the shadow map, the haze, the pixel ratio and
// the counts of small moving things (smoke puffs, spray, fireflies) down together, so a phone
// gets a diorama that looks like the same object, only cheaper.
//
// Nothing here changes what happens in a scene: every one of these is a cost, never story state,
// so the same `t` lands on the same frame at every quality. Contact shadows stay on all the way
// down — they are a handful of flat discs, and with the shadow map gone they are the only thing
// left holding the figures on the ground.
//
// The haze is not here either, and on purpose. It is a term in the shaders three.js already
// compiles, not a pass of its own, so switching it off would buy a device nothing and cost it
// the depth of the scene. Every quality gets the same air.
//
// The guessing below is coarse on purpose: it is only where a visit starts. Behind the loading card,
// where nobody sees it, the device is then measured on the scene it is about to show (measure.ts),
// and a slow one is taken a level down (`stepDown`, #187). A measured level only ever goes down, and
// is kept apart from the visitor's own choice, which they make with `?quality=` and which is never
// measured over. `?quality=auto` forgets both. The `?perf` readout (perfHud.ts) says which it was.

import { frameStats } from '../perfStats.ts';

export type Quality = 'low' | 'medium' | 'high';

export interface QualitySettings {
  /** The sun's shadow map: off on `low`, where contact shadows carry it alone. */
  shadows: boolean;
  shadowMap: number;
  contactShadows: boolean;
  maxPixelRatio: number;
  smokePuffs: number;
  fireflies: number;
  sprayPoints: number;
  /**
   * The grid of the world view's terrain, in map units (ten miles): the finest the geography is
   * drawn at is 1, and a bigger cell is a coarser, cheaper mesh and a quicker build. The terrain is
   * computed on the device at load, so on a phone this is what keeps the map arriving in
   * moments (scene/mapTerrain.ts builds a geography wider than the budget at the finest cell that fits).
   */
  mapCell: number;
  /** The most trees the world view stands on its woods (one instanced mesh of five faces a tree): none on `low`. */
  mapTrees: number;
}

export const QUALITY: Record<Quality, QualitySettings> = {
  high: { shadows: true, shadowMap: 2048, contactShadows: true, maxPixelRatio: 2, smokePuffs: 9, fireflies: 9, sprayPoints: 40, mapCell: 1, mapTrees: 2000 },
  medium: { shadows: true, shadowMap: 1024, contactShadows: true, maxPixelRatio: 1.5, smokePuffs: 6, fireflies: 6, sprayPoints: 22, mapCell: 1.5, mapTrees: 900 },
  low: { shadows: false, shadowMap: 512, contactShadows: true, maxPixelRatio: 1, smokePuffs: 4, fireflies: 4, sprayPoints: 10, mapCell: 2, mapTrees: 0 },
};

export const QUALITIES: readonly Quality[] = ['low', 'medium', 'high'];

/**
 * What one frame of any view may cost at each quality, the shadow pass counted in the draw calls
 * (#30). Bytes and render counts come out the same on every machine, so they are what gates:
 * `npm run perf` fails a scenario over its quality's line (docs/ART.md, "Budgets").
 */
export const RENDER_BUDGETS: Record<Quality, { drawCalls: number; triangles: number }> = {
  low: { drawCalls: 150, triangles: 300_000 },
  medium: { drawCalls: 300, triangles: 500_000 },
  high: { drawCalls: 400, triangles: 750_000 },
};

export function isQuality(v: string | null | undefined): v is Quality {
  return !!v && (QUALITIES as readonly string[]).includes(v);
}

/** What we can see of the device without asking it to draw anything. */
export interface DeviceHints {
  /** `navigator.hardwareConcurrency`, where the browser reports it. */
  cores?: number;
  /** `navigator.deviceMemory` in GB, which only some browsers report. */
  memory?: number;
  /** A touch screen rather than a mouse (`(pointer: coarse)`). */
  coarsePointer?: boolean;
}

/**
 * A first guess at what a device can afford, from what it will tell us for free.
 *
 * Deliberately pessimistic about touch devices: a phone that can manage `high` loses a little
 * depth of haze, while a phone that cannot manage `medium` drops frames through the whole event,
 * which is the one thing that stops a scene working.
 */
export function detectQuality(d: DeviceHints = {}): Quality {
  const cores = d.cores ?? 4;
  const memory = d.memory ?? 4;
  if (cores <= 2 || memory <= 2) return 'low';
  if (d.coarsePointer) return cores >= 8 && memory >= 6 ? 'medium' : 'low';
  if (cores <= 4 || memory <= 4) return 'medium';
  return 'high';
}

/**
 * The quality to use: what was asked for, else the visitor's own remembered choice, else the level
 * this device was measured at, else the guess. `auto` goes straight to the guess.
 */
export function chooseQuality(asked: string | null | undefined, remembered: string | null | undefined, device: DeviceHints = {}, measured?: string | null): Quality {
  if (isQuality(asked)) return asked;
  if (asked === 'auto') return detectQuality(device);
  if (isQuality(remembered)) return remembered;
  if (isQuality(measured)) return measured;
  return detectQuality(device);
}

/** Why the quality is what it is, for the ?perf readout. `remembered` is the visitor's own choice. */
export type QualitySource = 'asked' | 'remembered' | 'measured' | 'guessed';

/** Which of the four `chooseQuality` went by. */
export function qualitySource(asked: string | null | undefined, remembered: string | null | undefined, measured?: string | null): QualitySource {
  if (isQuality(asked)) return 'asked';
  if (asked === 'auto') return 'guessed';
  if (isQuality(remembered)) return 'remembered';
  return isQuality(measured) ? 'measured' : 'guessed';
}

/** Where the visitor's own choice and the measured level are kept: apart, so one never passes for the other. */
export const CHOSEN_KEY = 'ardatir.quality';
export const MEASURED_KEY = 'ardatir.quality.measured';

export type QualityStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Storage may be refused, and then a visit simply remembers nothing. */
function tryStore<T>(act: () => T): T | undefined {
  try { return act(); } catch { return undefined; }
}

/** The quality a visit starts at, from `?quality=` and what is stored, keeping the storage in step. */
export function settleQuality(asked: string | null | undefined, store: QualityStore | undefined, device: DeviceHints): { quality: Quality; why: QualitySource } {
  if (asked === 'auto') {
    // The choice goes too: left in place it would be back on the next visit and nothing would be measured.
    tryStore(() => store?.removeItem(CHOSEN_KEY));
    tryStore(() => store?.removeItem(MEASURED_KEY));
  }
  const chosen = tryStore(() => store?.getItem(CHOSEN_KEY));
  const measured = tryStore(() => store?.getItem(MEASURED_KEY));
  if (isQuality(asked)) tryStore(() => store?.setItem(CHOSEN_KEY, asked));
  return { quality: chooseQuality(asked, chosen, device, measured), why: qualitySource(asked, chosen, measured) };
}

export function rememberMeasured(store: QualityStore | undefined, quality: Quality): void {
  tryStore(() => store?.setItem(MEASURED_KEY, quality));
}

/** Only what nobody chose is measured, and only where there is a level to step down to. */
export function shouldMeasure(why: QualitySource, quality: Quality): boolean {
  return (why === 'guessed' || why === 'measured') && quality !== 'low';
}

/** Fewer frames than this say too little to act on. */
const ENOUGH_FRAMES = 20;
/** A median frame over this is under thirty a second (#30). */
const SLOW_FRAME_MS = 33;

/** One level down when the frames measured are slow, else the same. Never below `low`. */
export function stepDown(q: Quality, frameMs: readonly number[]): Quality {
  if (frameMs.length < ENOUGH_FRAMES || frameStats(frameMs, Infinity).median <= SLOW_FRAME_MS) return q;
  return QUALITIES[Math.max(0, QUALITIES.indexOf(q) - 1)];
}
