// How a crowd figure is built of parts, what it wears and how it moves (#479). Pure: no three.js.
//
// A figure is one mesh whose every corner says which part it belongs to and which optional piece
// (a helm, a skirt, a spear) it is. Each instance carries a set of angles, one per part, and a mask
// of the pieces it wears; the vertex shader (crowd.ts) turns the parts about their joints and folds
// away the pieces it does not wear. `posePoint` is the same turning on the processor, for tests.
//
// The legs are driven by the ground covered, never by the idle clock, so a walking crowd's planted
// foot stays where it was put and a standing one does not march.

import type { CrowdBodyName, CrowdModel } from '../data/crowd.ts';
import { hash } from './util';

/** The parts a corner can belong to, in the order the model files write them (crowd.py). */
export const PARTS = [
  'root', 'spine', 'head', 'thigh-l', 'shin-l', 'thigh-r', 'shin-r',
  'arm-l', 'fore-l', 'arm-r', 'fore-r', 'grip-l', 'weapon-l', 'grip-r', 'weapon-r',
] as const;
export type PartName = (typeof PARTS)[number];
export const PART = Object.fromEntries(PARTS.map((p, i) => [p, i])) as Record<PartName, number>;

/** The optional pieces; 0 is what everybody has. A corner's code is `part + 15 * tag`. */
export const TAG = {
  helm: 1, hood: 2, hair: 3, cap: 4, beard: 5, skirt: 6, cloak: 7, spear: 8, bow: 9, mattock: 10, axe: 11,
  'hang-l': 12, 'hang-r': 13, 'grip-l': 14, 'grip-r': 15, long: 16,
} as const;
export type TagName = keyof typeof TAG;
export const CODE = 15;

/** Whether a figure with this mask wears a tag. */
export const worn = (mask: number, tag: number) => tag === 0 || Math.floor(mask / 2 ** (tag - 1)) % 2 === 1;
const maskOf = (tags: TagName[]) => tags.reduce((m, t) => m + 2 ** (TAG[t] - 1), 0);

export type Axis = 'x' | 'y' | 'z';
/** How parts hang from one another, what axis each turns about and which angle turns it. */
export interface Rig {
  parent: number[];
  axis: Axis[];
  /** The index of the part's angle in an instance's 14; -1 never turns. */
  slot: number[];
}
export const SLOTS = 14;

const rig = (parts: [string, number, Axis, number][]): Rig => ({
  parent: parts.map((p) => p[1]), axis: parts.map((p) => p[2]), slot: parts.map((p) => p[3]),
});

/** People: the legs from the hips, the back over them, the head and arms on the back; a holding
 * forearm (`grip`) on the upper arm, and what it holds turning in the hand. */
export const HUMAN_RIG: Rig = rig([
  ['root', -1, 'x', -1], ['spine', 0, 'z', 0], ['head', 1, 'y', 1],
  ['thigh-l', 0, 'x', 2], ['shin-l', 3, 'x', 3], ['thigh-r', 0, 'x', 4], ['shin-r', 5, 'x', 5],
  ['arm-l', 1, 'x', 6], ['fore-l', 7, 'x', 7], ['arm-r', 1, 'x', 8], ['fore-r', 9, 'x', 9],
  ['grip-l', 7, 'x', 10], ['weapon-l', 11, 'x', 11], ['grip-r', 9, 'x', 12], ['weapon-r', 13, 'x', 13],
]);

/** Beasts, birds and spiders, drawn in code (crowd.ts): the part numbers are their own. */
export const WOLF_PARTS = { body: 0, head: 1, fl: 2, fr: 3, bl: 4, br: 5 } as const;
export const WOLF_RIG: Rig = rig([
  ['body', -1, 'x', -1], ['head', 0, 'x', 1], ['fl', 0, 'x', 2], ['fr', 0, 'x', 3], ['bl', 0, 'x', 4], ['br', 0, 'x', 5],
]);
export const EAGLE_PARTS = { body: 0, 'wing-l': 1, 'wing-r': 2 } as const;
export const EAGLE_RIG: Rig = rig([['body', -1, 'x', -1], ['wing-l', 0, 'z', 2], ['wing-r', 0, 'z', 3]]);
/** A spider's eight legs, fore to hind on each side, turned about its upright axis. */
export const SPIDER_RIG: Rig = rig([
  ['body', -1, 'x', -1],
  ...Array.from({ length: 8 }, (_, k): [string, number, Axis, number] => [`leg-${k}`, 0, 'y', 2 + k]),
]);
export const RIGS: Record<CrowdBodyName, Rig> = {
  man: HUMAN_RIG, elf: HUMAN_RIG, dwarf: HUMAN_RIG, goblin: HUMAN_RIG, hobbit: HUMAN_RIG,
  wolf: WOLF_RIG, eagle: EAGLE_RIG, spider: SPIDER_RIG,
};

export type Vec = [number, number, number];

/** A corner of part `part` turned by the angles, about the joints, child first: what the shader does. */
export function posePoint(r: Rig, pivots: Vec[], point: Vec, part: number, angles: ArrayLike<number>): Vec {
  let [x, y, z] = point;
  for (let p = part; p >= 0; p = r.parent[p]) {
    const s = r.slot[p];
    if (s < 0) continue;
    const c = Math.cos(angles[s]), n = Math.sin(angles[s]), [px, py, pz] = pivots[p];
    const dx = x - px, dy = y - py, dz = z - pz;
    if (r.axis[p] === 'x') { y = py + dy * c - dz * n; z = pz + dy * n + dz * c; }
    else if (r.axis[p] === 'y') { x = px + dx * c + dz * n; z = pz - dx * n + dz * c; }
    else { x = px + dx * c - dy * n; y = py + dx * n + dy * c; }
  }
  return [x, y, z];
}

/** How far a leg swings either side of upright, walking and running. */
const SWING = { walk: 0.45, run: 0.68 };
/** In a long skirt the steps are short and quick, or the legs would come through it. */
const SKIRT_SWING = { walk: 0.26, run: 0.34 };
/** How far the knee folds as its leg comes through. */
const KNEE = { walk: 0.95, run: 1.35 };

/** The ground one whole stride (two steps) covers, for legs `leg` long from hip to sole. */
export function cycleLength(leg: number, run: boolean, skirt = false): number {
  const swing = skirt ? SKIRT_SWING : SWING;
  return 4 * leg * Math.sin(run ? swing.run : swing.walk);
}

export interface HumanState {
  /** Ground the army has covered along its path at this `t`. */
  distance: number;
  /** How much it is walking: 0 standing, 1 under way; eased at both ends of a march. */
  amp: number;
  run: boolean;
  fight: boolean;
  /** How far into the fighting stance, 0 to 1; all the way if unsaid. */
  stance?: number;
  /** Seconds of idle motion only. */
  ambient: number;
  /** This figure's own place in the stride and in the idle motions. */
  phase: number;
  /** What it wears (`variantMask`): a weapon arm is held, not swung. */
  mask: number;
  /** Down on the ground: nothing moves. */
  still?: boolean;
}

const has = (mask: number, t: TagName) => worn(mask, TAG[t]);
/** The angle a stride is at: 0..2π per cycle. */
const stride = (s: HumanState, leg: number) => (Math.PI * 2 * s.distance) / cycleLength(leg, s.run, has(s.mask, 'skirt')) + s.phase;
const swingOf = (s: HumanState) => (has(s.mask, 'skirt') ? SKIRT_SWING : SWING)[s.run ? 'run' : 'walk'];

/** How far the body sits down as the legs open, so that the planted sole stays on the ground. */
export function bodyDrop(s: HumanState, leg: number): number {
  const a = swingOf(s);
  const tri = (2 / Math.PI) * Math.asin(Math.sin(stride(s, leg)));
  return leg * (1 - Math.cos(Math.asin(Math.sin(a) * s.amp * tri)));
}

/** The fourteen angles of a person. `leg` is its hip height, in the units `distance` is in. */
export function poseHuman(s: HumanState, leg: number): number[] {
  const out = new Array<number>(SLOTS).fill(0);
  if (s.still) return out;
  const at = (p: PartName, v: number) => { out[HUMAN_RIG.slot[PART[p]]] = v || 0; };
  const a = swingOf(s), knee = s.run ? KNEE.run : KNEE.walk;
  const phi = stride(s, leg);
  // A triangle, not a sine: the planted foot then moves back at exactly the pace the body goes on.
  const tri = (2 / Math.PI) * Math.asin(Math.sin(phi));
  const hip = Math.asin(Math.sin(a) * s.amp * tri);
  at('thigh-l', -hip);
  at('thigh-r', hip);
  at('shin-l', knee * s.amp * Math.max(0, Math.cos(phi)));
  at('shin-r', knee * s.amp * Math.max(0, -Math.cos(phi)));

  // The back sways and the head looks about as it stands; arms hang and swing against the legs.
  at('spine', 0.028 * Math.sin(s.ambient * 1.1 + s.phase * 1.7));
  at('head', (1 - s.amp) * 0.32 * Math.sin(s.ambient * 0.43 + s.phase * 2.3));
  const idle = (1 - s.amp) * 0.05 * Math.sin(s.ambient * 0.9 + s.phase);
  // An arm that holds something is carried still.
  const swing = 0.62 * a * s.amp * tri;
  if (!has(s.mask, 'grip-l')) at('arm-l', swing + idle);
  if (!has(s.mask, 'grip-r')) at('arm-r', -swing - idle);
  at('fore-l', -0.18 - (s.run ? 0.9 : 0.25) * s.amp);
  at('fore-r', -0.18 - (s.run ? 0.9 : 0.25) * s.amp);

  if (!s.fight) return out;
  const u = s.stance ?? 1;
  if (u >= 1) return fightingPose(s, out, leg);
  // Taking it up or letting it go: part way between how it stands and how it fights.
  const rest = out.slice();
  return fightingPose(s, out, leg).map((v, i) => rest[i]! + (v - rest[i]!) * u);
}

/** `out`, a standing figure's angles, changed to a fighting one's. */
function fightingPose(s: HumanState, out: number[], leg: number): number[] {
  const at = (p: PartName, v: number) => { out[HUMAN_RIG.slot[PART[p]]] = v || 0; };
  // Fighting: a stance, one foot ahead, and whatever is held at work. Never a march: giving ground
  // or taking it (#502), the feet only shuffle round the stance.
  const step = s.amp ? 0.3 * s.amp * (2 / Math.PI) * Math.asin(Math.sin(stride(s, leg))) : 0;
  at('thigh-l', -0.34 + step); at('shin-l', 0.32); at('thigh-r', 0.3 - step); at('shin-r', 0.12);
  const beat = Math.sin(s.ambient * 5.5 + s.phase * 3);
  if (has(s.mask, 'bow')) {
    // The bow arm out level, the bow upright in it, the other hand drawing back.
    const draw = ((s.ambient * 0.55 + s.phase) % 1 + 1) % 1;
    at('arm-l', -1.45); at('grip-l', 1.57); at('weapon-l', -0.12);
    at('arm-r', -1.25); at('fore-r', -0.35 - 1.7 * Math.min(1, draw / 0.75));
    return out;
  }
  at('arm-l', -0.6); at('fore-l', -0.9);
  if (has(s.mask, 'spear')) {
    // Thrusting, the spear brought down to point ahead.
    const arm = -0.25 - 0.45 * Math.max(0, beat);
    at('arm-r', arm); at('weapon-r', 1.25 + 0.12 * beat - arm);
  } else if (has(s.mask, 'mattock') || has(s.mask, 'axe')) {
    at('arm-r', -1.5 + 1.1 * Math.abs(beat)); at('weapon-r', 0.35);
  } else {
    at('arm-r', -1.1 + 0.7 * beat); at('fore-r', -0.9);
  }
  return out;
}

export interface CreatureState {
  distance: number;
  amp: number;
  run: boolean;
  fight: boolean;
  ambient: number;
  phase: number;
  still?: boolean;
}

const tri = (phi: number) => (2 / Math.PI) * Math.asin(Math.sin(phi));
const BEAST = { walk: 0.45, run: 0.7 };
const SPIDER = { walk: 0.35, run: 0.75 };

/** A wolf: it trots on diagonal pairs and gallops on fore and hind pairs; `leg` as for a person. */
export function poseWolf(s: CreatureState, leg: number): number[] {
  const out = new Array<number>(SLOTS).fill(0);
  if (s.still) return out;
  const a = BEAST[s.run ? 'run' : 'walk'];
  const t = tri((Math.PI * 2 * s.distance) / (4 * leg * Math.sin(a)) + s.phase);
  const swing = Math.asin(Math.sin(a) * s.amp * t) || 0;
  const [fl, fr, bl, br] = s.run ? [-swing, -swing, swing, swing] : [-swing, swing, swing, -swing];
  out[2] = fl || 0; out[3] = fr || 0; out[4] = bl || 0; out[5] = br || 0;
  // The head up and down: nosing about as it stands, snapping in a fight.
  out[1] = s.fight ? 0.35 * Math.sin(s.ambient * 7 + s.phase) : (1 - s.amp) * 0.12 * Math.sin(s.ambient * 0.8 + s.phase);
  return out;
}

/** A spider's legs, in two alternating fours, stepping as it goes; standing, it is still. */
export function poseSpider(s: CreatureState, leg: number): number[] {
  const out = new Array<number>(SLOTS).fill(0);
  if (s.still || s.amp === 0) return out;
  // Running, its legs reach twice as far a stride, or they would be a blur.
  const a = SPIDER[s.run ? 'run' : 'walk'];
  const t = tri((Math.PI * 2 * s.distance) / (4 * leg * Math.sin(a)) + s.phase);
  for (let k = 0; k < 8; k++) {
    const group = (k + Math.floor(k / 4)) % 2 ? -1 : 1;
    out[2 + k] = a * s.amp * t * group || 0;
  }
  return out;
}

/** An eagle's wings, beating together; `flap` is -1 to 1. */
export function poseEagle(flap: number): number[] {
  const out = new Array<number>(SLOTS).fill(0);
  out[2] = 0.42 * flap; out[3] = -0.42 * flap;
  return out;
}

export interface Wears {
  unarmed?: boolean;
  weapon?: 'bow' | 'axe';
}

const one = <T>(list: T[], n: number): T => list[((n % list.length) + list.length) % list.length];

/**
 * The pieces figure `index` of army number `army` wears. Turn and turn about, so a crowd is never
 * one copy, and a crowd of armies of one figure each is not either.
 */
export function variantMask(kind: CrowdModel, { unarmed, weapon }: Wears, army: number, index: number): number {
  const n = army * 3 + index;
  const tags: TagName[] = [];
  const woman = !!unarmed && (kind === 'man' || kind === 'hobbit' || kind === 'elf') && n % 5 % 2 === 1;
  if (kind === 'man') {
    if (woman) tags.push('skirt', one<TagName>(['long', 'hood'], n >> 1));
    else tags.push(one<TagName>(unarmed ? ['hair', 'cap', 'hood'] : ['helm', 'hood', 'cap'], n));
    if (!woman && unarmed && n % 3 === 0) tags.push('beard');
    if (!unarmed && n % 2 === 0) tags.push('cloak');
  } else if (kind === 'elf') {
    if (unarmed) tags.push(one<TagName>(['long', 'hood'], n));
    else tags.push(one<TagName>(['helm', 'long', 'hood'], n));
    if (woman) tags.push('skirt');
    if (!unarmed && n % 2 === 1) tags.push('cloak');
  } else if (kind === 'dwarf') {
    tags.push('beard', one<TagName>(unarmed ? ['hood', 'cap'] : ['helm', 'hood'], n));
    if (hash(n, 5, 3) > 0.62) tags.push('hair'); // grey in the beard
    if (!unarmed && n % 2 === 1) tags.push('cloak');
  } else if (kind === 'goblin') {
    if (unarmed) { if (n % 2 === 1) tags.push('hood'); }
    else if (n % 2 === 0) tags.push('helm');
    if (n % 3 === 1) tags.push('cloak');
  } else {
    if (woman) tags.push('skirt', one<TagName>(['long', 'hair'], n >> 1));
    else tags.push(one<TagName>(['hair', 'cap'], n));
  }

  if (unarmed) return maskOf([...tags, 'hang-l', 'hang-r']);
  if (weapon === 'bow') return maskOf([...tags, 'grip-l', 'bow', 'hang-r']);
  return maskOf([...tags, 'grip-r', weapon === 'axe' ? 'axe' : kind === 'dwarf' ? 'mattock' : 'spear', 'hang-l']);
}
