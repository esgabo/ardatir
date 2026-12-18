// How far each of a set's parts has burnt or sunk at a moment (staging.yaml `kit`, types.ts
// `KitKey`; DESIGN §9.7), and what follows from it: where a sinking part stands, how it fades and
// where the one fire light goes. Pure in `t`, like a cover's lift, so a town burnt by scrubbing
// back and forth is the town burnt by playing through.

import * as THREE from 'three';
import type { KitKey } from '../data/types';
import { amountAt } from './reveal';

/**
 * How far every part the staging names has gone at `t`, by part: 0 as built, 1 burnt out or
 * sunk. Eased between that part's own keys as a cover is (`amountAt`); a part never named is
 * absent, which the set reads as 0.
 */
export function kitAt(keys: readonly KitKey[] | undefined, t: number): Map<string, number> {
  const tracks = new Map<string, KitKey[]>();
  for (const k of keys ?? []) {
    const track = tracks.get(k.part);
    if (track) track.push(k);
    else tracks.set(k.part, [k]);
  }
  return new Map([...tracks].map(([part, track]) => [part, amountAt(track, t)]));
}

/** How far a part leans as it goes under, radians: a few degrees, enough to read as foundering. */
export const SINK_TILT = (8 * Math.PI) / 180;

/** A tiny repeatable hash in [0, 1). */
export function rnd(i: number, k: number): number {
  const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Where a sinking part stands at an amount, as a move of the part as built: down by its own height,
 * leaning about its foot the way its name says. The set draws it so, and a staging that stands
 * somebody on a part that is coming up or going down reads the same place.
 */
export function sinkMatrix(name: string, foot: THREE.Vector3, height: number, amount: number): THREE.Matrix4 {
  const way = rnd([...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0), 5) * Math.PI * 2;
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(way), 0, Math.sin(way)), SINK_TILT * amount);
  return new THREE.Matrix4()
    .compose(new THREE.Vector3(foot.x, foot.y - amount * height, foot.z), turn, new THREE.Vector3(1, 1, 1))
    .multiply(new THREE.Matrix4().makeTranslation(-foot.x, -foot.y, -foot.z));
}

/** How much of a sinking part is still seen: whole while it goes under, gone by the end. */
export function sinkFade(amount: number): number {
  const u = Math.min(1, Math.max(0, (amount - 0.5) * 2));
  return 1 - u * u * (3 - 2 * u);
}

export interface Point { x: number; y: number; z: number }

/** The one fire light of a set: how bright, how far it goes, and where it stands. */
export interface FireLight { intensity: number; reach: number; at: Point }

/** The light a part burning in full gives, and how far it carries from where it burns. */
export const BURN_LIGHT = 14;
export const BURN_REACH = 6;

/**
 * A set has one fire light however much of it burns (a point light is paid for by every material
 * on the screen). It is as bright as the largest fire, and stands among the burning parts'
 * `fx-fire*` markers, each pulling by the cube of its amount, so it keeps to the strongest fire
 * and still passes to another without a jump. The kit's hearth pulls with its own strength, so
 * where nothing burns the light is the hearth's, unchanged. Undefined: no fire at all.
 */
export function fireLightAt(
  hearth: FireLight | undefined,
  fires: readonly { amount: number; at: Point }[],
): FireLight | undefined {
  const burning = fires.filter((f) => f.amount > 0);
  if (!burning.length) return hearth;
  const pull = [
    ...hearth ? [{ weight: hearth.intensity, at: hearth.at }] : [],
    ...burning.map((f) => ({ weight: BURN_LIGHT * f.amount ** 3, at: f.at })),
  ];
  const total = pull.reduce((sum, p) => sum + p.weight, 0);
  const mean = (axis: keyof Point) => pull.reduce((sum, p) => sum + p.weight * p.at[axis], 0) / total;
  const at = { x: mean('x'), y: mean('y'), z: mean('z') };
  // From a light between two fires the reach has to cover the way to both.
  const spread = Math.max(...burning.map((f) => f.amount * Math.hypot(f.at.x - at.x, f.at.y - at.y, f.at.z - at.z)));
  const share = 1 - (hearth?.intensity ?? 0) / total;
  const from = hearth?.reach ?? 0;
  return {
    intensity: Math.max(hearth?.intensity ?? 0, BURN_LIGHT * Math.max(...burning.map((f) => f.amount))),
    reach: hearth ? from + (BURN_REACH + spread - from) * share : BURN_REACH + spread,
    at,
  };
}
