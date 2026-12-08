// Where a host is at `t` of an arc's telling (staging.yaml `hosts`, docs/DESIGN.md §4.10).
// Pure, like the light and the framing: read from the keyframes alone, so a scrub or a deep
// link lands on exactly the same map. `ambient` may add the crawl of a column, never move it.
//
// A host is a mark on a map, not figures: this gives the stage what to draw and where, and
// nothing about how.

import type { Host, HostKeyframe, HostMark } from '../data/types';

/** A place's position on the arc's map: the caller picks the `Place.map` entry whose `on` is the arc's `map`. */
export type PlaceXZ = (placeId: string) => { x: number; z: number } | undefined;

/**
 * The shortest a host's name may be on, or off between two showings, in `t`: less reads as a blink (#212). The build
 * holds a quiet stretch and what is named beside it to this.
 */
export const NAME_MIN_GAP = 0.01;

export interface HostState {
  x: number;
  z: number;
  mark: HostMark;
  weight: number;
  /** Whether the host is on the map at all: not before its first keyframe, not once faded. */
  on: boolean;
  /** How much of the mark is left, 1 → 0. A host that is not `on` has 0. */
  fade: number;
  /** Whether its name may be shown: the staging's word (`named: false` on a keyframe), until the next keyframe. */
  named: boolean;
  /** Radians, the way it is travelling, or last travelled: atan2(dx, dz) as a figure's, +Z (0) until it first has somewhere to go. It turns at a keyframe, as the stretch to the next begins. */
  heading: number;
}

function resolve(k: HostKeyframe, placeXZ: PlaceXZ, what: string): { x: number; z: number } {
  if (k.at !== undefined) {
    const p = placeXZ(k.at);
    if (!p) throw new Error(`${what}: place "${k.at}" has no position on this map`);
    return p;
  }
  if (k.x === undefined || k.z === undefined) throw new Error(`${what}: a keyframe needs \`at\` or x and z`);
  return { x: k.x, z: k.z };
}

/**
 * Where `host` is at `t`, with `placeXZ` giving a place's coordinates on the arc's map.
 *
 * Before the first keyframe the host is not on the map: that is how one arrives. A keyframe's
 * `mark` and `weight` hold from there on. A `fade` keyframe is a host destroyed or dispersed:
 * it moves to the keyframe's position like any other and thins to nothing on the way, gone at
 * the keyframe. A keyframe after a `fade` brings the host back: it arrives there, as at a first.
 */
export function hostAt(host: Host, t: number, placeXZ: PlaceXZ): HostState {
  const ks = host.keyframes;
  const off = (mark: HostMark, weight: number, x: number, z: number, heading: number): HostState =>
    ({ x, z, mark, weight, on: false, fade: 0, named: false, heading });
  if (!ks.length || t < ks[0].t) {
    const first = ks.length ? resolve(ks[0], placeXZ, 'host') : { x: 0, z: 0 };
    return off(ks[0]?.mark ?? host.mark, ks[0]?.weight ?? host.weight, first.x, first.z, 0);
  }

  let i = 0;
  while (i + 1 < ks.length && ks[i + 1].t <= t) i++;

  let mark = host.mark, weight = host.weight;
  for (let k = 0; k <= i; k++) {
    if (ks[k].mark) mark = ks[k].mark!;
    if (ks[k].weight !== undefined) weight = ks[k].weight!;
  }

  // Where each keyframe puts it, and the way each stretch between two runs. A stretch out of a
  // fade keyframe is no travel at all: the host is gone, and arrives at the next keyframe.
  const pos = ks.slice(0, Math.min(i + 2, ks.length)).map((k, n) => resolve(k, placeXZ, `host keyframe ${n}`));
  const travels = (k: number) => ks[k].action !== 'fade';
  let heading = 0;
  for (let k = 0; k < i; k++) {
    const dx = pos[k + 1].x - pos[k].x, dz = pos[k + 1].z - pos[k].z;
    if (travels(k) && (dx || dz)) heading = Math.atan2(dx, dz);
  }

  const a = pos[i];
  const j = i + 1;
  if (ks[i].action === 'fade') return off(mark, weight, a.x, a.z, heading);
  const named = ks[i].named !== false;
  if (j >= ks.length) return { ...a, mark, weight, on: true, fade: 1, named, heading };

  const u = (t - ks[i].t) / (ks[j].t - ks[i].t);
  const b = pos[j];
  const dx = b.x - a.x, dz = b.z - a.z;
  if (dx || dz) heading = Math.atan2(dx, dz);
  const fade = ks[j].action === 'fade' ? 1 - u : 1;
  return { x: a.x + dx * u, z: a.z + dz * u, mark, weight, on: fade > 0, fade: Math.max(fade, 0), named, heading };
}
