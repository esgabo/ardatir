import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { crowdBody, isModelled, type CrowdBodyName, type CrowdModel } from '../data/crowd';
import type { Army, ArmyAction, ArmyKeyframe, ArmyKind, ArmySize, Faction } from '../data/types';
import { TILE_LIMIT } from '../timeline';
import { creatureBody, crowdMaterials, drawnCorners, type CrowdBody } from './crowd';
import {
  bodyDrop, posePoint, poseEagle, poseHuman, poseSpider, poseWolf, SLOTS, variantMask,
  type HumanState,
} from './crowdRig';
import { sampleGround } from './diorama';
import { hash } from './util';

/**
 * A battle's armies, and the crowds of other events (staging.yaml `armies`, docs/DESIGN.md §4.9):
 * small figures in their faction's colour, moving along their keyframes. People are modelled
 * figures (crowd.py), creatures are built in code (crowd.ts); every kind of body is drawn
 * instanced, in one call (two with its shadow), whatever number of armies share it, with its limbs
 * turned in the vertex shader (crowdRig.ts). Banners and sleepers are meshes of their own. Where
 * every figure stands is a pure function of the event time `t`, and so are its steps, paced by the
 * ground covered; the formation's jitter is seeded by the army, and `ambient` only adds the idle
 * sway, the jostle and blows of fighting and the beat of wings. A figure off the tile is offstage:
 * not drawn. An army's `scale` draws its figures that much bigger, standing that much further apart
 * (#295).
 */

interface Look {
  /** Height of one figure (a hobbit-sized named figure is about 0.82). */
  height: number;
  /** Width of the body; dwarves are broad. */
  girth: number;
  /** Distance between neighbours in the block. */
  spacing: number;
}

const LOOKS: Record<ArmyKind, Look> = {
  elf: { height: 0.78, girth: 0.085, spacing: 0.36 },
  man: { height: 0.74, girth: 0.09, spacing: 0.36 },
  dwarf: { height: 0.52, girth: 0.11, spacing: 0.34 },
  goblin: { height: 0.56, girth: 0.085, spacing: 0.3 },
  orc: { height: 0.6, girth: 0.09, spacing: 0.32 },
  hobbit: { height: 0.45, girth: 0.08, spacing: 0.3 },
  wolf: { height: 0.34, girth: 0.1, spacing: 0.52 },
  warg: { height: 0.34, girth: 0.1, spacing: 0.52 },
  eagle: { height: 0.2, girth: 0.1, spacing: 0.9 },
  spider: { height: 0.2, girth: 0.1, spacing: 0.75 },
};
const DEFAULT_LOOK = LOOKS.man;
/** A sleeper's face, by the body it is drawn as (the model's skin). */
const SKIN: Record<CrowdModel, string> = { man: '#d3a57c', elf: '#e2bd96', dwarf: '#c99670', goblin: '#7d8a52', hobbit: '#d9a57e' };

/** Figures per army, by size and body: enough to read as a host, few enough for a phone. */
const COUNT: Record<'foot' | 'wolf' | 'eagle' | 'spider', Record<ArmySize, number>> = {
  foot: { one: 1, small: 12, medium: 24, large: 40 },
  wolf: { one: 1, small: 7, medium: 12, large: 18 },
  eagle: { one: 1, small: 4, medium: 7, large: 11 },
  spider: { one: 1, small: 6, medium: 10, large: 16 },
};
/** A single creature is a giant of its kind: this much bigger than one figure of a crowd. */
const ONE_SCALE = 2.4;
/** All the armies of one event together never draw more than this many figures. */
const MAX_FIGURES = 240;
const smooth = (u: number) => { const c = Math.min(Math.max(u, 0), 1); return c * c * (3 - 2 * c); };
/** How long (in t) a formation takes to wheel round when its heading changes. */
const WHEEL = 0.025;
const EAGLE_HEIGHT = 2.6;
/** How long (in t) a stopped crowd takes to turn each guest to their own way, and to turn back before it sets off. */
const SETTLE = 0.02;
/** How long (in t) a standing crowd takes to turn to what a keyframe says it looks at (`look`). */
const TURN = 0.012;
/** Nearest two guests' centres, in girths: two half-widths of shoulder at the tallest size, and a little air. */
const GUEST_APART = 4;
/** The same for two soldiers in a rank of a battle, who stand shoulder to shoulder. */
const RANK_APART = 3.2;
/** How far a soldier of the front rank of a battle strikes forward out of the line (#502), and how often. */
const LUNGE = 0.14;
const LUNGE_SECONDS = 1.3;

/** One figure of an army: its instance, and the corners it draws now. */
export interface Figure {
  mesh: THREE.InstancedMesh;
  index: number;
  /** The corners it draws now, posed, in the world; none while it is offstage. */
  corners(): THREE.Vector3[];
}

export interface Armies {
  group: THREE.Group;
  /** `dim`: how far the sun has gone (`dimness`), for the coats that give a little light back. */
  update(t: number, ambient: number, dim?: number): void;
  /** Draw the people, once their file has arrived (creatures and sleepers are drawn at once). */
  dress(bodies: ReadonlyMap<CrowdModel, CrowdBody>): void;
  /** The figures of army `n`. */
  figures(n: number): Figure[];
}

const marched = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(b.x - a.x, b.z - a.z) > 1e-3;
/** A sleeper's or a body's `look` is the way it lies, for good (`armyHeadings`), not a glance. */
const lies = (k: ArmyKeyframe) => k.action === 'fall' || k.action === 'sleeping';
/** The way from a keyframe's place to what it `look`s at. */
const toward = (k: ArmyKeyframe) => Math.atan2(k.look!.x - k.x, k.look!.z - k.z);
/**
 * A move that is part of a fight (#502): it arrives fighting and says what it looks at, so the army
 * gives ground or takes it facing its foe instead of walking there with its back to them.
 */
const fightsAcross = (a: ArmyKeyframe, b: ArmyKeyframe) => b.action === 'fight' && !!b.look && marched(a, b);
/** The keyframe up to `i` whose `look` still holds there: the last one with no march since. -1 if none. */
function glanceAt(ks: ArmyKeyframe[], i: number): number {
  if (lies(ks[0])) return -1;
  for (let n = i; n >= 0; n--) {
    if (ks[n].look) return n;
    if (n > 0 && marched(ks[n - 1], ks[n])) break;
  }
  return -1;
}

/** Each segment's heading (its direction of travel; a pause keeps the last one), and the first. Pure. */
export interface ArmyHeadings { heads: number[]; first: number }
export function armyHeadings(a: Army): ArmyHeadings {
  const ks = a.keyframes;
  const segs: (number | undefined)[] = [];
  for (let n = 0; n < ks.length - 1; n++) {
    const dx = ks[n + 1].x - ks[n].x, dz = ks[n + 1].z - ks[n].z;
    segs.push(fightsAcross(ks[n], ks[n + 1]) ? toward(ks[n + 1]) : Math.hypot(dx, dz) > 1e-3 ? Math.atan2(dx, dz) : undefined);
  }
  // A sleeper faces what it is told to (its table). One down from the start turns its back to the look,
  // so that, tipped over backwards, its head lies toward it, as a character's `lie` does.
  if (ks[0].look && lies(ks[0])) {
    const h = toward(ks[0]) + (ks[0].action === 'fall' ? Math.PI : 0);
    return { heads: segs.map(() => h), first: h };
  }
  // Never moves: face the tile's centre. A pause before the first march takes that march's heading.
  const first = segs.find((x) => x !== undefined) ?? Math.atan2(-ks[0].x, -ks[0].z);
  let last = first;
  const heads = segs.map((x) => (last = x ?? last));
  return { heads, first };
}

/**
 * Where an army's centre is at `t`, what it is doing, and which way it faces. Pure. Unlike a
 * character's keyframe, an army's `action` says what it does on the way to that keyframe.
 * Before its first keyframe it stands there, idle. `h` is `armyHeadings(a)`, passed in by the
 * frame loop so nothing is rebuilt every frame.
 */
export function sampleArmy(a: Army, t: number, h: ArmyHeadings = armyHeadings(a)): { x: number; y: number; z: number; action: ArmyAction; moving: boolean; heading: number; settle: number; stance: number; down: number } {
  const ks = a.keyframes;
  let i = 0;
  while (i < ks.length - 1 && ks[i + 1].t <= t) i++;
  const k0 = ks[i], k1 = ks[Math.min(i + 1, ks.length - 1)];
  const span = k1.t - k0.t;
  const before = t < k0.t;
  const u = span > 0 ? Math.min(Math.max((t - k0.t) / span, 0), 1) : 0;
  const moving = !before && span > 0 && u < 1 && Math.hypot(k1.x - k0.x, k1.z - k0.z) > 1e-3;
  const x = k0.x + (k1.x - k0.x) * u, z = k0.z + (k1.z - k0.z) * u;
  const y = (k0.y ?? 0) + ((k1.y ?? 0) - (k0.y ?? 0)) * u;

  const { heads, first } = h;
  const seg = Math.min(i, heads.length - 1);
  const pressing = moving && fightsAcross(k0, k1);
  let heading = pressing ? Math.atan2(k1.look!.x - x, k1.look!.z - z) : heads[seg] ?? first;
  const ease = (p: number) => { const c = Math.min(Math.max(p, 0), 1); return c * c * (3 - 2 * c); };
  const turned = (from: number, to: number, p: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * ease(p);
  const glance = glanceAt(ks, i);
  // Wheel smoothly into a new heading at the start of the segment that turns, from the way it went
  // or was looking. Past the last keyframe (`i > seg`) there is no segment to start, and the wheel is over.
  const from = i !== seg ? undefined : glance >= 0 && marched(k0, k1) ? toward(ks[glance]) : seg > 0 ? heads[seg - 1] : undefined;
  if (from !== undefined && from !== heading) heading = turned(from, heading, (t - k0.t) / Math.min(WHEEL, span * 0.5 || WHEEL));
  // Standing, a `look` turns it from the way it was facing: another `look`, or the way it went.
  let gazing = 0;
  if (!moving && glance >= 0) {
    const prior = glance > 0 && !marched(ks[glance - 1], ks[glance]) ? glanceAt(ks, glance - 1) : -1;
    const p = glance === 0 ? 1 : (t - ks[glance].t) / TURN;
    heading = turned(prior >= 0 ? toward(ks[prior]) : heads[seg] ?? first, toward(ks[glance]), p);
    gazing = prior >= 0 ? 1 : ease(p);
  }
  // A keyframe's action is what the army does on the way to it: walk or run there, or wait (idle)
  // or fight where it stands, or fight its way across (`fightsAcross`). After the last keyframe, it
  // keeps doing what that one says.
  const action: ArmyAction = k0.action === 'sleeping' ? 'sleeping' : moving ? (pressing ? 'fight' : k1.action === 'run' ? 'run' : 'walk')
    : !before && k1.action === 'fight' ? 'fight' : 'idle';
  // How far a halted crowd has settled into standing about: eased in after it arrives (not at a
  // start that was never a march) and out before it sets off again, so nobody snaps.
  // Somebody looking at something is not turned their own way as well.
  let settle = moving ? 0 : 1 - gazing;
  if (!moving && !before) {
    if (i > 0 && marched(ks[i - 1], k0)) settle *= ease((t - k0.t) / SETTLE);
    const k2 = ks[i + 2];
    if (i + 1 < ks.length && k2 && marched(k1, k2)) settle *= ease((k1.t - t) / SETTLE);
  }
  // How far into its fighting stance: taken up over the start of a fight and let go before its
  // end, though not between one fight and the next, so nobody snaps.
  const stays = (a: typeof k0, b: typeof k0) => b.action === 'fight' && (!marched(a, b) || !!b.look);
  let stance = action === 'fight' ? 1 : 0;
  if (stance) {
    const w = Math.min(SETTLE, span / 2 || SETTLE);
    if (i > 0 && !stays(ks[i - 1], k0)) stance *= ease((t - k0.t) / w);
    const k2 = ks[i + 2];
    if (k2 && !stays(k1, k2)) stance *= ease((k1.t - t) / w);
  }
  // `fall` goes down over the segment that ends at the keyframe, and stays down after it.
  const down = k1.action === 'fall' && !before && !moving ? (k0 === k1 ? 1 : ease(u)) : 0;
  return { x, y, z, action, moving, heading, settle, stance, down };
}

/**
 * How high an army stands on a move to or from below the ground (`y`): a straight line between
 * the two ends, so a figure leaving a quay goes down to the water instead of dropping where the
 * planks stop. `undefined` on every other move: it stands on the ground under its feet. Pure.
 */
export function armyHeight(a: Army, t: number, ground: (x: number, z: number) => number): number | undefined {
  const ks = a.keyframes;
  let i = 0;
  while (i < ks.length - 1 && ks[i + 1].t <= t) i++;
  const k0 = ks[i], k1 = ks[Math.min(i + 1, ks.length - 1)];
  if (!k0.y && !k1.y) return undefined;
  const span = k1.t - k0.t;
  const u = span > 0 ? Math.min(Math.max((t - k0.t) / span, 0), 1) : 0;
  const from = ground(k0.x, k0.z) + (k0.y ?? 0);
  return from + (ground(k1.x, k1.z) + (k1.y ?? 0) - from) * u;
}

/** Slots of a block, centred, in the army's own frame (x across the front, z towards the front). Pure. */
function formation(n: number, look: Look, seed: number, people: boolean, guests: boolean, abreast?: number, battle = false): { x: number; z: number; phase: number; size: number; turn: number }[] {
  const out: { x: number; z: number; phase: number; size: number; turn: number }[] = [];
  // Nobody is quite the same size, and a gathering stands each its own way.
  // A soldier alone is the size it is asked to be; a guest alone still varies, as townsfolk do (#295).
  const sized = people && (n > 1 || guests);
  const vary = (k: number) => ({ size: sized ? 0.92 + hash(k, 6, seed) * 0.16 : 1, turn: guests ? (hash(k, 8, seed) - 0.5) * 1.3 : 0 });
  const s = look.spacing;
  if (guests) {
    // A gathering: a loose cluster, denser at the heart, nobody in a rank.
    for (let k = 0; k < n; k++) {
      // One guest alone is where its keyframes say.
      const r = n === 1 ? 0 : s * 0.78 * Math.sqrt(k + 0.5), a = k * 2.39996 + hash(k, 4, seed);
      out.push({ x: Math.cos(a) * r, z: Math.sin(a) * r * 0.85, phase: hash(k, 5, seed) * Math.PI * 2, ...vary(k) });
    }
    // Shoulders are the widest part (half-width 1.82 girth at the tallest size), so no two
    // centres may stand nearer than their sum: the cluster is opened out until none do.
    let near = Infinity;
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) near = Math.min(near, Math.hypot(out[a].x - out[b].x, out[a].z - out[b].z));
    const need = GUEST_APART * look.girth;
    if (near < need) for (const o of out) { o.x *= need / near; o.z *= need / near; }
  } else if (people) {
    // Ranks wider than deep, a little ragged.
    // A file asks for its own width (`abreast`, never more than there are figures).
    const cols = abreast ? Math.min(abreast, n) : Math.ceil(Math.sqrt(n * 2.2));
    const rows = Math.ceil(n / cols);
    for (let k = 0; k < n; k++) {
      const r = Math.floor(k / cols), c = k % cols;
      const inRow = r === rows - 1 ? n - r * cols : cols;
      out.push({
        x: (c - (inRow - 1) / 2) * s + (hash(k, 1, seed) - 0.5) * s * 0.35,
        z: ((rows - 1) / 2 - r) * s * 0.95 + (hash(k, 2, seed) - 0.5) * s * 0.35,
        phase: hash(k, 3, seed) * Math.PI * 2, ...vary(k),
      });
    }
    // In a battle a host is looked at closely and for long: ragged, but not inside one another.
    // Only the pairs that came too near are eased apart.
    const need = RANK_APART * look.girth;
    for (let pass = 0; battle && pass < 8; pass++) {
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
        const dx = out[b].x - out[a].x, dz = out[b].z - out[a].z, d = Math.hypot(dx, dz);
        if (d >= need || d === 0) continue;
        const push = (need - d) / (2 * d);
        out[a].x -= dx * push; out[a].z -= dz * push;
        out[b].x += dx * push; out[b].z += dz * push;
      }
    }
  } else {
    // Packs and flights: a loose cloud, denser at the heart (sunflower spiral, jittered).
    for (let k = 0; k < n; k++) {
      const r = s * 0.62 * Math.sqrt(k + 0.5), a = k * 2.39996 + hash(k, 4, seed);
      out.push({ x: Math.cos(a) * r, z: Math.sin(a) * r * 0.8, phase: hash(k, 5, seed) * Math.PI * 2, ...vary(k) });
    }
  }
  return out;
}

/** One flat tone on every corner of a part, for the body's vertex colours. */
function toned(g: THREE.BufferGeometry, tone: number): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  for (const a of Object.keys(n.attributes)) if (a !== 'position' && a !== 'normal') n.deleteAttribute(a);
  n.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 3).fill(tone), 3));
  return n;
}

/** Seconds of event time for one of a sleeper's breaths, and how far the back rises with it. */
const BREATH_SECONDS = 4;
const BREATH = 0.022;
/** How a sleeper's head lies: bowed forward, turned a little aside and tipped onto its cheek. */
const DOZE_HEAD = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.25, 0.35, 0.5, 'YXZ'));
/** The height the sleeper's legs are drawn for (an elf's at 0.8): others' are in proportion. */
const DOZE_HEIGHT = 0.78 * 2.4 * 0.8;

/** Marks how much of a breath each corner of a part takes (0 still, 1 the whole rise). */
function breathes(g: THREE.BufferGeometry, weight: number): THREE.BufferGeometry {
  g.setAttribute('breath', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(weight), 1));
  return g;
}

/**
 * Asleep at a table (#425): seated `seat` high, the back curved forward over a table `table` high,
 * the head resting on the folded arms. In tile units, facing +z from the middle of the seat, so
 * its size does not move it off the seat or the top; what it rests on stays still as it breathes.
 */
function sleepingGeometry(look: Look, big: number, seat: number, table: number): { body: THREE.BufferGeometry; head: THREE.BufferGeometry } {
  const h = look.height * big, g = look.girth * big;
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const part = (geo: THREE.BufferGeometry, tone: number, weight = 0) => breathes(toned(geo, tone), weight);
  const skull = h * 0.085;
  const head = v(0, table + 0.07 + skull, 0.42);
  /** A part of the head, made round its middle, laid as the head lies. */
  const laid = (geo: THREE.BufferGeometry) => geo.applyQuaternion(DOZE_HEAD).translate(head.x, head.y, head.z);

  // Thighs and shins as long as the figure: a short one's feet hang above the floor.
  const leg = h / DOZE_HEIGHT;
  const knee = 0.2 * leg, foot = Math.max(0.04, seat + 0.08 - 0.36 * leg);
  const legs = [-1, 1].flatMap((s) => [
    part(limb(v(s * g * 0.55, seat + 0.07, 0), v(s * g * 0.6, seat + 0.08, knee), 0.065 * leg, 0.055 * leg), 0.28),
    part(limb(v(s * g * 0.6, seat + 0.08, knee), v(s * g * 0.65, foot, knee + 0.04 * leg), 0.052 * leg, 0.04 * leg), 0.28),
    part(new THREE.BoxGeometry(g * 0.55, 0.05 * leg, 0.13 * leg).translate(s * g * 0.65, foot - 0.015 * leg, knee + 0.07 * leg), 0.2),
  ]);
  const back = part(limb(v(0, seat + 0.07, -0.02), v(0, table + 0.1, 0.22), 0.1, 0.12).scale(1.4, 1, 1), 1, 0.6);
  const shoulders = part(new THREE.CylinderGeometry(g * 0.7, g * 0.75, g * 0.55, 6).scale(1.5, 1, 0.75).translate(0, table + 0.1, 0.22), 1, 1);
  const arms = [-1, 1].flatMap((s) => {
    const elbow = v(s * g * 1.45, table + 0.048, 0.37);
    return [
      part(limb(v(s * g * 1.1, table + 0.11, 0.23), elbow, 0.045, 0.042), 0.82),
      // Folded across, one wrist laid over the other.
      part(limb(elbow, v(-s * g * 0.5, table + (s > 0 ? 0.062 : 0.042), 0.43 + s * 0.025), 0.042, 0.034), 0.82),
    ];
  });
  // The hood: round the skull and drawn down over its brow, so only the face below shows.
  const hood = part(laid(new THREE.IcosahedronGeometry(skull * 1.2, 0).translate(0, skull * 0.55, -skull * 0.05)), 0.55, 1);
  const body = mergeGeometries([...legs, back, shoulders, ...arms, hood])!;

  // The face, and one hand lying over the other arm; the other is tucked under it, out of sight.
  const face = breathes(laid(new THREE.IcosahedronGeometry(skull, 0)), 1);
  const hand = breathes(new THREE.IcosahedronGeometry(0.036, 0).translate(-g * 0.62, table + 0.062, 0.455), 0);
  for (const a of [face, hand]) a.deleteAttribute('uv');
  return { body, head: mergeGeometries([face, hand])! };
}

/** A thin limb from `a` to `b`, thinner at `b`. */
function limb(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number): THREE.BufferGeometry {
  const along = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(rb, ra, along.length(), 3);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g.toNonIndexed();
}

/** The ground each army has covered at its keyframes, and the march (start and end distance) each segment belongs to. */
function marches(a: Army) {
  const ks = a.keyframes;
  const cum = [0];
  for (let n = 1; n < ks.length; n++) cum.push(cum[n - 1] + Math.hypot(ks[n].x - ks[n - 1].x, ks[n].z - ks[n - 1].z));
  const moving = (n: number) => cum[n + 1] - cum[n] > 1e-3;
  const span = ks.slice(0, -1).map((_, n) => {
    let from = n, to = n + 1;
    while (from > 0 && moving(from - 1)) from--;
    while (to < ks.length - 1 && moving(to)) to++;
    return [cum[from], cum[to]] as const;
  });
  return { cum, span };
}

/** The ground covered at `t`, and how much of a walk it is: eased from standing at both ends of a march. */
function strideAt(a: Army, t: number, m: ReturnType<typeof marches>, x: number, z: number, moving: boolean) {
  const ks = a.keyframes;
  let i = 0;
  while (i < ks.length - 1 && ks[i + 1].t <= t) i++;
  const distance = m.cum[i] + Math.hypot(x - ks[i].x, z - ks[i].z);
  if (!moving || !m.span[i]) return { distance, from: 0 };
  const [start, end] = m.span[i];
  return { distance, from: Math.max(0, Math.min(distance - start, end - distance)) };
}

export function createArmies(
  armies: Army[], factions: Map<string, Faction>, diorama: THREE.Object3D, eventSeed: number,
  { banners, seconds = 60, bodies }: { banners: boolean; seconds?: number; bodies?: ReadonlyMap<CrowdModel, CrowdBody> },
): Armies {
  const group = new THREE.Group();
  group.name = 'armies';
  // One material for every banner of the event: the colours are in the vertices.
  const bannerMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, roughness: 0.85, metalness: 0.1 });

  interface Slot {
    x: number; z: number; phase: number; size: number; turn: number;
    /** A soldier of a battle's front rank: it strikes out of the line and back (#502). */
    strikes?: boolean;
    mask: number;
    color: THREE.Color;
    /** Where it is drawn, once its body is there. */
    mesh?: THREE.InstancedMesh;
    index: number;
    body?: CrowdBody;
    /** Model units to tile units, and what a fall lifts it by. */
    unit: number;
    lift: number;
  }
  interface Built {
    army: Army;
    look: Look;
    body: CrowdBodyName;
    person: boolean;
    guests: boolean;
    big: number;
    /** Precomputed once: the army's headings, its marches, and how far its front rank stands ahead of its centre. */
    headings: ArmyHeadings;
    march: ReturnType<typeof marches>;
    front: number;
    back: number;
    slots: Slot[];
    banner?: THREE.Mesh;
    /** Asleep at a table: its own meshes, where their corners are at rest, and how long into a breath it starts. */
    sleeper?: { meshes: THREE.InstancedMesh[]; rest: Float32Array[]; offset: number };
  }

  // Counts by size and body, scaled down together if the event would draw too many.
  const kinds = armies.map((a) => (factions.get(a.faction)?.kind ?? '') as ArmyKind);
  const names = kinds.map((k) => crowdBody(k));
  const wanted = armies.map((a, n) => COUNT[isModelled(names[n]) ? 'foot' : names[n] as 'wolf' | 'eagle' | 'spider'][a.size]);
  const total = wanted.reduce((s, x) => s + x, 0);
  const scale = total > MAX_FIGURES ? MAX_FIGURES / total : 1;

  const built: Built[] = armies.map((army, n) => {
    const f = factions.get(army.faction);
    const look = LOOKS[kinds[n]] ?? DEFAULT_LOOK;
    const body = names[n], person = isModelled(body);
    const count = army.size === 'one' ? 1 : Math.max(3, Math.round(wanted[n] * scale));
    const seed = eventSeed * 31 + [...army.faction].reduce((s, ch) => s + ch.charCodeAt(0), 0) + n * 101;
    const big = army.scale ?? 1;
    const asleep = army.keyframes[0].action === 'sleeping' ? army.keyframes[0] : undefined;
    const guests = person && !!army.unarmed;
    const places = formation(count, { ...look, spacing: look.spacing * big, girth: look.girth * big }, seed, person, guests, army.abreast, banners);
    // A sleeper is where its seat is, the size it was built.
    if (asleep) for (const s of places) Object.assign(s, { x: 0, z: 0, size: 1, turn: 0 });
    const color = new THREE.Color(f?.color ?? '#888888');
    // A guest wears a coat of their own: a shade, and a little hue, apart.
    const slots: Slot[] = places.map((p, k) => ({
      ...p,
      mask: person ? variantMask(body as CrowdModel, army, n, k) : 0,
      color: color.clone().offsetHSL(guests ? (hash(k, 9, seed) - 0.5) * 0.16 : 0, 0, (hash(k, 7, seed) - 0.5) * (guests ? 0.22 : 0.08)),
      index: 0, unit: 1, lift: 0,
    }));

    let sleeper: Built['sleeper'];
    if (asleep) {
      const skin = person ? SKIN[body as CrowdModel] : SKIN.elf;
      const geo = sleepingGeometry(look, ONE_SCALE * big, asleep.seat!, asleep.table!);
      const meshes = [
        new THREE.InstancedMesh(geo.body, new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, flatShading: true, roughness: 0.85 }), 1),
        new THREE.InstancedMesh(geo.head, new THREE.MeshStandardMaterial({ color: skin, flatShading: true, roughness: 0.7 }), 1),
      ];
      meshes[0].setColorAt(0, slots[0].color);
      for (const m of meshes) {
        m.userData.crowd = 'sleeper';
        add(m);
      }
      slots[0].mesh = meshes[0];
      sleeper = { meshes, rest: meshes.map((m) => Float32Array.from(m.geometry.attributes.position.array)), offset: n * 0.37 };
    }

    // A banner in the faction's colour at the front of every army that marches on foot to battle:
    // pole, cloth and finial merged into one vertex-coloured mesh (one draw call).
    let banner: THREE.Mesh | undefined;
    if (banners && person && !asleep && army.size !== 'one') {
      banner = new THREE.Mesh(bannerGeometry(color), bannerMat);
      banner.castShadow = true;
      group.add(banner);
    }
    let front = -Infinity, back = Infinity;
    for (const sl of slots) { front = Math.max(front, sl.z); back = Math.min(back, sl.z); }
    if (banners && person) for (const sl of slots) sl.strikes = sl.z > front - look.spacing * big * 0.5;
    return { army, look, body, person, guests, big, headings: armyHeadings(army), march: marches(army), front, back, slots, banner, sleeper };
  });

  function add(m: THREE.InstancedMesh) {
    m.castShadow = true;
    m.frustumCulled = false; // instances move far from the geometry's own bounds
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(m);
  }

  /** One instanced mesh for every figure of this body, whichever army it is in. */
  function dressBody(body: CrowdBody) {
    const mine = built.filter((b) => !b.sleeper && b.body === body.name);
    const count = mine.reduce((s, b) => s + b.slots.length, 0);
    if (!count || mine[0].slots[0].mesh) return;
    const geometry = body.geometry.clone();
    for (let k = 0; k < 4; k++) {
      const pose = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
      pose.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute(`aPose${k}`, pose);
    }
    const { material, depth } = crowdMaterials(body);
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.customDepthMaterial = depth;
    mesh.userData.crowd = body.name;
    mesh.userData.body = body;
    add(mesh);
    const rest = geometry.getAttribute('position');
    const fallen = new Map<number, number>();
    let index = 0;
    for (const b of mine) {
      for (const s of b.slots) {
        Object.assign(s, { mesh, body, index, unit: b.look.height / body.height });
        // What has fallen is lifted by what turning over puts under the ground: a person lies on
        // their back, so by how far what they wear reaches behind them; a creature is rolled over
        // its long axis, legs up, so by its height.
        let reach = fallen.get(s.mask);
        if (reach === undefined) {
          reach = 0;
          for (const i of drawnCorners(body, s.mask)) reach = Math.max(reach, b.person ? -rest.getZ(i) : rest.getY(i));
          fallen.set(s.mask, reach);
        }
        s.lift = reach * s.unit;
        mesh.setColorAt(index, s.color);
        mesh.setMatrixAt(index, hidden);
        index++;
      }
    }
  }

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const roll = new THREE.Quaternion();
  const AXIS_X = new THREE.Vector3(1, 0, 0);
  const AXIS_Z = new THREE.Vector3(0, 0, 1);
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const onTile = (x: number, z: number) => Math.abs(x) <= TILE_LIMIT && Math.abs(z) <= TILE_LIMIT;

  function setPose(mesh: THREE.InstancedMesh, index: number, angles: number[], mask: number) {
    for (let k = 0; k < 4; k++) {
      const a = mesh.geometry.getAttribute(`aPose${k}`) as THREE.InstancedBufferAttribute;
      // (The mask rides in the slot after the last angle.)
      const v = (j: number) => (j === SLOTS ? mask : angles[j] ?? 0);
      a.setXYZW(index, v(k * 4), v(k * 4 + 1), v(k * 4 + 2), v(k * 4 + 3));
    }
  }

  const made: Armies = {
    group,
    dress(all) {
      for (const body of all.values()) dressBody(body);
    },
    figures(n) {
      const b = built[n];
      if (b.sleeper) {
        const meshes = b.sleeper.meshes;
        return [{
          mesh: meshes[0], index: 0,
          corners: () => meshes.flatMap((m) => {
            m.getMatrixAt(0, m4);
            if (m4.elements[0] === 0 && m4.elements[2] === 0) return [];
            const at = m.geometry.getAttribute('position');
            return Array.from({ length: at.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(m4));
          }),
        }];
      }
      return b.slots.filter((s) => s.mesh).map((s) => ({
        mesh: s.mesh!, index: s.index,
        corners() {
          const mesh = s.mesh!, body = s.body!;
          const matrix = new THREE.Matrix4();
          mesh.getMatrixAt(s.index, matrix);
          if (matrix.elements[0] === 0 && matrix.elements[2] === 0) return [];
          const angles = [0, 1, 2, 3].flatMap((k) => {
            const a = mesh.geometry.getAttribute(`aPose${k}`);
            return [a.getX(s.index), a.getY(s.index), a.getZ(s.index), a.getW(s.index)];
          });
          const at = mesh.geometry.getAttribute('position'), info = mesh.geometry.getAttribute('aInfo');
          return drawnCorners(body, s.mask).map((i) => new THREE.Vector3(...posePoint(body.rig, body.pivots, [at.getX(i), at.getY(i), at.getZ(i)], info.getX(i), angles)).applyMatrix4(matrix));
        },
      }));
    },
    update(t, ambient, dim = 0) {
      for (const mesh of group.children) {
        const body = mesh.userData.body as CrowdBody | undefined;
        if (body?.lift) ((mesh as THREE.InstancedMesh).material as THREE.Material).userData.uLift.value = body.lift * dim;
      }
      for (const b of built) {
        const s = sampleArmy(b.army, t, b.headings);
        const cos = Math.cos(s.heading), sin = Math.sin(s.heading);
        const fighting = s.action === 'fight';
        const run = s.action === 'run';
        const spread = 1 + 0.18 * s.stance;
        const pace = run ? 13 : 8;
        const eagle = b.body === 'eagle', spider = b.body === 'spider';
        const line = armyHeight(b.army, t, (x, z) => sampleGround(diorama, x, z));
        const march = strideAt(b.army, t, b.march, s.x, s.z, s.moving);
        for (const slot of b.slots) {
          const mesh = slot.mesh;
          if (!mesh) continue;
          const put = (matrix: THREE.Matrix4) => {
            mesh.setMatrixAt(slot.index, matrix);
            if (b.sleeper) b.sleeper.meshes[1].setMatrixAt(0, matrix);
          };
          // The slot in the world: across the front (x) and towards the front (z), turned to the heading.
          const lx = slot.x * spread, lz = slot.z * spread;
          let x = s.x + lx * cos + lz * sin;
          let z = s.z - lx * sin + lz * cos;
          // On the tile or offstage by the slot itself, before any idle motion: what is shown
          // depends on t alone, never on `ambient`.
          if (!onTile(x, z)) { put(hidden); continue; }
          let y = 0, yaw = s.heading;
          let angles: number[] | undefined;
          const big = b.sleeper ? 1 : (b.army.size === 'one' ? ONE_SCALE : 1) * b.big;
          const size = slot.size * big * slot.unit;
          // Its own place in the stride and the idling: a host is loosely in step, a gathering is not.
          const phase = b.person && !b.guests ? (hash(slot.phase, 2) - 0.5) * 1.4 : slot.phase;
          const leg = (slot.body?.leg ?? 0) * size;
          const amp = s.moving ? smooth(march.from / Math.max(1e-3, leg * 1.2)) : 0;
          if (eagle) {
            // Wheeling over the field: each eagle circles its place, lower when they stoop to strike.
            const r = fighting ? 0.55 : 0.25, a = ambient * (fighting ? 1.3 : 0.8) + slot.phase;
            x += Math.cos(a) * r; z += Math.sin(a) * r;
            if (fighting) yaw = Math.atan2(-Math.sin(a), Math.cos(a));
            y = (fighting ? EAGLE_HEIGHT - 0.9 : EAGLE_HEIGHT) + Math.sin(ambient * 1.7 + slot.phase) * 0.18 + hash(slot.index, 9, 7) * 0.5;
            angles = poseEagle(Math.sin(ambient * (s.moving ? 9 : 5) + slot.phase));
          } else if (b.person && !b.sleeper) {
            const state: HumanState = { distance: march.distance, amp, run, fight: fighting, stance: s.stance, ambient, phase, mask: slot.mask, still: s.down > 0 };
            angles = poseHuman(state, leg);
            if (s.down === 0) y -= s.stance * leg * 0.05 + (1 - s.stance) * bodyDrop(state, leg);
          } else if (!b.sleeper) {
            const state = { distance: march.distance, amp, run, fight: fighting, ambient, phase, still: s.down > 0 };
            if (spider) {
              angles = poseSpider(state, leg);
              // A scuttle: never quite straight.
              if (s.moving) yaw += Math.sin(ambient * 7 + slot.phase * 3) * 0.2;
            } else {
              angles = poseWolf(state, leg);
              if (s.down === 0) y -= leg * (1 - Math.cos(angles[2]));
            }
          }
          if (fighting && !eagle) {
            // The jostle of a fight: a lunge forward and back, out of step.
            let l = Math.sin(ambient * 5.5 + slot.phase) * (b.person ? 0.035 : 0.07) * s.stance;
            // The front rank of a battle strikes forward out of the line and draws back, out of
            // step with its neighbours and its foe. On the event's clock, so a test sees it too.
            if (slot.strikes) l += LUNGE * s.stance * (0.5 + 0.5 * Math.sin((2 * Math.PI * t * seconds) / LUNGE_SECONDS + slot.phase * 2));
            x += l * sin; z += l * cos;
            yaw += Math.sin(ambient * 2.1 + slot.phase) * 0.35 * s.stance;
          }
          const ground = line ?? sampleGround(diorama, x, z);
          if (s.down > 0) y += slot.lift * slot.size * big * s.down;
          pos.set(x, ground + y, z);
          if (b.guests) yaw += slot.turn * s.settle * (1 - s.down);
          q.setFromEuler(e.set(0, yaw, 0));
          if (s.down > 0) q.multiply(b.person ? roll.setFromAxisAngle(AXIS_X, -Math.PI / 2 * s.down) : roll.setFromAxisAngle(AXIS_Z, Math.PI * s.down));
          scl.set(size, size, size);
          m4.compose(pos, q, scl);
          put(m4);
          if (angles) setPose(mesh, slot.index, angles, slot.mask);
        }

        // A sleeper's breath, from the event's clock.
        if (b.sleeper) {
          const lift = BREATH * (1 - Math.cos(2 * Math.PI * (t * seconds / BREATH_SECONDS + b.sleeper.offset))) / 2;
          b.sleeper.meshes.forEach((m, i) => {
            const at = m.geometry.attributes.position as THREE.BufferAttribute, weight = m.geometry.attributes.breath;
            for (let v = 0; v < at.count; v++) at.setY(v, b.sleeper!.rest[i][v * 3 + 1] + lift * weight.getX(v));
            at.needsUpdate = true;
          });
        }

        if (b.banner) {
          // At the front of the block, a step ahead of the first rank; in a fight it is borne
          // behind the last one, out of the foe's ranks (#502).
          const ahead = b.front * spread + 0.25;
          const front = ahead + (b.back * spread - 0.3 - ahead) * s.stance;
          const bx = s.x + front * sin, bz = s.z + front * cos;
          b.banner.visible = onTile(bx, bz);
          b.banner.position.set(bx, sampleGround(diorama, bx, bz) + (s.moving ? Math.abs(Math.sin(ambient * pace)) * 0.03 : 0), bz);
          // The cloth streams behind the pole, stirring in the wind.
          b.banner.rotation.y = s.heading + Math.PI / 2 + Math.sin(ambient * 1.3) * 0.25;
        }
      }
      for (const o of group.children) {
        const m = o as THREE.InstancedMesh;
        if (!m.isInstancedMesh) continue;
        m.instanceMatrix.needsUpdate = true;
        for (let k = 0; k < 4; k++) { const a = m.geometry.getAttribute(`aPose${k}`); if (a) a.needsUpdate = true; }
      }
    },
  };

  for (const name of new Set(names)) if (!isModelled(name)) dressBody(creatureBody(name));
  if (bodies) made.dress(bodies);
  return made;
}

/** A banner as one geometry: a dark pole, the cloth in the faction's colour streaming along +x, a gold finial. */
function bannerGeometry(color: THREE.Color): THREE.BufferGeometry {
  const pole = new THREE.CylinderGeometry(0.018, 0.018, 1.5, 4).toNonIndexed();
  pole.translate(0, 0.75, 0);
  const cloth = new THREE.PlaneGeometry(0.42, 0.3, 3, 1).toNonIndexed();
  cloth.translate(0.21 + 0.018, 1.33, 0);
  const finial = new THREE.OctahedronGeometry(0.045, 0).toNonIndexed();
  finial.translate(0, 1.53, 0);
  const parts: [THREE.BufferGeometry, THREE.Color][] = [[pole, new THREE.Color('#3a2e22')], [cloth, color], [finial, new THREE.Color('#e8c77a')]];
  for (const [g, c] of parts) {
    for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  const merged = mergeGeometries(parts.map(([g]) => g))!;
  for (const [g] of parts) g.dispose();
  return merged;
}
