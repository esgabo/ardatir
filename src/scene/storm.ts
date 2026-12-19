// A storm over a diorama (staging.yaml `storm`, types.ts `Storm`; DESIGN §9.8): how hard it rains at
// a moment, where the drops land, and how lightning lights the scene. Pure, so a scrub or a deep link
// lands on the same storm.
//
// Flashes are the one thing here that can hurt somebody, so they are held twice over: the build keeps
// them at least `LIGHTNING_GAP` apart, and a strike changes pale stone and the sky by less than a
// tenth of white's luminance, which is under WCAG's general-flash threshold however often it is seen.
// A visitor who has asked for less motion sees none at all.

import type { Storm } from '../data/types';
import { rnd } from './kitState.ts';
import { lerpColour, type Light } from './lighting.ts';
import { amountAt } from './reveal.ts';

/** A strike's one soft pulse, in seconds of the playhead: it comes up, then dies away. */
export const LIGHTNING_RISE = 0.12;
export const LIGHTNING_FALL = 0.8;

/** How hard it rains at t: 0 dry to 1 pouring. */
export function rainAt(storm: Storm | undefined, t: number): number {
  return storm?.keys.length ? amountAt(storm.keys, t) : 0;
}

/** How bright lightning is at t, 0 to 1: `secondsAt` is the clock's, so a strike lasts as long on every recording. */
export function lightningAt(storm: Storm | undefined, t: number, secondsAt: (t: number) => number): number {
  let lit = 0;
  for (const strike of storm?.lightning ?? []) {
    const since = secondsAt(t) - secondsAt(strike);
    if (since <= 0 || since >= LIGHTNING_RISE + LIGHTNING_FALL) continue;
    const u = since < LIGHTNING_RISE ? since / LIGHTNING_RISE : 1 - (since - LIGHTNING_RISE) / LIGHTNING_FALL;
    lit = Math.max(lit, u * u * (3 - 2 * u));
  }
  return lit;
}

/**
 * The light a full strike adds on a surface that faces the sky, in three.js's irradiance weighted by
 * how bright each colour is. Pale stone (albedo 0.35) gets 0.35 / π of it, under a tenth of white.
 */
const STRIKE = 0.8;

/** The relative luminance of a colour. */
function luminance(colour: string): number {
  const n = parseInt(colour.slice(1), 16);
  const linear = (v: number) => (v <= 10 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear((n >> 16) & 255) + 0.7152 * linear((n >> 8) & 255) + 0.0722 * linear(n & 255);
}

/**
 * The light with a strike on it, `amount` from 0 to 1: the sky light whitens and gains the same
 * whatever the hour and the place, and the air behind the tile goes blue-grey. The sun, the lamps
 * and the fire stay as they were.
 */
export function struck(light: Light, amount: number): Light {
  if (amount <= 0) return light;
  const sky = lerpColour(light.sky, '#dde6ff', amount);
  return {
    ...light,
    sky,
    hemiIntensity: (light.hemiIntensity * luminance(light.sky) + STRIKE * amount) / luminance(sky),
    background: lerpColour(light.background, '#384460', amount),
    fog: lerpColour(light.fog, '#465374', amount),
  };
}

/** The light as the storm leaves it at t: unchanged without one, and for reduced motion. */
export function stormLit(light: Light, storm: Storm | undefined, t: number, secondsAt: (t: number) => number, calm: boolean): Light {
  return calm ? light : struck(light, lightningAt(storm, t, secondsAt));
}

/** Whether this visitor has asked for less motion, read as it stands now. */
export function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export interface Drop {
  x: number;
  z: number;
  /** Where in its fall the streak is at the start, 0 to 1. */
  phase: number;
  /** How high above its landing it falls from. */
  top: number;
}

/**
 * How high above its landing a streak starts, and the least worth drawing. The diorama's camera looks
 * along (1, 1, 1), so rain in front of a cave is drawn across it: a drop there falls from only as high
 * as keeps it below the dry patch in the picture, and one with no room for a fall is left out.
 */
const HEIGHT = 3.5;
const LOWEST = 0.5;
/** Half the tile's mesh: rain past it falls on the air beside the tile (#382, review of PR 496). */
const HALF = 7;

/** Where `count` streaks land, spread over the rain patches and clear of the dry ones: the same every time. */
export function rainDrops(storm: Storm, count: number): Drop[] {
  const { rain, dry = [] } = storm;
  const inside = (p: { x: number; z: number; rx: number; rz: number }, x: number, z: number) => ((x - p.x) / p.rx) ** 2 + ((z - p.z) / p.rz) ** 2 <= 1;
  const west = Math.min(...rain.map((p) => p.x - p.rx)), east = Math.max(...rain.map((p) => p.x + p.rx));
  const north = Math.min(...rain.map((p) => p.z - p.rz)), south = Math.max(...rain.map((p) => p.z + p.rz));
  const covered = (x: number, z: number) => dry.some((p) => inside(p, x, z));
  /** How high a drop landing here can start: seen from the camera, a point `up` over it lies over the ground `up` behind. */
  const room = (x: number, z: number) => {
    let up = 0;
    while (up < HEIGHT && !covered(x - up - 0.05, z - up - 0.05)) up += 0.05;
    return Math.min(HEIGHT, up);
  };
  const out: Drop[] = [];
  // Rain that is all under cover lands nowhere: stop trying after a while rather than for ever.
  for (let i = 0; out.length < count && i < 100 * count; i++) {
    const x = west + (east - west) * rnd(i, 11), z = north + (south - north) * rnd(i, 12);
    if (Math.abs(x) > HALF || Math.abs(z) > HALF || !rain.some((p) => inside(p, x, z)) || covered(x, z)) continue;
    const top = room(x, z);
    if (top >= LOWEST) out.push({ x, z, phase: rnd(i, 13), top });
  }
  return out;
}
