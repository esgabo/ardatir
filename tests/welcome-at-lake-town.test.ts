// "A Welcome at Lake-town" (#295), read as the site reads it: who is where at each passage (the
// scene's order, docs/ART.md "Lessons from the Unexpected Party"), that Bilbo lets the thirteen out of
// their barrels one at a time, that the guard of the bridge leads Thorin in by the hall's door before
// the others are fetched, that the townsfolk come in from the side streets to sing and Thorin steps
// among them, that all fourteen are at table as the feast starts, Thorin in the Master's chair, in a
// firelight they can be seen by, and file out to the boats after the Master; that nobody, named
// or in a crowd, walks through the kit, over a bench, on the water or through another; and that the
// shot holds them on a monitor and on a phone. Pure samplers on the real staging and the packed kit.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { EventDetail } from '../src/data/types.ts';
import { createArmies } from '../src/scene/armies.ts';
import { groundHeight } from '../src/scene/diorama.ts';
import { framingAt, onScreen, PHONE_ASPECT, PHONE_CHROME } from '../src/scene/framing.ts';
import { gradeFor, graded } from '../src/scene/grade.ts';
import { lightAt, type Light } from '../src/scene/lighting.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { parseModel } from '../src/scene/models.ts';
import { revealAt } from '../src/scene/reveal.ts';
import { FIGURE_HEIGHT } from '../src/scene/seats.ts';
import { modelAt, onTile, poseHeight, samplePose } from '../src/timeline.ts';
import { expectInFrame, expectNoCrowding, expectOnPhone, expectReadable, expectSeated } from './helpers/scene.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'welcome-at-lake-town') as EventDetail;
const scaleOf = (id: string) => built.index.characters.find((c) => c.id === id)!.scale ?? 1;

const track = (id: string) => scene.tracks.find((t) => t.characterId === id)!;
const at = (id: string, t: number) => samplePose(track(id), t);
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const SECONDS = scene.durationSeconds;
const sec = (s: number) => s / SECONDS;
const SAMPLES = Array.from({ length: 4001 }, (_, i) => i / 4000);
const COARSE = SAMPLES.filter((_, i) => i % 4 === 0);
const first = (is: (t: number) => boolean, from = 0) => SAMPLES.find((t) => t >= from && is(t)) ?? NaN;
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

const DWARVES = ['thorin', 'balin', 'dwalin', 'fili', 'kili', 'dori', 'nori', 'ori', 'oin', 'gloin', 'bifur', 'bofur', 'bombur'];
const FOUR = ['thorin', 'fili', 'kili', 'bilbo'];
const TEN = DWARVES.filter((d) => !FOUR.includes(d));
const COMPANY = [...DWARVES, 'bilbo'];
const BARREL = 'data/models/props/barrel/barrel.glb';
const isBarrel = (id: string, t: number) => modelAt(track(id), t) === BARREL;

// scripts/models/blender/lake_town.py: hall(), the Master's hall.
const HALL = { x0: 1.2, x1: 6.6, z0: 1.45, z1: 5.6 };
const DOOR = { x0: 1.45, x1: 2.55 };
/** The seat of the Master's chair. */
const CHAIR = new THREE.Box3(new THREE.Vector3(4.44, 0.4, 1.5), new THREE.Vector3(5.26, 1.56, 2.04));
/** The stool at the high table's east end, the Master's once the chair is given up. */
const STOOL = new THREE.Box3(new THREE.Vector3(5.64, 0.4, 2.09), new THREE.Vector3(5.96, 0.82, 2.41));
const inChair = (p: { x: number; z: number }) => Math.abs(p.x - 4.85) < 0.15 && p.z > 1.65 && p.z < 1.95;
/** The high table, under the north wall: whoever sits this near it sits at it. */
const atHighTable = (p: { x: number; z: number }) => p.x > 2.6 && p.x < 5.9 && p.z < 2.4;
/** The market south of the pool, between the town's west end and the eastern houses. */
const inMarket = (p: { x: number; z: number }) => p.x > -0.7 && p.x < 5.7 && p.z > -2.05 && p.z < 1.15;
const BENCHES = [2.65, 3.55, 4.75, 5.65].map((x) => ({ x0: x - 0.12, x1: x + 0.12, z0: 2.9, z1: 5.45 }));
/** Where the boats are moored, at the town's west end. */
const QUAY = { x: -1.35, z: -1.25 };
const inHall = (p: { x: number; z: number }) => p.x > HALL.x0 && p.x < HALL.x1 && p.z > HALL.z0 + 0.06 && p.z < HALL.z1;

const sitting = (id: string, t: number) => at(id, t).action === 'sit' && !at(id, t).moving;
const onBench = (id: string, t: number) => sitting(id, t) && inHall(at(id, t));

// The first two armies are the guards of the bridge; the rest are the townsfolk, one figure each.
const guards = scene.armies!.slice(0, 2);
const town = scene.armies!.slice(2);
/** How much bigger than one figure of a crowd an army's figures are drawn (src/scene/armies.ts). */
const bigness = (a: (typeof guards)[number]) => (a.size === 'one' ? 2.4 : 1) * (a.scale ?? 1);
const townsman = (a: (typeof guards)[number], t: number) => samplePose({ characterId: 'townsman', keyframes: a.keyframes as never }, t);

interface Face { of: string; triangle: THREE.Triangle; box: THREE.Box3 }
let tile: THREE.Group;
/** Every face of the kit a figure could walk into: not the ground it walks on, nor what is gone or lifted. */
let faces: Face[] = [];

beforeAll(async () => {
  const bytes = fs.readFileSync(path.join(root, 'assets/kits/lake-town/lake-town.glb'));
  tile = new THREE.Group();
  tile.add((await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene);
  tile.updateMatrixWorld(true);
  const skip = /^(terrain|walk|sink-camp|sink-shelters|burn-camp|burn-hearth|cover-roof|flames-|fx-)/;
  const gather = (o: THREE.Object3D) => {
    if (skip.test(o.name)) return;
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      const of = (mesh.material as THREE.Material).name;
      // Reeds and tufts are walked among.
      if (!/^(leaf|flower|bracken|clover|moss)/.test(of)) {
        const position = mesh.geometry.getAttribute('position'), index = mesh.geometry.index;
        const n = (index ? index.count : position.count) / 3;
        for (let i = 0; i < n; i++) {
          const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(3 * i + k) : 3 * i + k).applyMatrix4(mesh.matrixWorld));
          faces.push({ of: of || mesh.name, triangle: new THREE.Triangle(a, b, c), box: new THREE.Box3().setFromPoints([a, b, c]) });
        }
      }
    }
    o.children.forEach(gather);
  };
  gather(tile);
});

/** The first face of the kit inside a box half `half` wide, from `low` to `high` above `feet`. */
function crossing(x: number, z: number, feet: number, half: number, low: number, high: number, own?: THREE.Box3): Face | undefined {
  const box = new THREE.Box3(new THREE.Vector3(x - half, feet + low, z - half), new THREE.Vector3(x + half, feet + high, z + half));
  return faces.find((f) => !own?.containsBox(f.box) && box.intersectsBox(f.box) && box.intersectsTriangle(f.triangle));
}
const ground = (x: number, z: number) => groundHeight(tile, x, z);
const height = (id: string) => FIGURE_HEIGHT * scaleOf(id);
const where = (id: string, t: number, p: { x: number; z: number }) => `${id} at t = ${t.toFixed(4)} (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`;

/** Where every figure of every army stands at t, as the stage draws them. */
function crowdsAt(t: number): { army: number; x: number; y: number; z: number; radius: number }[] {
  const seed = [...scene.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 97;
  const factions = new Map(built.index.factions.map((f) => [f.id, f]));
  armiesMade ??= createArmies(scene.armies!, factions, tile, seed, { banners: false });
  armiesMade.update(t, 0);
  const out: { army: number; x: number; y: number; z: number; radius: number }[] = [];
  // An army's meshes come in order: bodies first, then heads (and spears, if it bears them).
  const meshes = armiesMade.group.children as THREE.InstancedMesh[];
  let m = 0;
  const matrix = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3();
  scene.armies!.forEach((a, n) => {
    const body = meshes[m];
    m += a.unarmed ? 2 : 3;
    for (let k = 0; k < body.count; k++) {
      body.getMatrixAt(k, matrix);
      matrix.decompose(p, new THREE.Quaternion(), s);
      // A man's girth, at the widest (a guest's shoulders), at the figure's size.
      if (s.x > 0) out.push({ army: n, x: p.x, y: p.y, z: p.z, radius: 0.09 * (a.unarmed ? 1.82 : 1.1) * s.x });
    }
  });
  return out;
}
let armiesMade: ReturnType<typeof createArmies> | undefined;

describe('the order of the scene', () => {
  it('barrels: the thirteen are barrels, upright on the shingle, and Bilbo is not', () => {
    for (const id of DWARVES) {
      const p = at(id, 0);
      expect(isBarrel(id, 0), id).toBe(true);
      expect(p.action, `${id} stands upright`).toBe('idle');
      expect(p.x, `${id} on the shingle`).toBeLessThan(-3.6);
    }
    expect(isBarrel('bilbo', 0)).toBe(false);
    expect(guards.map((a) => a.size)).toEqual(['one', 'one']);
    expect(town.length).toBeGreaterThanOrEqual(10);
  });

  it('barrels: Thorin is let out first, then the two young ones (ch. 10)', () => {
    const order = [...DWARVES].sort((a, b) => first((t) => !isBarrel(a, t)) - first((t) => !isBarrel(b, t)));
    expect(order.slice(0, 3)).toEqual(['thorin', 'fili', 'kili']);
  });

  it('barrels: Bilbo breaks them open one at a time, standing by each, a crack as it goes, and each dwarf crawls out and sits', () => {
    const opened = DWARVES.map((id) => ({ id, t: first((t) => !isBarrel(id, t)) }));
    for (const { id, t } of opened) {
      expect(t, `${id} is let out in the passage`).toBeLessThan(passage('town'));
      expect(apart(at('bilbo', t), at(id, t)), `Bilbo is at ${id}'s barrel`).toBeLessThan(0.8);
      expect(at('bilbo', t).moving, `Bilbo stands as ${id}'s barrel opens`).toBe(false);
      expect(scene.sound!.some((c) => c.cue === 'crack' && Math.abs(c.t - t) < sec(0.05)), `${id}'s barrel cracks`).toBe(true);
      const after = at(id, t + sec(1.5));
      expect(after.action, `${id} sits, stiff and cross`).toBe('sit');
      for (const s of SAMPLES.filter((s) => s > t)) expect(isBarrel(id, s), `${id} stays out at ${s}`).toBe(false);
    }
    const order = [...opened].sort((a, b) => a.t - b.t).map((o) => o.t);
    for (let i = 1; i < order.length; i++) expect((order[i] - order[i - 1]) * SECONDS, 'one at a time').toBeGreaterThan(0.5);
    expect(scene.sound!.filter((c) => c.cue === 'crack')).toHaveLength(13);
    // the camp of After the Fire is not there yet
    for (const t of COARSE) expect([kitAt(scene.kit, t).get('sink-camp'), kitAt(scene.kit, t).get('sink-shelters')]).toEqual([1, 1]);
  });

  it('town: the four get up and go to the guard-house; the ten still sit on the shingle', () => {
    for (const id of FOUR) expect(at(id, passage('king') + sec(0.1)).x, `${id} is at the guard-house`).toBeGreaterThan(-5.6);
    expect(apart(at('thorin', passage('king') + sec(0.1)), { x: -3.95, z: 0.35 })).toBeLessThan(0.3);
    for (const id of TEN) {
      const p = at(id, passage('king'));
      expect(p.action, `${id} rests`).toBe('sit');
      expect(p.x).toBeLessThan(-3.6);
    }
  });

  it('king: the guard of the bridge stands on it and Thorin names himself to them, before anyone crosses', () => {
    const lead = guards[0];
    const guardAt = (t: number) => samplePose({ characterId: 'guard', keyframes: lead.keyframes as never }, t);
    const talk = first((t) => at('thorin', t).action === 'talk');
    expect(talk).toBeGreaterThanOrEqual(passage('king'));
    expect(talk).toBeLessThan(passage('king') + sec(1.5));
    const g = guardAt(talk);
    expect(g.z, 'on the bridge').toBeGreaterThan(-0.15);
    expect(g.z).toBeLessThan(0.75);
    expect(g.x, 'on the bridge').toBeGreaterThan(-3.4);
    expect(apart(at('thorin', talk), g)).toBeLessThan(1.3);
    expect(at('thorin', talk).thought?.en).toMatch(/King under the Mountain/);
    // the guard leads: at every point of the bridge they are ahead of Thorin
    for (const x of [-2.5, -1.5, -0.7]) {
      const guardThere = first((t) => guardAt(t).x >= x, talk);
      const thorinThere = first((t) => at('thorin', t).x >= x, talk);
      expect(guardThere, `the guard is past x ${x} first`).toBeLessThan(thorinThere);
    }
  });

  it('king: the roof comes off before anyone is in the hall, and Thorin stands before the Master as the passage ends', () => {
    const inside = first((t) => scene.tracks.some((tr) => tr.characterId !== 'the-master' && inHall(samplePose(tr, t))));
    expect(revealAt(scene.reveal, inside).roof, 'lifted before anyone enters').toBe(1);
    for (const t of SAMPLES.filter((t) => t >= inside)) expect(revealAt(scene.reveal, t).roof, `off at ${t}`).toBe(1);
    const before = first((t) => at('thorin', t).action === 'talk' && inHall(at('thorin', t)));
    expect(before, 'Thorin speaks in the hall').toBeLessThan(passage('songs') + sec(0.5));
    expect(apart(at('thorin', before), at('the-master', before))).toBeLessThan(1.8);
    expect(sitting('the-master', before), 'the Master hears him from his chair').toBe(true);
    // Fíli and Kíli wait in the hall
    for (const id of ['fili', 'kili']) expect(inHall(at(id, passage('songs') + sec(0.5))), id).toBe(true);
  });

  it('songs: the townsfolk come in from the side streets once the news is out, to sing', () => {
    const songs = passage('songs'), there = songs + sec(4);
    for (const [n, a] of town.entries()) {
      for (const t of SAMPLES.filter((t) => t <= passage('king'))) expect(inMarket(townsman(a, t)), `townsperson ${n} is in the market at ${t}, before the news`).toBe(false);
      expect(apart(townsman(a, passage('king')), townsman(a, there)), `townsperson ${n} walks in`).toBeGreaterThan(1.5);
      expect(inMarket(townsman(a, there)), `townsperson ${n} is in the market for the songs`).toBe(true);
    }
    // not all at once: they come in as the news spreads
    const comes = town.map((a) => first((t) => inMarket(townsman(a, t))));
    expect((Math.max(...comes) - Math.min(...comes)) * SECONDS).toBeGreaterThan(2.5);
  });

  it('feast to morning: the market empties again', () => {
    for (const t of SAMPLES.filter((t) => t >= passage('master'))) {
      for (const [n, a] of town.entries()) expect(inMarket(townsman(a, t)), `townsperson ${n} at ${t}`).toBe(false);
    }
  });

  it('songs: Thorin steps out among them and back', () => {
    const songs = passage('songs'), feast = passage('feast');
    const out = first((t) => !inHall(at('thorin', t)) && at('thorin', t).z < 0.6, songs);
    expect(out).toBeLessThan(songs + sec(4));
    const t = first((t) => !at('thorin', t).moving, out);
    const near = town.map((a) => townsman(a, t)).filter((p) => apart(p, at('thorin', t)) < 2.2);
    expect(near.some((p) => p.x < at('thorin', t).x), 'townsfolk to their left').toBe(true);
    expect(near.some((p) => p.x > at('thorin', t).x), 'and to their right').toBe(true);
    expect(first((s) => inHall(at('thorin', s)), t), 'and back in before the feast').toBeLessThan(feast);
  });

  it('the townsfolk are the size of the guards, who are their own people', () => {
    for (const a of [...town, guards[1]]) expect(bigness(a)).toBeCloseTo(bigness(guards[0]), 1);
  });

  it('king: the second guard walks to the shingle and fetches the ten', () => {
    const guardAt = (t: number) => townsman(guards[1], t);
    const rises = Math.min(...TEN.map((id) => first((t) => at(id, t).action !== 'sit', passage('town'))));
    expect(rises).toBeGreaterThan(passage('king'));
    expect(apart(guardAt(rises), guardAt(passage('king'))), 'the guard has walked over').toBeGreaterThan(1.5);
    expect(Math.min(...TEN.map((id) => apart(guardAt(rises), at(id, rises)))), 'and is among them as the first gets up').toBeLessThan(1.2);
  });

  it('songs: the ten walk up from the shore, over the bridge and through the singing, in by the door', () => {
    for (const id of TEN) {
      const left = first((t) => apart(at(id, t), at(id, 0)) > 0.2);
      const overBridge = first((t) => at(id, t).x > -2 && Math.abs(at(id, t).z - 0.35) < 0.3);
      const enters = first((t) => inHall(at(id, t)));
      expect(left, `${id} stays put until Thorin has named himself`).toBeGreaterThan(first((t) => at('thorin', t).action === 'talk') + sec(1.5));
      expect(overBridge).toBeGreaterThan(left);
      expect(enters, `${id} comes in during the songs`).toBeGreaterThan(passage('songs'));
      expect(enters).toBeLessThan(passage('feast'));
      expect(enters, `${id} comes in after Thorin`).toBeGreaterThan(first((t) => inHall(at('thorin', t))));
    }
  });

  it('feast: all fourteen are seated as the passage starts, and stay until the Master rises', () => {
    for (const t of SAMPLES.filter((t) => t >= passage('feast') && t < passage('master'))) {
      for (const id of COMPANY) expect(onBench(id, t), where(id, t, at(id, t))).toBe(true);
      expect(sitting('the-master', t), where('the-master', t, at('the-master', t))).toBe(true);
    }
    expect(kitAt(scene.kit, passage('feast') + sec(2)).get('burn-hearth')).toBeGreaterThan(0);
  });

  it('feast: Thorin has the Master’s own chair, with Fíli, Kíli, Bilbo and the Master beside them at the high table', () => {
    for (const t of SAMPLES.filter((t) => t >= passage('feast') && t < passage('master'))) {
      expect(inChair(at('thorin', t)), where('thorin', t, at('thorin', t))).toBe(true);
      expect(inChair(at('the-master', t))).toBe(false);
      for (const id of ['thorin', 'fili', 'kili', 'bilbo', 'the-master']) expect(atHighTable(at(id, t)), where(id, t, at(id, t))).toBe(true);
      for (const id of TEN) expect(atHighTable(at(id, t)), where(id, t, at(id, t))).toBe(false);
    }
    // the chair is the Master's until they give it up
    expect(inChair(at('the-master', passage('songs'))), 'the Master has it as the songs begin').toBe(true);
    const leaves = first((t) => !inChair(at('the-master', t)));
    expect(leaves).toBeLessThan(first((t) => inChair(at('thorin', t))));
  });

  it('feast: an evening by firelight, but every figure can be seen', () => {
    // What reaches a figure (tests/lookBatch1.test.ts); #420 took the caves to 0.69 from 0.42.
    const lum = (c: string) => {
      const n = parseInt(c.slice(1), 16);
      const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const onFigure = (l: Light) => l.hemiIntensity * lum(l.sky) + l.fillIntensity * lum(l.fill) + 0.5 * l.sunIntensity * lum(l.sun);
    const red = (c: string) => parseInt(c.slice(1, 3), 16), blue = (c: string) => parseInt(c.slice(5, 7), 16);
    for (const t of SAMPLES.filter((t) => t >= passage('feast') + sec(1.5) && t < passage('master') - sec(1.5))) {
      const l = graded(lightAt(scene.light, t), gradeFor(scene.place));
      expect(onFigure(l), `t ${t}`).toBeGreaterThan(0.72);
      expect(onFigure(l), `t ${t} is an evening`).toBeLessThan(1.2);
      expect(l.sunIntensity, 'no sun').toBe(0);
      expect(l.hearth).toBe(1);
      expect(red(l.fill), 'warm').toBeGreaterThan(blue(l.fill));
    }
  });

  it('feast: nothing of the hall stands between the camera and anyone at table', () => {
    const t = 0.8;
    const toCamera = new THREE.Vector3(1, 1, 1).normalize();
    const hidden: string[] = [];
    for (const id of [...COMPANY, 'the-master']) {
      const p = at(id, t), feet = poseHeight(p, ground);
      // the head and the shoulders
      const blocked = [0.55, 0.72].filter((h) => {
        const ray = new THREE.Ray(new THREE.Vector3(p.x, feet + h * height(id), p.z), toCamera);
        return faces.some((f) => ray.intersectTriangle(f.triangle.a, f.triangle.b, f.triangle.c, false, new THREE.Vector3()) !== null);
      });
      if (blocked.length) hidden.push(where(id, t, p));
    }
    expect(hidden).toEqual([]);
  });

  it('master: they stand apart from the table, then go first to the boats, and the company files out after them', () => {
    const master = passage('master');
    const rises = first((t) => at('the-master', t).moving, master);
    expect(rises - master).toBeLessThan(sec(1));
    const stands = first((t) => !at('the-master', t).moving, rises);
    for (const id of COMPANY) expect(apart(at('the-master', stands), at(id, stands)), `apart from ${id}`).toBeGreaterThan(1);
    expect(at('the-master', stands + sec(0.5)).thought?.en).toMatch(/see them on their way/);
    const door = (id: string) => first((t) => at(id, t).z < HALL.z0 + 0.06 && at(id, t).x < DOOR.x1 + 0.3, master);
    const masterOut = door('the-master');
    for (const id of COMPANY) {
      const out = door(id);
      if (Number.isFinite(out)) expect(out, `${id} goes out after the Master`).toBeGreaterThan(masterOut);
    }
    // Thorin leads the company, and reaches the boats while the Master waits there
    expect(Math.min(...DWARVES.map(door).filter(Number.isFinite))).toBe(door('thorin'));
    const arrives = first((t) => apart(at('thorin', t), QUAY) < 0.2, master);
    expect(arrives).toBeLessThan(1);
    expect(apart(at('the-master', arrives), QUAY)).toBeLessThan(1.6);
    expect(at('the-master', arrives).moving).toBe(false);
  });

  it('master: the company is still on its way as the words end, nobody left standing in the hall', () => {
    const t = 1 - sec(0.6);
    for (const id of COMPANY) {
      const p = at(id, t);
      expect(p.moving || (!inHall(p) && apart(p, QUAY) < 2.4), `${where(id, t, p)} has stopped short`).toBe(true);
    }
  });

  it('the phone comes a quarter closer or more where the company is the subject', () => {
    for (const [t, before] of [[0, 5.4], [0.05, 5.4], [0.2, 5.4], [passage('feast') + sec(4.5), 4.6], [0.75, 4.6], [0.8, 4.6]]) {
      expect(framingAt(scene.camera, t)!.portrait! / before, `t ${t}`).toBeLessThanOrEqual(0.75);
    }
  });

  it('thoughts come after what they answer', () => {
    const when = (id: string, re: RegExp) => first((t) => re.test(at(id, t).thought?.en ?? ''));
    expect(when('bombur', /Hot food/)).toBeGreaterThanOrEqual(first((t) => onBench('bombur', t)));
    expect(when('bilbo', /full plate/)).toBeGreaterThanOrEqual(first((t) => onBench('bilbo', t)));
    expect(when('the-master', /strangers/)).toBeGreaterThan(first((t) => at('thorin', t).action === 'talk' && inHall(at('thorin', t))));
    expect(when('bofur', /bruised/)).toBeGreaterThan(first((t) => !isBarrel('bofur', t)));
    expect(when('fili', /cheering/)).toBeGreaterThan(passage('songs'));
    expect(when('thorin', /Time to be a king/)).toBeGreaterThan(passage('town'));
  });

  it('can be read muted, and seats everyone on their seat with a look', () => {
    expectReadable(scene);
    expectSeated(scene, COMPANY.filter((id) => id !== 'thorin'), passage('feast'), passage('master'), { body: 'dwarf', height: 0.3 });
    expectSeated(scene, ['thorin'], passage('feast'), passage('master'), { body: 'dwarf', height: 0.545 });
    expectSeated(scene, ['the-master'], 0, passage('songs'), { body: 'tallfolk', height: 0.545 });
    expectSeated(scene, ['the-master'], passage('feast'), passage('master'), { body: 'tallfolk', height: 0.3 });
    expectSeated(scene, DWARVES, sec(14), passage('town') + sec(2), { body: 'dwarf', height: 0 });
  });
});

describe('where they stand', () => {
  it('the hall is entered by its open door and by nothing else', () => {
    for (let x = DOOR.x0 + 0.2; x <= DOOR.x1 - 0.2 + 1e-9; x += 0.05) {
      for (const h of [0.2, 0.7, 1.2]) {
        const found = faces.find((f) => new THREE.Box3(new THREE.Vector3(x - 0.01, 0.5 + h, 1.1), new THREE.Vector3(x + 0.01, 0.5 + h + 0.02, 1.9)).intersectsTriangle(f.triangle));
        expect(found, `the doorway at x ${x.toFixed(2)}, ${h} up, is open (${found?.of})`).toBeUndefined();
      }
    }
    for (const tr of scene.tracks) {
      let was = inHall(samplePose(tr, 0));
      for (const t of SAMPLES) {
        const p = samplePose(tr, t), now = inHall(p);
        if (now !== was) expect(p.x > DOOR.x0 && p.x < DOOR.x1 && p.z < HALL.z0 + 0.2, `${where(tr.characterId, t, p)} goes in or out by the door`).toBe(true);
        was = now;
      }
    }
  });

  it('nobody on foot is on the water', () => {
    const wrong = new Set<string>();
    for (const t of COARSE) for (const tr of scene.tracks) {
      const p = samplePose(tr, t);
      if (onTile(p) && !(ground(p.x, p.z) > 0.05)) wrong.add(where(tr.characterId, t, p));
    }
    expect([...wrong].slice(0, 8)).toEqual([]);
  });

  it('nobody walks into a wall, a table, a post or a barrel', () => {
    const wrong = new Map<string, string>();
    for (const t of COARSE) for (const tr of scene.tracks) {
      const p = samplePose(tr, t);
      if (!p.moving) continue;
      // The Master slides out of their own chair, through its seat, and Thorin slides into it; the Master
      // then sits down onto the stool at the table's end.
      const own = tr.characterId === 'thorin' ? CHAIR : tr.characterId === 'the-master' ? (p.x > 5.5 ? STOOL : CHAIR) : undefined;
      const found = crossing(p.x, p.z, poseHeight(p, ground), 0.13 * height(tr.characterId), 0.34, 0.65 * height(tr.characterId), own);
      if (found && !wrong.has(`${tr.characterId}/${found.of}`)) wrong.set(`${tr.characterId}/${found.of}`, `${where(tr.characterId, t, p)} into ${found.of}`);
    }
    expect([...wrong.values()]).toEqual([]);
  });

  it('nobody walks over a bench but onto their own seat', () => {
    const wrong = new Set<string>();
    for (const tr of scene.tracks) {
      for (const t of COARSE) {
        const p = samplePose(tr, t);
        if (!p.moving) continue;
        const bench = BENCHES.find((b) => p.x > b.x0 - 0.08 && p.x < b.x1 + 0.08 && p.z > b.z0 && p.z < b.z1);
        if (!bench) continue;
        const i = tr.keyframes.findIndex((k) => k.t > t);
        const own = [tr.keyframes[i - 1], tr.keyframes[i]].some((k) => k.action === 'sit' && k.x > bench.x0 && k.x < bench.x1 && Math.abs(k.z - p.z) < 0.05);
        if (!own) wrong.add(where(tr.characterId, t, p));
      }
    }
    expect([...wrong].slice(0, 8)).toEqual([]);
  });

  it('the crowds and the guards stand on the deck or the shore, clear of the kit, of each other and of the company', () => {
    const wrong = new Map<string, string>();
    for (const t of SAMPLES.filter((_, i) => i % 16 === 0)) {
      const figures = crowdsAt(t);
      // the two guards always; the townsfolk once they are on the tile
      expect(figures.length).toBeGreaterThanOrEqual(t > passage('songs') + sec(4) && t < passage('feast') - sec(1) ? 12 : 2);
      for (const [n, f] of figures.entries()) {
        const at = `army ${f.army} at t = ${t.toFixed(3)} (${f.x.toFixed(2)}, ${f.z.toFixed(2)})`;
        if (!(ground(f.x, f.z) > 0.05)) wrong.set(`water ${f.army}`, `${at} is on the water`);
        const kit = crossing(f.x, f.z, f.y, f.radius * 0.8, 0.2, 0.6);
        if (kit) wrong.set(`kit ${f.army} ${kit.of}`, `${at} is in ${kit.of}`);
        for (const tr of scene.tracks) {
          const p = samplePose(tr, t);
          if (apart(p, f) < f.radius + 0.22 * scaleOf(tr.characterId) * 0.8) wrong.set(`${f.army} ${tr.characterId}`, `${at} is in ${tr.characterId}`);
        }
        for (const g of figures.slice(n + 1)) {
          if (apart(f, g) < f.radius + g.radius) wrong.set(`${f.army}/${g.army}`, `${at} is in army ${g.army}`);
        }
      }
    }
    expect([...wrong.values()]).toEqual([]);
  });

  it('nobody stands in anybody or runs through one', () => expectNoCrowding(scene));
});

describe('the shot', () => {
  /** Who the story is about at t: those the passage names, as they come into it. */
  const story = (t: number): string[] => {
    if (t < passage('town')) return [...COMPANY];
    if (t < passage('king')) return ['thorin', 'bilbo'];
    if (t < passage('songs')) return ['thorin', 'fili', 'kili'];
    if (t < passage('feast')) return ['thorin'];
    if (t < passage('master')) return [...COMPANY, 'the-master']; 
    return ['the-master', 'thorin'];
  };
  const moments = [0, 0.05, 0.1, 0.15, 0.199, passage('town'), 0.27, 0.33, passage('king'), 0.4, 0.43, 0.46, 0.49, 0.52,
    passage('songs'), 0.57, 0.6, 0.64, passage('feast'), passage('feast') + sec(4.5), 0.75, 0.8, passage('master'), 0.85, 0.88, 0.92, 0.96, 1];

  it.each(moments)('holds the story on a monitor at t = %f', (t) => expectInFrame(scene, t, story(t)));
  it.each(moments)('and whole on a phone at t = %f', (t) => expectOnPhone(scene, t, story(t)));
  it.each(moments)('and above the caption on a 1280 × 800 monitor at t = %f', (t) => {
    const shot = framingAt(scene.camera, t)!;
    for (const id of story(t)) {
      const p = at(id, t);
      expect(onScreen(shot, p.x, p.z, 1280 / 800, 0.3, { top: 0.1, bottom: 0.3 }), where(id, t, p)).toBe(true);
    }
  });

  it('brings the townsfolk into the shot while they sing', () => {
    const t = passage('songs') + sec(4);
    const shot = framingAt(scene.camera, t)!;
    const singing = crowdsAt(t).filter((f) => town.includes(scene.armies![f.army]));
    const seen = singing.filter((f) => onScreen(shot, f.x, f.z, 1280 / 800, 0, { top: 0.1, bottom: 0.3 }));
    expect(singing.length).toBeGreaterThanOrEqual(10);
    expect(seen.length).toBeGreaterThan(singing.length * 0.75);
    const phone = singing.filter((f) => onScreen(shot, f.x, f.z, PHONE_ASPECT, 0, PHONE_CHROME));
    expect(phone.length).toBeGreaterThan(singing.length * 0.5);
  });
});
