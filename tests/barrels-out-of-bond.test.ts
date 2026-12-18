// "Barrels Out of Bond" (#294), read as the site reads it: who is where at each passage (the scene's
// order, docs/ART.md "Lessons from the Unexpected Party"), that Bilbo goes unseen the whole way and
// frees the dwarves in the order the staging says, that each is packed (`becomes`) and tipped through
// the trapdoor in turn with Balin's the last, that Bilbo gets astride it as it falls and rides it out,
// that nobody ever stands on the water or in the rock, and that the shot holds them on a monitor and
// on a phone. Pure samplers on the real staging and on the packed kit.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { EventDetail, Track } from '../src/data/types.ts';
import { createArmies } from '../src/scene/armies.ts';
import { framingAt, inFrame, onScreen, PHONE_ASPECT, PHONE_CHROME } from '../src/scene/framing.ts';
import { gradeFor, graded } from '../src/scene/grade.ts';
import { heightField } from '../src/scene/ground.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { lightAt, LIGHTS } from '../src/scene/lighting.ts';
import { clipLayers, GAIT_PACE } from '../src/scene/modelClips.ts';
import { instantiate, parseModel } from '../src/scene/models.ts';
import { FIGURE_HEIGHT, sitY } from '../src/scene/seats.ts';
import { actionMix, headingAt, modelAt, onTile, poseHeight, samplePose, strideSeconds, unseenAt } from '../src/timeline.ts';
import { posedBy, vertices } from './helpers/model.ts';
import { expectInFrame, expectNoCrowding, expectOnPhone, expectReadable } from './helpers/scene.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

type Point = [number, number];
/** The convex hull of points on the ground, round in one direction. */
function hull(points: Point[]) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: Point[]) => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length > 1 && turn(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'barrels-out-of-bond') as EventDetail;
const scaleOf = (id: string) => built.index.characters.find((c) => c.id === id)!.scale ?? 1;

const track = (id: string) => scene.tracks.find((t) => t.characterId === id)!;
const at = (id: string, t: number) => samplePose(track(id), t);
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const SAMPLES = Array.from({ length: 4001 }, (_, i) => i / 4000);
const first = (is: (t: number) => boolean, from = 0) => SAMPLES.find((t) => t >= from && is(t)) ?? NaN;
/** An army's keyframes are a track's, but for `fall` (which nobody here does). */
const elfPose = (army: { keyframes: unknown }, t: number) => samplePose({ characterId: 'elf', keyframes: army.keyframes as Track['keyframes'] }, t);
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

const DWARVES = ['balin', 'dwalin', 'fili', 'kili', 'dori', 'nori', 'ori', 'oin', 'gloin', 'bofur', 'bifur', 'bombur', 'thorin'];
const BARREL = 'data/models/props/barrel/barrel.glb';
const ASTRIDE = 'data/models/characters/bilbo/bilbo-astride.glb';
const isBarrel = (id: string, t: number) => modelAt(track(id), t) === BARREL;
/** The order the elves tip them through the trapdoor: the nearest the pool first, Balin's last (ch. 9: Bilbo goes after the last one). */
const TIPPED = ['oin', 'kili', 'bifur', 'dori', 'bofur', 'fili', 'bombur', 'nori', 'gloin', 'dwalin', 'thorin', 'ori', 'balin'];
/** The cells in the order the keys are turned: a pair of doors at each stop, Balin and then Thorin last. */
const RELEASED = [['balin', 'dwalin'], ['fili', 'kili'], ['dori', 'nori'], ['ori', 'oin'], ['gloin', 'bofur'], ['bifur', 'bombur'], ['thorin']];
/** The ring of keys on the captain's chair (`sink-keys`), and where the chair's seat is. */
const KEYS = { x: 0.06, z: 2.47 };
const CHAIR = { x: -0.05, z: 2.35 };

/** The floor of every room (elvenking.py, FLOOR). */
const FLOOR = 0.5;
/** The kit as built, for armies to stand on, and its standing things (no lids, fires or ground). */
let tileGroup: THREE.Group;
let furniture: THREE.Mesh[];
/** The kit as packed: where the rock's floor and the stream's bed are (`terrain`). */
let terrainAt: (x: number, z: number) => number;
/** How high a figure is drawn at t: over the kit's `terrain` and `walk`, as the site has it. */
let feetAt: (id: string, t: number) => number;
/** Each cell door as the kit has it: the ground its barred leaf stands on (`sink-door-*`, shut until a key hides it). */
let doors: Map<string, THREE.Box3>;
/** A barrel seen from above in each clip, as its mesh is: the hull of its corners, in barrel heights, +z ahead. */
let footprint: Record<'idle' | 'walk' | 'sit', Point[]>;
/** A barrel going over, from standing to lying: what the site draws of it as the one clip fades into the other. */
let goingOver: (id: string, t: number) => Point[];
/** What the kit builds in and over the stream: the heights of its stone's faces at each point, on a grid `GRID` apart. */
let inStream: { x: number; z: number; ys: number[] }[];
const GRID = 0.1;
/** How high and how deep a barrel lies in the water, in barrel heights from its surface. */
let cask: { top: number; bottom: number };

beforeAll(async () => {
  const bytes = fs.readFileSync(path.join(root, 'assets/kits/elvenking-halls/elvenkings-halls.glb'));
  const tile = (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene;
  tile.updateMatrixWorld(true);
  const terrain: THREE.Object3D[] = [];
  tile.traverse((o) => { if (o.name === 'terrain') terrain.push(o); });
  const names: string[] = [];
  tile.traverse((o) => { if (o.name.startsWith('sink-door-')) names.push(o.name); });
  doors = new Map(names.map((name) => [name, new THREE.Box3().setFromObject(tile.getObjectByName(name)!)]));
  const oak = fs.readFileSync(path.join(root, 'assets/props/barrel/barrel.glb'));
  const barrel = await parseModel(oak.buffer.slice(oak.byteOffset, oak.byteOffset + oak.byteLength) as ArrayBuffer);
  const measure = (clip: 'idle' | 'walk' | 'sit') =>
    hull([0, 0.25, 0.5, 0.75].flatMap((f) => posedBy(barrel, clip, f).all.map((v): Point => [v.p.x, v.p.z])));
  footprint = { idle: measure('idle'), walk: measure('walk'), sit: measure('sit') };
  const drawnCask = instantiate(barrel, 1);
  goingOver = (id, t) => {
    const seconds = scene.durationSeconds;
    const strides = strideSeconds(track(id), t, seconds, (a) => (GAIT_PACE[a] ?? 0) * FIGURE_HEIGHT * scaleOf(id));
    drawnCask.play(clipLayers(actionMix(track(id), t, seconds), seconds, t, strides));
    return hull(vertices(drawnCask.object).map((v): Point => [v.p.x, v.p.z]));
  };
  const ray = new THREE.Raycaster();
  const soil = heightField(...terrain), ground = heightField(...terrain, tile.getObjectByName('walk')!);
  terrainAt = (x, z) => soil(x, z) ?? NaN;
  feetAt = (id, t) => poseHeight(at(id, t), (x, z) => ground(x, z) ?? 0);
  const afloat = [0, 0.25, 0.5, 0.75].flatMap((f) => posedBy(barrel, 'sit', f).all.map((v) => v.p.y));
  cask = { top: Math.max(...afloat), bottom: Math.min(...afloat) };
  const stone: THREE.Mesh[] = [];
  tile.traverse((o) => {
    let lifted = false;                                                        // the lids, the fires and the ground itself
    for (let of: THREE.Object3D | null = o; of; of = of.parent) lifted ||= /^(cover-|burn-|terrain)/.test(of.name);
    if (!(o instanceof THREE.Mesh) || lifted) return;
    for (const m of [o.material].flat()) m.side = THREE.DoubleSide;
    stone.push(o);
  });
  furniture = stone;
  tileGroup = new THREE.Group();
  tileGroup.add(tile);
  inStream = [];
  for (let x = -6.9; x < 5; x += GRID) for (let z = 2.2; z < 6.3; z += GRID) {
    if (!(terrainAt(x, z) < WET)) continue;
    ray.set(new THREE.Vector3(x, -2, z), new THREE.Vector3(0, 1, 0));
    const ys = ray.intersectObjects(stone, false).map((h) => h.point.y).filter((y) => Math.abs(y - STREAM) > 0.02);   // (but for the water)
    if (ys.length) inStream.push({ x, z, ys });
  }
});

const STREAM = -0.3;  // the river's level (elvenking.py, WATER)
const WET = -0.1;     // the bed below this is under the water
/** The hollows are walked on: the floor is 0.5 and the banks 0.1; the rock between them is higher. */
const walkable = (x: number, z: number) => { const y = terrainAt(x, z); return y > 0.05 && y < 0.6; };

describe('standing still', () => {
  it('nobody stands on a walk key for more than a moment: a figure that stops is idle, not held on a frame of the walk (#461)', () => {
    const stuck: string[] = [];
    for (const tr of scene.tracks) {
      tr.keyframes.forEach((k, i) => {
        const next = tr.keyframes[i + 1];
        // (A walk key is how a move is walked into; the idle key follows it at once.)
        if ((k.action === 'walk' || k.action === 'run') && next && Math.hypot(next.x - k.x, next.z - k.z) < 1e-6 && (next.t - k.t) * scene.durationSeconds > 0.4) {
          stuck.push(`${tr.characterId} at ${k.t} for ${((next.t - k.t) * scene.durationSeconds).toFixed(1)} s`);
        }
      });
    }
    expect(stuck).toEqual([]);
  });
});

describe('the order of the scene', () => {
  it('cellars: Bilbo comes down from the hall into the cellar, unseen from the first moment to the last', () => {
    expect(onTile(at('bilbo', 0))).toBe(true);
    expect(at('bilbo', 0).x).toBeLessThan(-0.7);          // in the hall's corridor
    expect(at('bilbo', 0).z).toBeLessThan(0);
    const cellar = first((t) => at('bilbo', t).z > 0.6);
    expect(cellar).toBeLessThan(passage('wine'));
    for (const t of SAMPLES.filter((_, i) => i % 20 === 0)) expect(unseenAt(track('bilbo'), t, scene.durationSeconds), `unseen at ${t}`).toBeGreaterThan(0.99);
    // `hide` would make him crawl: the Ring is `unseen` (#251)
    expect(track('bilbo').keyframes.some((k) => k.action === 'hide')).toBe(false);
  });

  it('cellars: the butler and the captain of the guard sleep at their table, on its north stools, all scene (#425)', () => {
    expect(scene.armies?.length).toBe(6);
    const [butler, captain] = scene.armies!;
    for (const [guard, x] of [[butler, -1.5], [captain, -0.6]] as const) {
      expect(guard.keyframes).toHaveLength(1);
      // the kit's stools and table (elvenking.py, TABLE): seats 0.32 high, the top 0.54
      expect(guard.keyframes[0]).toMatchObject({ x, z: 1.65, action: 'sleeping', look: { x, z: 2.35 }, seat: 0.32, table: 0.54 });
    }
  });

  it('wine: what rests on the table rests on it: nobody\'s head or arms sink into the top, the cups or the jug (#425)', () => {
    const made = createArmies(scene.armies!.slice(0, 2), new Map(built.index.factions.map((f) => [f.id, f])), tileGroup, 1, { banners: false, seconds: scene.durationSeconds });
    const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
    const sunk: string[] = [];
    let over = 0;
    for (const t of [passage('wine'), passage('wine') + 2 / scene.durationSeconds]) {
      made.update(t, 0);
      for (const mesh of made.group.children as THREE.InstancedMesh[]) {
        const m4 = new THREE.Matrix4(); mesh.getMatrixAt(0, m4);
        const corners = mesh.geometry.getAttribute('position');
        for (let k = 0; k < corners.count; k++) {
          const p = new THREE.Vector3().fromBufferAttribute(corners, k).applyMatrix4(m4);
          if (p.z < 2.0 || p.y < FLOOR + 0.4) continue;   // (what reaches out over the table; the legs go under it)
          over++;
          ray.set(new THREE.Vector3(p.x, FLOOR + 1.5, p.z), down);
          const top = ray.intersectObjects(furniture, false)[0]?.point.y;
          if (top !== undefined && p.y < top - 0.012) sunk.push(`(${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}) under ${top.toFixed(2)}`);
        }
      }
    }
    expect(over, 'their arms and heads are over the table').toBeGreaterThan(100);
    expect(sunk).toEqual([]);
  });

  it('wine: he reaches the captain\'s chair, and only then are the keys taken; he does not stand in the chair', () => {
    const keysTaken = first((t) => (kitAt(scene.kit, t).get('sink-keys') ?? 0) > 0.5);
    expect(keysTaken).toBeGreaterThanOrEqual(passage('wine'));
    expect(keysTaken).toBeLessThan(passage('barrels'));
    expect(kitAt(scene.kit, passage('wine') - 0.001).get('sink-keys') ?? 0).toBe(0);
    // while they go he is at the chair's back, where the ring hangs, and not on the seat
    const there = at('bilbo', keysTaken);
    expect(apart(there, KEYS)).toBeLessThan(0.6);
    expect(apart(there, CHAIR)).toBeGreaterThan(0.3);
    // and he thinks of them after he has them
    expect(first((t) => /sleepers and a ring of keys/.test(at('bilbo', t).thought?.en ?? ''))).toBeLessThanOrEqual(keysTaken);
    // then he goes up through the hall to the cells
    const north = first((t) => at('bilbo', t).z < -3, keysTaken);
    expect(north).toBeLessThan(passage('barrels') + 0.02);
  });

  it('barrels: he lets them out at each pair of doors, Balin first and Thorin last, and they walk to the cellar one after another', () => {
    const left = (id: string) => first((t) => apart(at(id, t), at(id, 0)) > 0.3);
    const times = RELEASED.map((pair) => pair.map(left));
    for (const pair of times) expect(pair.every((t) => Number.isFinite(t))).toBe(true);
    for (let i = 1; i < times.length; i++) expect(Math.min(...times[i]), `pair ${i} leaves after pair ${i - 1}`).toBeGreaterThan(Math.min(...times[i - 1]));
    expect(left('thorin')).toBeGreaterThan(Math.max(...DWARVES.filter((d) => d !== 'thorin').map(left)) - 0.001);
    // Bilbo is at their doors when they open: within a stride of each door as the dwarf leaves
    for (const id of DWARVES.filter((d) => d !== 'thorin')) expect(apart(at('bilbo', left(id)), at(id, 0)), `Bilbo is at ${id}'s door`).toBeLessThan(1.6);
    // and he has reached each door before its dwarf walks out of it: nobody lets himself out
    for (const id of DWARVES.filter((d) => d !== 'thorin')) expect(at('bilbo', left(id)).x, `Bilbo has reached ${id}'s door`).toBeGreaterThanOrEqual(at(id, 0).x - 0.1);
    // (Thorin's cell is at the passage's end: Bilbo goes ahead of him, and he follows once the way is clear)
    const atThorinsDoor = first((t) => apart(at('bilbo', t), { x: 5.25, z: -3.4 }) < 0.3);
    expect(atThorinsDoor).toBeLessThan(left('thorin'));
    // each, packed, waits in the cellar, west of the trapdoor, one place each
    const waits = DWARVES.map((id) => at(id, passage('last') - 0.001 + 0.03));
    for (const p of waits) { expect(p.x).toBeGreaterThan(0.3); expect(p.x).toBeLessThanOrEqual(3.0); expect(p.z).toBeGreaterThan(0.6); expect(p.z).toBeLessThan(3.2); }
    // and Balin is first there, Thorin last
    const arrived = (id: string) => first((t) => apart(at(id, t), waits[DWARVES.indexOf(id)]) < 0.05);
    expect(arrived('balin')).toBeLessThan(Math.min(...DWARVES.filter((d) => d !== 'balin' && d !== 'dwalin').map(arrived)));
    expect(arrived('thorin')).toBeGreaterThan(Math.max(...DWARVES.filter((d) => d !== 'thorin').map(arrived)) - 0.0005);
  });

  it('last: Bilbo packs them one after another: each becomes a barrel where he stands, nobody before he is by', () => {
    const becomes = DWARVES.map((id) => ({ id, t: track(id).becomes?.find((b) => b.model === BARREL)?.t ?? NaN }));
    for (const b of becomes) expect(Number.isFinite(b.t), `${b.id} becomes a barrel`).toBe(true);
    for (const { id, t } of becomes) {
      expect(t).toBeGreaterThan(passage('barrels'));
      expect(apart(at('bilbo', t), at(id, t)), `Bilbo is at ${id}'s barrel as he is packed`).toBeLessThan(1.3);
    }
    // one after another, in the order he walks the rows
    const sorted = [...becomes].sort((a, b) => a.t - b.t);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i].t - sorted[i - 1].t, 'a barrel at a time').toBeGreaterThan(0.002);
  });

  it('last: the elves tip them through the trapdoor, the nearest the pool first and Balin\'s the last, one after another', () => {
    const dropped = (id: string) => first((t) => isBarrel(id, t) && at(id, t).x >= 3.5 && at(id, t).y < 0.1);
    const times = TIPPED.map(dropped);
    for (const t of times) expect(Number.isFinite(t)).toBe(true);
    for (let i = 1; i < times.length; i++) expect(times[i], `${TIPPED[i]} after ${TIPPED[i - 1]}`).toBeGreaterThan(times[i - 1]);
    expect(Math.max(...times)).toBe(dropped('balin'));
    // they are over the trapdoor's pool as they drop (x 3.1 to 4.7)
    for (const id of TIPPED) { const p = at(id, dropped(id)); expect(p.x).toBeGreaterThan(3.1); expect(p.x).toBeLessThan(4.7); expect(p.z).toBeGreaterThan(1.0); expect(p.z).toBeLessThan(2.2); }
    // two elves come down from the hall to do it, and are at the trapdoor's side when the first drops
    const [, , elfA, elfB] = scene.armies!;
    for (const elf of [elfA, elfB]) {
      const p = elfPose(elf, times[0]);
      expect(p.x).toBeGreaterThan(1.5); expect(p.x).toBeLessThan(3.2); expect(p.z).toBeLessThan(1.3);
    }
  });

  it('last: Bilbo, with nobody left to pack him, goes after the last barrel and rides it from the trapdoor: astride, one barrel under him', () => {
    const astride = track('bilbo').becomes!.find((b) => b.model === ASTRIDE)!;
    expect(astride, 'Bilbo becomes bilbo-astride').toBeDefined();
    const drop = first((t) => isBarrel('balin', t) && at('balin', t).x >= 3.5 && at('balin', t).y < 0.1);
    expect(astride.t).toBeGreaterThan(passage('last'));
    expect(astride.t).toBeLessThan(drop + 0.03);
    expect(astride.t).toBeLessThan(passage('river') + 0.2);
    // from then on he copies Balin's barrel: the same place, `sit`, at the barrel's top (the recipe in docs/MODELS.md)
    const top = (0.1 * 0.31 + 0.31) * FIGURE_HEIGHT * scaleOf('balin');
    for (const t of SAMPLES.filter((t) => t > astride.t + 0.002 && t < 0.99 && t % 0.01 < 0.0005)) {
      const b = at('bilbo', t), d = at('balin', t);
      expect(b.action, `Bilbo sits at ${t}`).toBe('sit');
      if (!b.moving) expect(apart(b, d), `Bilbo is on Balin's barrel at ${t}`).toBeLessThan(0.05);
    }
    const rest = at('bilbo', 0.99);
    expect(rest.y).toBeCloseTo(sitY(top, 'hobbit', 1), 2);
    // and the thought he has on the way
    expect(first((t) => /dear life/.test(at('bilbo', t).thought?.en ?? ''))).toBeGreaterThan(astride.t);
  });

  it('river: the barrels float out down the channel under the water-gate into the river, Bilbo riding the last', () => {
    for (const id of TIPPED) {
      const t = first((t) => isBarrel(id, t) && at(id, t).z > 3.5);
      expect(t, `${id} floats out to the river`).toBeGreaterThan(passage('last'));
      const p = at(id, t);
      expect(p.x).toBeGreaterThan(3.0); expect(p.x).toBeLessThan(5.0);                  // through the arch's channel
      expect(terrainAt(p.x, p.z), `the river is under ${id}`).toBeLessThan(WET);
    }
    const out = first((t) => at('bilbo', t).z > 3.5);
    expect(out).toBeGreaterThan(passage('river') - 0.02);
    expect(apart(at('bilbo', out), at('balin', out))).toBeLessThan(0.1);
  });

  it('raft: they bunch below the gate in the bay, two elves from the far bank take them in tow, and it is dawn', () => {
    const end = at('balin', 1);
    expect(end.z).toBeGreaterThan(4.0);
    for (const id of DWARVES) {
      const p = at(id, 1);
      expect(p.z).toBeGreaterThan(4.0); expect(p.z).toBeLessThan(5.8);
      expect(terrainAt(p.x, p.z), `${id}'s barrel is afloat`).toBeLessThan(WET);
      expect(isBarrel(id, 1)).toBe(true);
    }
    const [, , , , bankA, bankB] = scene.armies!;
    for (const elf of [bankA, bankB]) {
      const p = elfPose(elf, 1);
      expect(p.z).toBeGreaterThan(5.9);                       // on the far bank
      expect(terrainAt(p.x, p.z)).toBeGreaterThan(0.05);
    }
    expect(scene.light?.find((k) => k.t >= passage('raft'))?.preset).toBe('daybreak');
  });
});

// The review of PR 423 (#426): the action must come on the words that tell it, and the packing must
// be done before the elves come.
describe('the order of the action against the words (#426)', () => {
  /** The elves who are awake: every army but the butler and the captain, asleep at their table (#425). */
  const awake = () => (scene.armies ?? []).slice(2);
  /** The moment each dwarf is shut in his barrel. */
  const packedAt = () => DWARVES.map((id) => track(id).becomes!.find((b) => b.model === BARREL)!.t);
  /**
   * The kit's hall, the way down from it and the cells' passage, and the cellar (elvenking.py's HALL,
   * HALL_CELLAR, PASSAGE with the cells and Thorin's, CELLAR): everywhere the dwarves and barrels are.
   */
  const INSIDE = [
    { name: 'the hall', x0: -6.3, x1: -0.7, z0: -6.3, z1: -0.3 },
    { name: 'the way down', x0: -1.8, x1: -0.7, z0: -0.3, z1: 0.6 },
    { name: 'the cells\' passage', x0: -0.9, x1: 6.7, z0: -5.4, z1: -1.4 },
    { name: 'the cellar', x0: -1.9, x1: 6.4, z0: 0.3, z1: 3.15 },
  ];
  const inside = (p: { x: number; z: number }) => INSIDE.find((r) => p.x >= r.x0 && p.x <= r.x1 && p.z >= r.z0 && p.z <= r.z1)?.name;
  /** A barrel goes through the trapdoor: down off the floor into the pool. */
  const dropping = (id: string, t: number) => isBarrel(id, t) && at(id, t).x >= 3.1 && at(id, t).y < 0.2;

  it('no elf who is awake is in the hall, the way down, the cells\' passage or the cellar until the last lid is on', () => {
    const lastLid = Math.max(...packedAt());
    const early = new Set<string>();
    for (const [i, elf] of awake().entries()) {
      for (const t of SAMPLES.filter((u) => u < lastLid)) {
        const p = elfPose(elf, t);
        const where = onTile(p) ? inside(p) : undefined;
        if (where) early.add(`awake elf ${i} in ${where}`);
      }
    }
    expect([...early]).toEqual([]);
  });

  it('and the two who tip them do come into the cellar once it is', () => {
    for (const elf of awake().slice(0, 2)) expect(first((t) => inside(elfPose(elf, t)) === 'the cellar')).toBeLessThan(passage('river'));
  });

  it('the two elves never walk through each other', () => {
    const [a, b] = awake();
    let nearest = Infinity;
    for (const t of SAMPLES) {
      const p = elfPose(a, t), q = elfPose(b, t);
      if (onTile(p) && onTile(q)) nearest = Math.min(nearest, apart(p, q));
    }
    expect(nearest).toBeGreaterThan(0.45);
  });

  it('packing starts, and the last lid is on, in the passage that tells the packing', () => {
    expect(Math.min(...packedAt())).toBeGreaterThanOrEqual(passage('barrels'));
    expect(Math.max(...packedAt())).toBeLessThan(passage('last'));
  });

  it('tipping starts, and every barrel has dropped, in the passage that tells the tipping', () => {
    const drops = TIPPED.map((id) => first((t) => dropping(id, t)));
    expect(Math.min(...drops)).toBeGreaterThanOrEqual(passage('last'));
    for (const [i, t] of drops.entries()) expect(t, TIPPED[i]).toBeLessThan(passage('river'));
  });

  it('he sees nobody is left to pack him as the words say it, and there is time to read it', () => {
    const left = (t: number) => /Nobody left to pack me/.test(at('bilbo', t).thought?.en ?? '');
    const from = first(left), until = first((t) => !left(t), from);
    expect(from).toBeGreaterThan(passage('last') + 0.05);      // the elves are at the barrels first
    expect(from).toBeLessThan(0.6);
    expect((until - from) * scene.durationSeconds).toBeGreaterThan(3);
  });

  it('Bilbo gets astride in the passage that tells him grabbing the last one', () => {
    const astride = track('bilbo').becomes!.find((b) => b.model === ASTRIDE)!.t;
    expect(astride).toBeGreaterThanOrEqual(passage('last'));
    expect(astride).toBeLessThan(passage('river'));
  });
});

// The doors #293 added start shut; they were never keyed away here, so the dwarves walked out through them.
describe('the cell doors (#426)', () => {
  const OPEN_AT = 0.99;
  const open = (part: string, t: number) => (kitAt(scene.kit, t).get(part) ?? 0) >= OPEN_AT;
  /** The door of the cell a dwarf starts in: north or south of the passage, counted from the west. */
  const doorOf = (id: string) => {
    const p = at(id, 0);
    return id === 'thorin' ? 'sink-door-thorin' : `sink-door-${p.z < -3.4 ? 'n' : 's'}${Math.floor((p.x - 0.7) / 0.8 + 0.5)}`;
  };
  /** Does the step from a to b go through the leaf's ground, a body's half-width to spare? */
  const through = (box: THREE.Box3, a: { x: number; z: number }, b: { x: number; z: number }) => {
    let lo = 0, hi = 1;
    for (const k of ['x', 'z'] as const) {
      const min = box.min[k] - 0.1, max = box.max[k] + 0.1, d = b[k] - a[k];
      if (Math.abs(d) < 1e-9) { if (a[k] < min || a[k] > max) return false; continue; }
      const [u, v] = [(min - a[k]) / d, (max - a[k]) / d].sort((m, n) => m - n);
      lo = Math.max(lo, u);
      hi = Math.min(hi, v);
    }
    return lo <= hi;
  };

  it('the kit has a shut door for every cell', () => {
    expect([...doors.keys()].sort()).toEqual(DWARVES.map(doorOf).sort());
  });

  it('nobody passes a shut door', () => {
    const passed: string[] = [];
    for (const id of ['bilbo', ...DWARVES]) {
      let before = at(id, 0);
      for (const t of SAMPLES.slice(1)) {
        const now = at(id, t);
        for (const [part, box] of doors) if (!open(part, t) && through(box, before, now)) passed.push(`${id} through ${part}`);
        before = now;
      }
    }
    expect([...new Set(passed)]).toEqual([]);
  });

  it('each is opened in the passage that tells it, by Bilbo, as its dwarf is let out, and stays open', () => {
    for (const id of DWARVES) {
      const part = doorOf(id), box = doors.get(part)!;
      const opened = first((t) => open(part, t));
      expect(opened, `${part} opens`).toBeGreaterThanOrEqual(passage('barrels'));
      expect(opened, `${part} opens`).toBeLessThan(passage('last'));
      const middle = box.getCenter(new THREE.Vector3());
      expect(apart(at('bilbo', opened), middle), `Bilbo is at ${part} as it opens`).toBeLessThan(1);
      const left = first((t) => apart(at(id, t), at(id, 0)) > 0.3);
      expect(left, `${id} comes out after his door opens`).toBeGreaterThanOrEqual(opened);
      expect(left - opened, `and soon`).toBeLessThan(0.02);
      for (const t of SAMPLES.filter((u) => u >= opened)) expect(open(part, t), `${part} stays open at ${t}`).toBe(true);
    }
  });
});

/** A barrel at t, as the ground it covers: its hull, sized and turned as it is drawn. */
function barrelShape(id: string, t: number): Point[] | undefined {
  if (!isBarrel(id, t)) return undefined;
  const p = at(id, t);
  const drawn = FIGURE_HEIGHT * scaleOf(id);
  const h = headingAt(track(id), t, scene.durationSeconds);
  const changing = actionMix(track(id), t, scene.durationSeconds).w < 1;
  return (changing ? goingOver(id, t) : footprint[p.action === 'idle' ? 'idle' : p.action === 'walk' ? 'walk' : 'sit'])
    .map(([x, z]): Point => [p.x + drawn * (x * Math.cos(h) + z * Math.sin(h)), p.z + drawn * (z * Math.cos(h) - x * Math.sin(h))]);
}
/** Separating axes: two hulls share ground only if no side of either parts them (a hair's touch is let be). */
const overlap = (a: Point[], b: Point[]) => [a, b].every((hulled) => hulled.every((p, i) => {
  const q = hulled[(i + 1) % hulled.length], length = Math.hypot(q[0] - p[0], q[1] - p[1]);
  if (length < 1e-6) return true;
  const span = (c: Point[]) => c.map(([x, z]) => (x * (q[1] - p[1]) - z * (q[0] - p[0])) / length);
  const u = span(a), v = span(b);
  return Math.min(Math.max(...u), Math.max(...v)) - Math.max(Math.min(...u), Math.min(...v)) > 0.01;
}));
/** Whether a point of the ground is under a hull. */
const covers = (shape: Point[], x: number, z: number) => {
  const side = shape.map((p, i) => { const q = shape[(i + 1) % shape.length]; return (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]); });
  return side.every((s) => s > 0) || side.every((s) => s < 0);
};
/** On the water: down at the river's level, on its side, over the bed. */
const onWater = (id: string, t: number) => { const p = at(id, t); return p.y < 0.1 && p.action !== 'idle' && terrainAt(p.x, p.z) < WET; };

describe('the barrels on the cellar floor (#426)', () => {
  it('no two of them are in each other, at any moment', () => {
    const touching = new Map<string, number>();
    let most = 0;
    for (const t of SAMPLES) {
      const floor = DWARVES.flatMap((id) => { const shape = barrelShape(id, t); return shape ? [{ id, shape, floor: !onWater(id, t) }] : []; });
      most = Math.max(most, floor.filter((b) => b.floor).length);
      for (let i = 0; i < floor.length; i++) {
        for (let j = i + 1; j < floor.length; j++) {
          const pair = `${floor[i].id} and ${floor[j].id}`;
          // (two on the water are the river's test, below; one going in and one behind it are this one's)
          if ((floor[i].floor || floor[j].floor) && !touching.has(pair) && overlap(floor[i].shape, floor[j].shape)) touching.set(pair, t);
        }
      }
    }
    expect(most, 'all thirteen wait on the floor together').toBe(13);
    expect([...touching].map(([pair, t]) => `${pair} at ${t}`)).toEqual([]);
  });
});

describe('the barrels on the river (#426)', () => {
  const afloat = (id: string, t: number) => (onWater(id, t) ? barrelShape(id, t) : undefined);

  it('no two of them are in each other, at any moment', () => {
    const touching = new Set<string>();
    let most = 0;
    for (const t of Array.from({ length: 2001 }, (_, i) => i / 2000)) {
      const water = DWARVES.flatMap((id) => { const shape = afloat(id, t); return shape ? [{ id, shape }] : []; });
      most = Math.max(most, water.length);
      for (let i = 0; i < water.length; i++) {
        for (let j = i + 1; j < water.length; j++) {
          if (overlap(water[i].shape, water[j].shape)) touching.add(`${water[i].id} and ${water[j].id}`);
        }
      }
    }
    expect(most, 'all thirteen are on the water together').toBe(13);
    expect([...touching]).toEqual([]);
  });

  it('they float at the river\'s level all the way, under the bridge as well (its deck is ground too)', () => {
    const off = new Map<string, string>();
    for (const t of SAMPLES) for (const id of DWARVES) {
      if (!onWater(id, t) || at(id, t).z < 3.6) continue;                      // (out of the channel)
      const y = feetAt(id, t);
      if (Math.abs(y - STREAM) > 0.03 && !off.has(id)) off.set(id, `${id} at ${t}: ${y.toFixed(2)} at x ${at(id, t).x.toFixed(2)}`);
    }
    expect([...off.values()]).toEqual([]);
  });

  it('they go under the bridge and the water-gate, not through the stone', () => {
    const through = new Map<string, string>();
    const under = new Set<string>();
    for (const t of SAMPLES.filter((_, i) => i % 4 === 0)) for (const id of DWARVES) {
      const shape = afloat(id, t);
      if (!shape) continue;
      const drawn = FIGURE_HEIGHT * scaleOf(id), feet = feetAt(id, t), top = feet + cask.top * drawn, bottom = feet + cask.bottom * drawn;
      for (const s of inStream) {
        if (Math.abs(s.x - at(id, t).x) > 1 || Math.abs(s.z - at(id, t).z) > 1 || !covers(shape, s.x, s.z)) continue;
        under.add(id);
        const hit = s.ys.find((y) => y > bottom && y < top + 0.02);             // (and a finger's breadth to spare)
        if (hit !== undefined && !through.has(id)) through.set(id, `${id} at ${t}, (${s.x.toFixed(1)}, ${s.z.toFixed(1)}): stone at ${hit.toFixed(2)}, the barrel from ${bottom.toFixed(2)} to ${top.toFixed(2)}`);
      }
    }
    expect(under.size, 'the water-gate is over every barrel as it goes out').toBe(13);
    expect([...through.values()]).toEqual([]);
  });

  it('they are still drifting while the river is told', () => {
    const drifting = (t: number) => DWARVES.filter((id) => at(id, t).moving).length;
    for (const u of [0.1, 0.5, 0.9]) {
      const t = passage('river') + u * (passage('raft') - passage('river'));
      expect(drifting(t), `barrels moving at ${t.toFixed(3)}`).toBeGreaterThan(6);
    }
  });
});

describe('dawn (#426)', () => {
  const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const lin = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  const lum = (c: string) => { const [r, g, b] = rgb(c).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  /** What reaches a figure (tests/lookBatch1.test.ts), under this place's grade. */
  const onFigure = (l: typeof LIGHTS.night) => l.hemiIntensity * lum(l.sky) + l.fillIntensity * lum(l.fill) + 0.5 * l.sunIntensity * lum(l.sun);
  const seen = (t: number) => graded(lightAt(scene.light, t), gradeFor(scene.place));

  it('is visibly lighter than the night before it, on the figures and the air', () => {
    const night = seen(passage('river'));
    for (const t of [(passage('raft') + 1) / 2, 1]) {
      expect(onFigure(seen(t)) / onFigure(night), `figures at ${t}`).toBeGreaterThan(1.5);
      expect(lum(seen(t).background) / lum(night.background), `the air at ${t}`).toBeGreaterThan(3);
    }
  });
});

/**
 * The elves are armies, which the build's crowding check never asks about; and a lone one is drawn
 * off its keyframe (its slot in the block) and a head taller than a dwarf, so its place and its
 * outline are read back from what the site draws.
 */
describe('nobody goes through an elf, or through anybody (#426, the review of PR 429)', () => {
  const ELVES = ['the butler', 'the captain', 'the first tipping elf', 'the second tipping elf', 'a raft elf', 'the other raft elf'];
  /** Each elf on the tile at t: the ground its body covers. */
  let elvesAt: (t: number) => { name: string; shape: Point[] }[];
  /** A figure on its feet, standing easy: the ground it covers, +z ahead, as it is drawn. */
  const standing = new Map<string, Point[]>();

  beforeAll(async () => {
    const seed = [...scene.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 97;       // dioramaStage.ts
    const made = createArmies(scene.armies!, new Map(built.index.factions.map((f) => [f.id, f])), new THREE.Group(), seed, { banners: false });
    // An army is its bodies, its heads and, armed, its spears; only the bodies take the faction's colour per figure.
    const bodies = made.group.children.filter((m): m is THREE.InstancedMesh => (m as THREE.InstancedMesh).instanceColor != null);
    expect(bodies).toHaveLength(ELVES.length);
    const m4 = new THREE.Matrix4(), v = new THREE.Vector3();
    elvesAt = (t) => {
      made.update(t, 0);
      return bodies.flatMap((mesh, i) => {
        mesh.getMatrixAt(0, m4);
        if (m4.elements[0] === 0 && m4.elements[2] === 0) return [];                     // off the tile: not drawn
        const at = mesh.geometry.getAttribute('position');
        return [{ name: ELVES[i], shape: hull(Array.from({ length: at.count }, (_, k): Point => { v.fromBufferAttribute(at, k).applyMatrix4(m4); return [v.x, v.z]; })) }];
      });
    };
    for (const tr of scene.tracks) {
      const url = tr.model ?? built.index.characters.find((c) => c.id === tr.characterId)!.model!;
      const bytes = fs.readFileSync(path.join(root, url.replace('data/models/', 'assets/')));
      const model = await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
      standing.set(tr.characterId, hull(posedBy(model, 'idle').all.map((w): Point => [w.p.x, w.p.z])));
    }
  });

  /** A walker's own outline, turned the way it goes (a barrel's is its own, below). */
  const walkerShape = (id: string, t: number): Point[] | undefined => {
    const p = at(id, t);
    if (!onTile(p) || isBarrel(id, t) || modelAt(track(id), t) === ASTRIDE) return undefined;
    const drawn = FIGURE_HEIGHT * scaleOf(id), h = headingAt(track(id), t, scene.durationSeconds);
    return standing.get(id)!.map(([x, z]): Point => [p.x + drawn * (x * Math.cos(h) + z * Math.sin(h)), p.z + drawn * (z * Math.cos(h) - x * Math.sin(h))]);
  };
  /** Who is in an elf, at any of the moments: `who in whom`, with the first moment of each. */
  const inAnElf = (shapeOf: (id: string, t: number) => Point[] | undefined) => {
    const met = new Map<string, number>();
    let looked = 0;
    for (const t of SAMPLES) {
      const elves = elvesAt(t);
      for (const id of ['bilbo', ...DWARVES]) {
        const shape = shapeOf(id, t);
        if (!shape) continue;
        for (const elf of elves) {
          looked++;
          const pair = `${id} in ${elf.name}`;
          if (!met.has(pair) && overlap(shape, elf.shape)) met.set(pair, t);
        }
      }
    }
    expect(looked).toBeGreaterThan(10000);
    return [...met].map(([pair, t]) => `${pair} at ${t}`);
  };

  it('the dwarves and Bilbo go round the butler and the captain asleep at their table, and round every other elf', () => {
    expect(inAnElf(walkerShape)).toEqual([]);
  });

  it('no barrel, standing or rolling, is in an elf', () => {
    expect(inAnElf(barrelShape)).toEqual([]);
  });

  it('the dwarves and Bilbo are in nobody, and in no barrel, as they are drawn', () => {
    const met = new Map<string, number>();
    for (const t of SAMPLES) {
      const all = ['bilbo', ...DWARVES].flatMap((id) => { const shape = walkerShape(id, t) ?? barrelShape(id, t); return shape ? [{ id, shape, p: at(id, t) }] : []; });
      all.forEach((a, i) => all.slice(i + 1).forEach((b) => {
        if (isBarrel(a.id, t) && isBarrel(b.id, t)) return;                     // (the barrels' own tests)
        const pair = `${a.id} and ${b.id}`;
        if (apart(a.p, b.p) < 1.2 && !met.has(pair) && overlap(a.shape, b.shape)) met.set(pair, t);
      }));
    }
    expect([...met].map(([pair, t]) => `${pair} at ${t}`)).toEqual([]);
  });

  it('no elf is in another', () => {
    const met = new Set<string>();
    for (const t of SAMPLES) {
      const elves = elvesAt(t);
      elves.forEach((a, i) => elves.slice(i + 1).forEach((b) => { if (overlap(a.shape, b.shape)) met.add(`${a.name} and ${b.name}`); }));
    }
    expect([...met]).toEqual([]);
  });
});

describe('where they stand', () => {
  it('no barrel on the cellar floor is in its south wall', () => {
    // The curb on the camera's side (elvenking.py, the cellar's south edge): its face, on the packed kit.
    const FACE = 3.05;
    const wrong = new Set<string>();
    for (const t of SAMPLES) for (const id of DWARVES) {
      const shape = barrelShape(id, t);
      if (shape && at(id, t).x < 2.95 && !onWater(id, t) && Math.max(...shape.map(([, z]) => z)) > FACE + 0.01) wrong.add(id);
    }
    expect([...wrong]).toEqual([]);
  });

  it('nobody on foot is in the rock or on the water, and nobody afloat is on dry floor', () => {
    const wrong = new Set<string>();
    for (const t of SAMPLES.filter((_, i) => i % 4 === 0)) {
      for (const tr of scene.tracks) {
        const p = samplePose(tr, t);
        if (!onTile(p)) continue;
        const worn = modelAt(tr, t);
        if (worn === BARREL) {
          if (p.moving && p.action === 'sit') continue;                                // carried over the drop
          const afloat = p.y < 0.1 && p.action !== 'idle';          // upright, it stands on the floor; on its side at y 0 it floats
          if (afloat && !(terrainAt(p.x, p.z) < WET)) wrong.add(`${tr.characterId} afloat on dry ground at ${t} (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
          if (!afloat && !walkable(p.x, p.z)) wrong.add(`${tr.characterId} barrel in the rock at ${t} (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
        } else if (worn === ASTRIDE) {
          if (!(terrainAt(p.x, p.z) < WET) && !p.moving) wrong.add(`bilbo astride on dry ground at ${t} (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
        } else if (!walkable(p.x, p.z)) {
          wrong.add(`${tr.characterId} on foot at ${t} (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) is on ${terrainAt(p.x, p.z).toFixed(2)}`);
        }
      }
      for (const [i, a] of (scene.armies ?? []).entries()) {
        const p = elfPose(a, t);
        // (coming in from beyond the tile's edge, where there is no ground to ask)
        if (onTile(p) && Math.max(Math.abs(p.x), Math.abs(p.z)) < 6.9 && !walkable(p.x, p.z)) wrong.add(`elf ${i} at ${t} (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) is on ${terrainAt(p.x, p.z).toFixed(2)}`);
      }
    }
    expect([...wrong].slice(0, 12)).toEqual([]);
  });

  it('the waiting places are clear of the cellar lamps (the review of #275: a lantern over Bombur) and of the table', () => {
    const lanterns = [[0.0 - 0.45, 3.0], [5.6 - 0.45, 1.0]];
    for (const id of DWARVES) {
      const p = at(id, passage('last') + 0.03);
      for (const [x, z] of lanterns) expect(apart(p, { x, z }), `${id} under a lantern`).toBeGreaterThan(0.9);
      expect(apart(p, { x: -1.05, z: 2.35 }), `${id} at the table`).toBeGreaterThan(1.3);
    }
  });
});

describe('the shot', () => {
  /** Bilbo and every dwarf who is out of his cell, as the camera has to hold them. */
  const story = (t: number) => ['bilbo', ...DWARVES.filter((id) => {
    const p = at(id, t), q = at(id, 0);
    return p.moving || apart(p, q) > 0.3 || p.action !== 'idle' || p.z > -1.5;
  })];
  const moments = [0, 0.02, 0.06, 0.1, passage('wine'), 0.17, 0.22, 0.26, 0.3, passage('barrels'), 0.4, 0.45, 0.5, passage('last'), 0.55, 0.6, 0.65, 0.7, passage('river'), 0.74, 0.78, 0.82, passage('raft'), 0.9, 0.96, 1];

  it.each(moments)('the figures the story is about are in frame on a monitor at t = %f', (t) => {
    expectInFrame(scene, t, story(t));
  });

  it.each(moments)('and whole on a phone at t = %f', (t) => {
    expectOnPhone(scene, t, story(t));
  });

  it.each(moments)('and above the caption and the controls on a 1280 × 800 monitor at t = %f', (t) => {
    const shot = framingAt(scene.camera, t)!;
    for (const id of story(t)) {
      const p = at(id, t);
      expect(onScreen(shot, p.x, p.z, 1280 / 800, 0.3, { top: 0.1, bottom: 0.3 }), `${id} at (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) is clear of the caption`).toBe(true);
    }
  });

  it('the elves who tip the barrels and take the raft in tow are in the shot while they work', () => {
    const [, , tipA, tipB, bankA, bankB] = scene.armies!;
    const shot = (t: number) => framingAt(scene.camera, t)!;
    // from the first barrel through the trapdoor to the last
    const drops = TIPPED.map((id) => first((t) => isBarrel(id, t) && at(id, t).x >= 3.1 && at(id, t).y < 0.2));
    const [open, shut] = [Math.min(...drops), Math.max(...drops)];
    for (const [elf, from, to] of [[tipA, open, shut], [tipB, open, shut], [bankA, 0.87, 0.95], [bankB, 0.87, 0.95]] as const) {
      for (let t = from; t <= to + 1e-9; t += 0.02) {
        const p = elfPose(elf, t);
        expect(inFrame(shot(t), p.x, p.z, 0.3), `an elf at (${p.x.toFixed(1)}, ${p.z.toFixed(1)}), t = ${t.toFixed(2)}`).toBe(true);
        expect(onScreen(shot(t), p.x, p.z, PHONE_ASPECT, 0.3, PHONE_CHROME), `an elf at (${p.x.toFixed(1)}, ${p.z.toFixed(1)}), t = ${t.toFixed(2)}, on a phone`).toBe(true);
      }
    }
  });

  it('can be read muted, on the staging\'s duration, in both languages', () => expectReadable(scene));

  it('nobody stands in anybody or runs through one', () => expectNoCrowding(scene));
});
