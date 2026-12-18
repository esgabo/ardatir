import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Army, ArmyAction, ArmyKind, ArmySize, Faction } from '../data/types';
import { TILE_LIMIT } from '../timeline';
import { sampleGround } from './diorama';
import { hash } from './util';

/**
 * A battle's armies, and the crowds of other events (staging.yaml `armies`, docs/DESIGN.md §4.9):
 * each a block of small figures in its faction's colour, drawn with instancing (two or three draw
 * calls per army, one more for a banner in a battle), moving along its keyframes. Where every
 * figure stands is a pure function of the event time `t`; the formation's jitter is seeded by the
 * army, and `ambient` only adds the bob of marching, the scuttle of spiders, the jostle of
 * fighting and the beat of wings. A figure off the tile is offstage: not drawn. An army's
 * `scale` draws its figures that much bigger, standing that much further apart (#295).
 */

type Body = 'foot' | 'wolf' | 'eagle' | 'spider';

interface Look {
  body: Body;
  /** Height of one figure (a hobbit-sized named figure is about 0.82). */
  height: number;
  /** Width of the body; dwarves are broad. */
  girth: number;
  /** Head or helm colour. */
  head: string;
  /** Where `head` is a helm: the colour of a bare head, for an unarmed crowd. A face, not hair: at
   * this size a dark head on a dark tunic reads as a fence post (#286). */
  bare?: string;
  /** Holds a spear (drawn as a thin shaft). */
  spear: boolean;
  /** Distance between neighbours in the block. */
  spacing: number;
  /** A gathering of people, not a host: drawn with a cloak, shoulders and a hood, standing in a
   * loose, uneven cluster, each a little different in height and facing (#360). */
  guests?: boolean;
}

const LOOKS: Record<ArmyKind, Look> = {
  elf: { body: 'foot', height: 0.78, girth: 0.085, head: '#e6d6ad', spear: true, spacing: 0.36 },
  man: { body: 'foot', height: 0.74, girth: 0.09, head: '#b9c0c6', bare: '#d3a57c', spear: true, spacing: 0.36 },
  dwarf: { body: 'foot', height: 0.52, girth: 0.11, head: '#c3c8cc', bare: '#d3a57c', spear: false, spacing: 0.34 },
  goblin: { body: 'foot', height: 0.56, girth: 0.085, head: '#7d8a52', spear: true, spacing: 0.3 },
  orc: { body: 'foot', height: 0.6, girth: 0.09, head: '#6f7a4c', spear: true, spacing: 0.32 },
  hobbit: { body: 'foot', height: 0.45, girth: 0.08, head: '#e0b48f', spear: false, spacing: 0.3 },
  wolf: { body: 'wolf', height: 0.34, girth: 0.1, head: '#4a4440', spear: false, spacing: 0.52 },
  warg: { body: 'wolf', height: 0.34, girth: 0.1, head: '#4a4440', spear: false, spacing: 0.52 },
  eagle: { body: 'eagle', height: 0.2, girth: 0.1, head: '#e9e1cf', spear: false, spacing: 0.9 },
  // `head` is the eyes: two pale points that catch what light there is.
  spider: { body: 'spider', height: 0.2, girth: 0.1, head: '#cfe0a8', spear: false, spacing: 0.75 },
};
const DEFAULT_LOOK = LOOKS.man;

/** Figures per army, by size and body: enough to read as a host, few enough for a phone. */
const COUNT: Record<Body, Record<ArmySize, number>> = {
  foot: { one: 1, small: 12, medium: 24, large: 40 },
  wolf: { one: 1, small: 7, medium: 12, large: 18 },
  eagle: { one: 1, small: 4, medium: 7, large: 11 },
  spider: { one: 1, small: 6, medium: 10, large: 16 },
};
/** A single creature is a giant of its kind: this much bigger than one figure of a crowd. */
const ONE_SCALE = 2.4;
/** All the armies of one event together never draw more than this many figures. */
const MAX_FIGURES = 240;
/** How long (in t) a formation takes to wheel round when its heading changes. */
const WHEEL = 0.025;
const EAGLE_HEIGHT = 2.6;
/** How long (in t) a stopped crowd takes to turn each guest to their own way, and to turn back before it sets off. */
const SETTLE = 0.02;
/** Nearest two guests' centres, in girths: two half-widths of shoulder at the tallest size, and a little air. */
const GUEST_APART = 4;

export interface Armies {
  group: THREE.Group;
  update(t: number, ambient: number): void;
}

/** Each segment's heading (its direction of travel; a pause keeps the last one), and the first. Pure. */
export interface ArmyHeadings { heads: number[]; first: number }
export function armyHeadings(a: Army): ArmyHeadings {
  const ks = a.keyframes;
  const segs: (number | undefined)[] = [];
  for (let n = 0; n < ks.length - 1; n++) {
    const dx = ks[n + 1].x - ks[n].x, dz = ks[n + 1].z - ks[n].z;
    segs.push(Math.hypot(dx, dz) > 1e-3 ? Math.atan2(dx, dz) : undefined);
  }
  // A sleeper faces what it is told to (its table). One down from the start turns its back to the look,
  // so that, tipped over backwards, its head lies toward it, as a character's `lie` does.
  const look = ks[0].look;
  if (look) {
    const h = Math.atan2(look.x - ks[0].x, look.z - ks[0].z) + (ks[0].action === 'fall' ? Math.PI : 0);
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
export function sampleArmy(a: Army, t: number, h: ArmyHeadings = armyHeadings(a)): { x: number; y: number; z: number; action: ArmyAction; moving: boolean; heading: number; settle: number; down: number } {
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
  let heading = heads[seg] ?? first;
  // Wheel smoothly into a new heading at the start of the segment that turns. Past the last
  // keyframe (`i > seg`) there is no segment to start, and the wheel is over.
  if (i === seg && seg > 0 && heads[seg - 1] !== heading) {
    const from = heads[seg - 1], w = Math.min(WHEEL, span * 0.5 || WHEEL);
    const p = Math.min(Math.max((t - k0.t) / w, 0), 1);
    let d = heading - from;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    heading = from + d * (p * p * (3 - 2 * p));
  }
  // A keyframe's action is what the army does on the way to it: walk or run there, or wait (idle)
  // or fight where it stands. After the last keyframe, it keeps doing what that one says.
  const action: ArmyAction = k0.action === 'sleeping' ? 'sleeping' : moving ? (k1.action === 'run' ? 'run' : 'walk')
    : !before && k1.action === 'fight' ? 'fight' : 'idle';
  // How far a halted crowd has settled into standing about: eased in after it arrives (not at a
  // start that was never a march) and out before it sets off again, so nobody snaps.
  const ease = (p: number) => { const c = Math.min(Math.max(p, 0), 1); return c * c * (3 - 2 * c); };
  const marched = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(b.x - a.x, b.z - a.z) > 1e-3;
  let settle = moving ? 0 : 1;
  if (!moving && !before) {
    if (i > 0 && marched(ks[i - 1], k0)) settle *= ease((t - k0.t) / SETTLE);
    const k2 = ks[i + 2];
    if (i + 1 < ks.length && k2 && marched(k1, k2)) settle *= ease((k1.t - t) / SETTLE);
  }
  // `fall` goes down over the segment that ends at the keyframe, and stays down after it.
  const down = k1.action === 'fall' && !before && !moving ? (k0 === k1 ? 1 : ease(u)) : 0;
  return { x, y, z, action, moving, heading, settle, down };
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
function formation(n: number, look: Look, seed: number, abreast?: number): { x: number; z: number; phase: number; size: number; turn: number }[] {
  const out: { x: number; z: number; phase: number; size: number; turn: number }[] = [];
  const vary = (k: number) => ({ size: look.guests ? 0.92 + hash(k, 6, seed) * 0.16 : 1, turn: look.guests ? (hash(k, 8, seed) - 0.5) * 1.3 : 0 });
  const s = look.spacing;
  if (look.guests) {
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
  } else if (look.body === 'foot') {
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

/**
 * A guest: legs below a long cloak that flares to the hem, a flat pair of shoulders, a hood
 * round the neck and a face standing forward of it. The tones (legs dark, hood a shade under
 * the cloak) are in the corners and multiply the faction's colour per instance, so a person
 * has the outline of one in the same two draw calls, body and head, as a post had.
 */
function guestGeometry(look: Look): { body: THREE.BufferGeometry; head: THREE.BufferGeometry } {
  const h = look.height, g = look.girth;
  const legs = [-1, 1].map((sx) => toned(new THREE.BoxGeometry(g * 0.5, h * 0.3, g * 0.55).translate(sx * g * 0.38, h * 0.15, 0), 0.28));
  const cloak = toned(new THREE.CylinderGeometry(g * 0.85, g * 1.55, h * 0.52, 6).translate(0, h * 0.26 + h * 0.2, 0), 1);
  const shoulders = toned(new THREE.CylinderGeometry(g * 1.25, g * 1.05, h * 0.1, 6).scale(1.35, 1, 0.8).translate(0, h * 0.71, 0), 1);
  const hood = toned(new THREE.IcosahedronGeometry(g * 1.15, 0).scale(1, 0.85, 1.1).translate(0, h * 0.8, -g * 0.1), 0.55);
  const body = mergeGeometries([...legs, cloak, shoulders, hood])!;
  const head = new THREE.IcosahedronGeometry(h * 0.1, 0);
  head.translate(0, h * 0.89, g * 0.45);
  return { body, head };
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

function footGeometry(look: Look): { body: THREE.BufferGeometry; head: THREE.BufferGeometry; spear?: THREE.BufferGeometry } {
  const h = look.height, g = look.girth;
  const bodyH = h * 0.78;
  const body = new THREE.CylinderGeometry(g * 0.75, g, bodyH, 6);
  body.translate(0, bodyH / 2, 0);
  const head = new THREE.IcosahedronGeometry(h * 0.12, 0);
  head.translate(0, bodyH + h * 0.1, 0);
  let spear: THREE.BufferGeometry | undefined;
  if (look.spear) {
    spear = new THREE.CylinderGeometry(0.012, 0.012, h * 1.45, 3);
    spear.translate(g * 1.3, h * 0.62, 0.02);
  }
  return { body, head, spear };
}

function wolfGeometry(look: Look): { body: THREE.BufferGeometry; head: THREE.BufferGeometry } {
  const h = look.height;
  const torso = new THREE.CylinderGeometry(0.09, 0.115, 0.5, 5);
  torso.rotateX(Math.PI / 2);
  torso.translate(0, h * 0.7, 0);
  const legs = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => {
    const l = new THREE.CylinderGeometry(0.022, 0.018, h * 0.6, 3);
    l.translate(sx * 0.05, h * 0.3, sz * 0.15);
    return l;
  }));
  const tail = new THREE.ConeGeometry(0.03, 0.2, 3);
  tail.rotateX(-Math.PI / 2.6);
  tail.translate(0, h * 0.78, -0.3);
  const body = mergeGeometries([torso.toNonIndexed(), ...legs.map((l) => l.toNonIndexed()), tail.toNonIndexed()])!;
  // Head: a snout cone with two ears, held up and forward.
  const snout = new THREE.ConeGeometry(0.075, 0.22, 4);
  snout.rotateX(Math.PI / 2);
  snout.translate(0, h * 0.95, 0.33);
  const ears = [-1, 1].map((sx) => {
    const e = new THREE.ConeGeometry(0.026, 0.08, 3);
    e.translate(sx * 0.04, h * 0.95 + 0.08, 0.27);
    return e.toNonIndexed();
  });
  const head = mergeGeometries([snout.toNonIndexed(), ...ears])!;
  return { body, head };
}

function eagleGeometry(): { body: THREE.BufferGeometry; head: THREE.BufferGeometry } {
  const body = new THREE.ConeGeometry(0.09, 0.5, 5);
  body.rotateX(-Math.PI / 2); // tip forward
  // Wings: two flat triangles, tips raised so scaling y beats them up and down.
  const w = new THREE.BufferGeometry();
  const span = 0.62;
  w.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0.14, -span, 0.16, -0.06, 0, 0, -0.16,
    0, 0, 0.14, 0, 0, -0.16, span, 0.16, -0.06,
  ], 3));
  w.computeVertexNormals();
  const b = body.toNonIndexed();
  b.deleteAttribute('uv'); // the wings have none, and merged geometries must match
  const merged = mergeGeometries([b, w])!;
  const head = new THREE.IcosahedronGeometry(0.06, 0);
  head.translate(0, 0.03, 0.26);
  return { body: merged, head };
}

/** A thin limb from `a` to `b`, thinner at `b`. */
function limb(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number): THREE.BufferGeometry {
  const along = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(rb, ra, along.length(), 3);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g.toNonIndexed();
}

/**
 * A spider, low and wide: a heavy abdomen slung between eight legs whose knees stand higher than
 * its back, and two pale eyes. Unsettling by its outline and its stillness; nothing to be gory.
 */
function spiderGeometry(look: Look): { body: THREE.BufferGeometry; head: THREE.BufferGeometry } {
  const h = look.height;
  const abdomen = new THREE.IcosahedronGeometry(0.1, 0);
  abdomen.scale(1, 0.8, 1.25);
  abdomen.translate(0, h * 0.72, -0.09);
  const front = new THREE.IcosahedronGeometry(0.065, 0);
  front.translate(0, h * 0.66, 0.08);
  const legs = [-1, 1].flatMap((sx) => [0, 1, 2, 3].flatMap((n) => {
    const z = 0.1 - n * 0.045, reach = 1.5 - n; // fore legs reach forward, hind legs back
    const hip = new THREE.Vector3(sx * 0.04, h * 0.66, z);
    const knee = new THREE.Vector3(sx * 0.2, h * 1.25, z + reach * 0.09);
    const foot = new THREE.Vector3(sx * 0.32, 0.004, z + reach * 0.16);
    return [limb(hip, knee, 0.017, 0.012), limb(knee, foot, 0.012, 0.003)];
  }));
  const body = mergeGeometries([abdomen, front, ...legs])!; // all non-indexed
  const head = mergeGeometries([-1, 1].map((sx) => {
    const eye = new THREE.OctahedronGeometry(0.018, 0);
    eye.translate(sx * 0.03, h * 0.78, 0.14);
    return eye;
  }))!;
  return { body, head };
}

export function createArmies(
  armies: Army[], factions: Map<string, Faction>, diorama: THREE.Object3D, eventSeed: number,
  { banners, seconds = 60 }: { banners: boolean; seconds?: number },
): Armies {
  const group = new THREE.Group();
  group.name = 'armies';
  // One material for every banner of the event: the colours are in the vertices.
  const bannerMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, roughness: 0.85, metalness: 0.1 });

  interface Built {
    army: Army;
    look: Look;
    seed: number;
    /** Precomputed once: the army's headings, and how far its front rank stands ahead of its centre. */
    headings: ArmyHeadings;
    front: number;
    slots: { x: number; z: number; phase: number; size: number; turn: number }[];
    meshes: THREE.InstancedMesh[];
    banner?: THREE.Mesh;
    /** Asleep at a table: where its corners are at rest, to breathe from, and how long into a breath it starts. */
    sleeper?: { rest: Float32Array[]; offset: number };
  }

  // Counts by size and body, scaled down together if the event would draw too many.
  const looks = armies.map((a) => {
    const look = LOOKS[(factions.get(a.faction)?.kind ?? '') as ArmyKind] ?? DEFAULT_LOOK;
    return a.unarmed && look.body === 'foot' ? { ...look, spear: false, head: look.bare ?? look.head, guests: true } : a.unarmed ? { ...look, spear: false, head: look.bare ?? look.head } : look;
  });
  const wanted = armies.map((a, n) => COUNT[looks[n].body][a.size]);
  const total = wanted.reduce((s, x) => s + x, 0);
  const scale = total > MAX_FIGURES ? MAX_FIGURES / total : 1;

  const built: Built[] = armies.map((army, n) => {
    const f = factions.get(army.faction);
    const look = looks[n];
    const count = army.size === 'one' ? 1 : Math.max(3, Math.round(wanted[n] * scale));
    const seed = eventSeed * 31 + [...army.faction].reduce((s, ch) => s + ch.charCodeAt(0), 0) + n * 101;
    const big = army.scale ?? 1;
    const asleep = army.keyframes[0].action === 'sleeping' ? army.keyframes[0] : undefined;
    const slots = formation(count, { ...look, spacing: look.spacing * big, girth: look.girth * big }, seed, army.abreast);
    // A sleeper is where its seat is, the size it was built.
    if (asleep) for (const s of slots) Object.assign(s, { x: 0, z: 0, size: 1, turn: 0 });
    const color = new THREE.Color(f?.color ?? '#888888');
    const geo: { body: THREE.BufferGeometry; head: THREE.BufferGeometry; spear?: THREE.BufferGeometry } =
      asleep ? sleepingGeometry(look, ONE_SCALE * big, asleep.seat!, asleep.table!) : look.body === 'wolf' ? wolfGeometry(look) : look.body === 'eagle' ? eagleGeometry()
        : look.body === 'spider' ? spiderGeometry(look) : look.guests ? guestGeometry(look) : footGeometry(look);
    // The body takes the faction's colour per instance (a little varied); heads and helms their own.
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: look.guests === true, flatShading: true, roughness: 0.85, side: look.body === 'eagle' ? THREE.DoubleSide : THREE.FrontSide });
    const headMat = new THREE.MeshStandardMaterial({ color: look.head, flatShading: true, roughness: 0.7 });
    if (look.body === 'spider') { headMat.emissive.set(look.head); headMat.emissiveIntensity = 0.5; }
    const meshes = [new THREE.InstancedMesh(geo.body, bodyMat, count), new THREE.InstancedMesh(geo.head, headMat, count)];
    if (geo.spear) meshes.push(new THREE.InstancedMesh(geo.spear, new THREE.MeshStandardMaterial({ color: '#4a3a2a', flatShading: true }), count));
    const tmp = new THREE.Color();
    // A person who is an army of their own wears a coat of their own: a shade, and a little hue, apart.
    const own = look.guests && army.size === 'one';
    for (let k = 0; k < count; k++) {
      const hue = own ? (hash(k, 9, seed) - 0.5) * 0.16 : 0;
      meshes[0].setColorAt(k, tmp.copy(color).offsetHSL(hue, 0, (hash(k, 7, seed) - 0.5) * (own ? 0.22 : 0.08)));
    }
    for (const m of meshes) {
      m.castShadow = true;
      m.frustumCulled = false; // instances move far from the geometry's own bounds
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      group.add(m);
    }

    // A banner in the faction's colour at the front of every army that marches on foot to battle:
    // pole, cloth and finial merged into one vertex-coloured mesh (one draw call).
    let banner: THREE.Mesh | undefined;
    if (banners && look.body === 'foot' && !asleep) {
      banner = new THREE.Mesh(bannerGeometry(color), bannerMat);
      banner.castShadow = true;
      group.add(banner);
    }
    let front = -Infinity;
    for (const sl of slots) front = Math.max(front, sl.z);
    const sleeper = asleep && { rest: meshes.map((m) => Float32Array.from(m.geometry.attributes.position.array)), offset: n * 0.37 };
    return { army, look, seed, headings: armyHeadings(army), front, slots, meshes, banner, sleeper };
  });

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

  return {
    group,
    update(t, ambient) {
      for (const b of built) {
        const s = sampleArmy(b.army, t, b.headings);
        const cos = Math.cos(s.heading), sin = Math.sin(s.heading);
        const fighting = s.action === 'fight' && !s.moving;
        const spread = fighting ? 1.18 : 1;
        const pace = s.action === 'run' ? 13 : 8;
        const eagle = b.look.body === 'eagle', spider = b.look.body === 'spider';
        const line = armyHeight(b.army, t, (x, z) => sampleGround(diorama, x, z));
        for (let k = 0; k < b.slots.length; k++) {
          const slot = b.slots[k];
          // The slot in the world: across the front (x) and towards the front (z), turned to the heading.
          const lx = slot.x * spread, lz = slot.z * spread;
          let x = s.x + lx * cos + lz * sin;
          let z = s.z - lx * sin + lz * cos;
          // On the tile or offstage by the slot itself, before any idle motion: what is shown
          // depends on t alone, never on `ambient`.
          if (!onTile(x, z)) { for (const m of b.meshes) m.setMatrixAt(k, hidden); continue; }
          let y = 0, yaw = s.heading, flap = 1;
          if (eagle) {
            // Wheeling over the field: each eagle circles its place, lower when they stoop to strike.
            const r = fighting ? 0.55 : 0.25, a = ambient * (fighting ? 1.3 : 0.8) + slot.phase;
            x += Math.cos(a) * r; z += Math.sin(a) * r;
            if (fighting) yaw = Math.atan2(-Math.sin(a), Math.cos(a));
            y = (fighting ? EAGLE_HEIGHT - 0.9 : EAGLE_HEIGHT) + Math.sin(ambient * 1.7 + slot.phase) * 0.18 + hash(k, 9, b.seed) * 0.5;
            flap = Math.sin(ambient * (s.moving ? 9 : 5) + slot.phase);
          } else if (s.moving && spider) {
            // A scuttle: quick, low, never quite straight.
            y = Math.abs(Math.sin(ambient * pace * 1.8 + slot.phase)) * 0.015;
            yaw += Math.sin(ambient * 7 + slot.phase * 3) * 0.2;
          } else if (s.moving) {
            y = Math.abs(Math.sin(ambient * pace + slot.phase)) * (b.look.body === 'wolf' ? 0.06 : 0.04);
          } else if (fighting) {
            // The jostle of a fight: a lunge forward and back, out of step.
            const l = Math.sin(ambient * 5.5 + slot.phase) * 0.07;
            x += l * sin; z += l * cos;
            yaw += Math.sin(ambient * 2.1 + slot.phase) * 0.35;
          }
          const ground = line ?? sampleGround(diorama, x, z);
          const big = b.sleeper ? 1 : (b.army.size === 'one' ? ONE_SCALE : 1) * (b.army.scale ?? 1);
          // What has fallen is lifted by what turning over puts under the ground. A person lies on their
          // back (the hem of the cloak flares widest); a creature is rolled over its long axis, legs up.
          const person = b.look.body === 'foot';
          if (s.down > 0) y += (person ? b.look.girth * 1.55 * slot.size : b.look.height * 1.25) * big * s.down;
          pos.set(x, ground + y, z);
          if (b.look.guests) yaw += slot.turn * s.settle * (1 - s.down);
          q.setFromEuler(e.set(0, yaw, 0));
          if (s.down > 0) q.multiply(person ? roll.setFromAxisAngle(AXIS_X, -Math.PI / 2 * s.down) : roll.setFromAxisAngle(AXIS_Z, Math.PI * s.down));
          scl.set(slot.size * big, slot.size * big, slot.size * big);
          m4.compose(pos, q, scl);
          b.meshes[1].setMatrixAt(k, m4);
          if (b.meshes[2]) b.meshes[2].setMatrixAt(k, m4);
          if (eagle) { scl.set(big, flap * big, big); m4.compose(pos, q, scl); }
          b.meshes[0].setMatrixAt(k, m4);
        }
        for (const m of b.meshes) m.instanceMatrix.needsUpdate = true;

        // A sleeper's breath, from the event's clock.
        if (b.sleeper) {
          const lift = BREATH * (1 - Math.cos(2 * Math.PI * (t * seconds / BREATH_SECONDS + b.sleeper.offset))) / 2;
          b.meshes.forEach((m, i) => {
            const at = m.geometry.attributes.position as THREE.BufferAttribute, weight = m.geometry.attributes.breath;
            for (let v = 0; v < at.count; v++) at.setY(v, b.sleeper!.rest[i][v * 3 + 1] + lift * weight.getX(v));
            at.needsUpdate = true;
          });
        }

        if (b.banner) {
          // At the front of the block, a step ahead of the first rank.
          const front = b.front * spread + 0.25;
          const bx = s.x + front * sin, bz = s.z + front * cos;
          b.banner.visible = onTile(bx, bz);
          b.banner.position.set(bx, sampleGround(diorama, bx, bz) + (s.moving ? Math.abs(Math.sin(ambient * pace)) * 0.03 : 0), bz);
          // The cloth streams behind the pole, stirring in the wind.
          b.banner.rotation.y = s.heading + Math.PI / 2 + Math.sin(ambient * 1.3) * 0.25;
        }
      }
    },
  };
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
