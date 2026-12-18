// The treasure hall under the Lonely Mountain (#278; The Hobbit ch. 12 and 13): the lower end of the
// tunnel, the hoard Smaug lies on, what Bilbo and the company take from it, the stair up toward the
// Front Gate. Read from the packed kit, which the stagings (#297, #298) will stand on.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { PHONE_ASPECT, PHONE_CHROME, framingAt, inFrame, onScreen } from '../src/scene/framing.ts';
import { groundHeight } from '../src/scene/diorama.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { parseModel } from '../src/scene/models.ts';
import { loadCharacter, posedBy } from './helpers/model.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const KIT = 'assets/kits/erebor/treasure-hall.glb';
const SET = 'data/models/kits/erebor/treasure-hall.glb';

// The tile's own numbers (scripts/models/blender/erebor_hall.py, docs/MODELS.md).
const NEST = { x: -1.6, z: 0.2 };                   // where Smaug lies, on the mound's flat top
const NEST_LOOK = { x: 1.4, z: 3.2 };               // facing south-east, to the camera
const NEST_Y = 0.45;
const MOUTH = { x: 3.6, z: -3.6 };                  // the foot of the tunnel, where Bilbo stands
const STONE = { x: 1.0, z: 3.2, top: 1.0 };         // the Arkenstone, on its own heap
const CUP = { x: 1.3, z: -1.7 };
const STAIR = { z: 4.6, foot: -4.4, head: -6.9 };
const PARTS = ['sink-cup', 'sink-arkenstone', 'sink-stonelight', 'sink-mithril', 'sink-daylight', 'burn-glow', 'burn-torches', 'sink-smoke'];
const SMAUG_SCALE = built.index.characters.find((c) => c.id === 'smaug')!.scale!;

const event = (id: string) => built.details.find((d) => d.id === id)!;
const smaugBed = loadCharacter('smaug');
let tile: THREE.Group;

beforeAll(async () => {
  const bytes = fs.readFileSync(path.join(root, KIT));
  tile = new THREE.Group();
  tile.add((await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene);
  tile.updateMatrixWorld(true);
});

const node = (name: string) => {
  const o = tile.getObjectByName(name);
  if (!o) throw new Error(`no node ${name}`);
  return o;
};
const under = (o: THREE.Object3D, name: string): boolean => o.name === name || (!!o.parent && under(o.parent, name));
const meshesUnder = (o: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  o.traverse((c) => { if ((c as THREE.Mesh).isMesh) out.push(c as THREE.Mesh); });
  return out;
};
/** What is on screen with the lid lifted and only `parts` of those a staging switches. */
const shown = (parts: readonly string[] = []) => meshesUnder(tile).filter((m) => {
  if (under(m, 'cover-hall')) return false;
  const part = PARTS.find((p) => under(m, p));
  return !part || parts.includes(part);
});
const box = (name: string) => new THREE.Box3().setFromObject(node(name), true);
const height = (x: number, z: number) => groundHeight(tile, x, z);

// The diorama looks from the south-east, about 35 degrees down (dioramaStage.ts).
const EL = (35 * Math.PI) / 180;
const TO_CAMERA = new THREE.Vector3(Math.cos(EL) / Math.SQRT2, Math.sin(EL), Math.cos(EL) / Math.SQRT2);
const inTheWay = (at: THREE.Vector3, meshes: THREE.Mesh[]) =>
  new THREE.Raycaster(at.clone().addScaledVector(TO_CAMERA, 0.05), TO_CAMERA, 0, 30).intersectObjects(meshes, false)[0];

/** Smaug's body as the site would draw it, asleep, standing or talking on the nest: points in tile units. */
async function onTheNest(clip: string) {
  const posed = posedBy(await smaugBed, clip, 0);
  const heading = Math.atan2(NEST_LOOK.x - NEST.x, NEST_LOOK.z - NEST.z);
  const units = 0.82 * SMAUG_SCALE;
  const foot = height(NEST.x, NEST.z);
  return posed.all.filter((v) => !v.bone.startsWith('flame')).map((v) => ({
    bone: v.bone,
    p: v.p.clone().multiplyScalar(units).applyAxisAngle(new THREE.Vector3(0, 1, 0), heading).add(new THREE.Vector3(NEST.x, foot, NEST.z)),
  }));
}

describe('the treasure hall kit', () => {
  it('is the set of both events and within the kit budget', () => {
    for (const id of ['bilbo-meets-smaug', 'not-at-home']) expect(event(id).set, id).toBe(SET);
    expect(fs.statSync(path.join(root, KIT)).size).toBeLessThanOrEqual(MODEL_BUDGETS.kits);
  });

  it('has the ground, the stair, the lid over the hall and a part for each thing the two scenes change', () => {
    for (const n of ['terrain', 'walk', 'cover-hall', ...PARTS]) expect(tile.getObjectByName(n), n).toBeDefined();
    for (const [mark, part] of [['fx-fire-glow', 'burn-glow'], ['fx-fire-torches', 'burn-torches'], ['fx-smoke-nose', 'sink-smoke'], ['fx-lamp-stone', 'sink-stonelight']]) {
      expect(under(node(mark), part), `${mark} under ${part}`).toBe(true);
    }
  });

  it('has a flat bed of gold under Smaug, so he lies on it and not in it, asleep or standing', async () => {
    expect(height(NEST.x, NEST.z)).toBeCloseTo(NEST_Y, 1);
    for (const clip of ['sleep', 'idle', 'talk']) {
      const sunk = (await onTheNest(clip)).filter((v) => height(v.p.x, v.p.z) - v.p.y > 0.25);
      expect(sunk.length, `${clip}: ${sunk.slice(0, 3).map((v) => `${v.bone} ${v.p.toArray().map((n) => n.toFixed(2))}`)}`).toBe(0);
    }
  });

  it('builds nothing that stands into him where he sleeps', async () => {
    const body = new THREE.Box3().setFromPoints((await onTheNest('sleep')).map((v) => v.p));
    const tall: string[] = [];
    for (const m of shown()) {
      if (under(m, 'terrain') || under(m, 'walk')) continue;
      const p = m.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const v = new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
        if (v.y > NEST_Y + 0.25 && body.containsPoint(v)) { tall.push(`${(m.material as THREE.Material).name} ${v.toArray().map((n) => n.toFixed(2))}`); break; }
      }
    }
    expect(tall).toEqual([]);
  });

  it('leaves Bilbo room at the foot of the tunnel, whatever Smaug does on the hoard', async () => {
    expect(Math.abs(height(MOUTH.x, MOUTH.z))).toBeLessThan(0.15);
    for (const clip of ['sleep', 'idle', 'talk']) {
      const near = Math.min(...(await onTheNest(clip)).map((v) => Math.hypot(v.p.x - MOUTH.x, v.p.z - MOUTH.z)));
      expect(near, clip).toBeGreaterThan(2);
    }
    // whole in front of the camera, with the lid lifted
    for (const y of [0.25, 0.75]) expect(inTheWay(new THREE.Vector3(MOUTH.x, height(MOUTH.x, MOUTH.z) + y, MOUTH.z), shown())).toBeUndefined();
  });

  it('lets the camera over its own side: the hall floor and the hoard are in sight', () => {
    const meshes = shown();
    const hidden: string[] = [];
    let looked = 0;
    for (let x = -4; x <= 3.01; x += 1) {
      for (let z = -3.5; z <= 4.01; z += 0.9) {
        looked++;
        const hit = inTheWay(new THREE.Vector3(x, height(x, z) + 0.6, z), meshes);
        if (hit) hidden.push(`${x},${z.toFixed(1)} behind ${(hit.object as THREE.Mesh).parent?.name}`);
      }
    }
    expect(looked).toBeGreaterThan(60);
    expect(hidden).toEqual([]);
  });

  it('keeps the Arkenstone shining on top of a heap, clear of the sleeping dragon', async () => {
    const stone = box('sink-arkenstone');
    expect(stone.getCenter(new THREE.Vector3()).distanceTo(new THREE.Vector3(STONE.x, STONE.top + 0.1, STONE.z))).toBeLessThan(0.3);
    expect(height(STONE.x, STONE.z)).toBeCloseTo(STONE.top, 1);
    for (const [dx, dz] of [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) expect(height(STONE.x + dx, STONE.z + dz)).toBeLessThan(STONE.top - 0.35);
    const near = Math.min(...(await onTheNest('sleep')).map((v) => Math.hypot(v.p.x - STONE.x, v.p.z - STONE.z)));
    expect(near).toBeGreaterThan(0.5);
    const at = new THREE.Vector3(STONE.x, stone.max.y - 0.03, STONE.z);
    expect(inTheWay(at, shown())).toBeUndefined();
    const light = meshesUnder(node('sink-arkenstone')).map((m) => (m.material as THREE.MeshStandardMaterial).name);
    expect(light.some((n) => n.startsWith('glow-'))).toBe(true);
  });

  it('has the great two-handled cup at the hoard’s edge, on the tunnel’s side', () => {
    const cup = box('sink-cup');
    const size = cup.getSize(new THREE.Vector3());
    expect(Math.hypot(cup.getCenter(new THREE.Vector3()).x - CUP.x, cup.getCenter(new THREE.Vector3()).z - CUP.z)).toBeLessThan(0.2);
    expect(size.y).toBeGreaterThan(0.25);
    expect(Math.max(size.x, size.z), 'wider than tall: the two handles').toBeGreaterThan(size.y);
    expect(cup.min.y).toBeLessThan(height(CUP.x, CUP.z) + 0.05);
    expect(inTheWay(cup.getCenter(new THREE.Vector3()).setY(cup.max.y), shown(['sink-cup']).filter((m) => !under(m, 'sink-cup')))).toBeUndefined();
  });

  it('climbs a stair to the far edge, with daylight at its head when shown', () => {
    const at = [STAIR.foot, -5, -5.6, -6.2, STAIR.head].map((x) => height(x, STAIR.z));
    for (let i = 1; i < at.length; i++) expect(at[i], `${at}`).toBeGreaterThan(at[i - 1] + 0.15);
    expect(at.at(-1)!).toBeGreaterThan(1.3);
    const day = box('sink-daylight');
    expect(day.min.x).toBeLessThan(-6.8);
    const middle = day.getCenter(new THREE.Vector3());
    expect(inTheWay(middle.setX(day.max.x), shown())).toBeUndefined();
  });

  it('breathes its smoke from the sleeping dragon’s nostrils', async () => {
    const head = (await onTheNest('sleep')).filter((v) => v.bone === 'head');
    const dir = new THREE.Vector3(NEST_LOOK.x - NEST.x, 0, NEST_LOOK.z - NEST.z).normalize();
    const nose = head.reduce((a, b) => (b.p.dot(dir) > a.p.dot(dir) ? b : a)).p;
    expect(node('fx-smoke-nose').getWorldPosition(new THREE.Vector3()).distanceTo(nose)).toBeLessThan(0.35);
  });

  it('keeps every heap on the tile and above the foot of its cut sides', () => {
    const size = new THREE.Box3().setFromObject(tile, true);
    for (const v of [-size.min.x, size.max.x, -size.min.z, size.max.z]) expect(v).toBeLessThanOrEqual(7.001);
    expect(size.min.y).toBeGreaterThanOrEqual(box('plinth').min.y - 0.001);
  });
});

// The parts start shown (docs/MODELS.md), and a `burn-` part unlit: a staging that forgets one is wrong.
describe('the hall as the two scenes stage it', () => {
  const samples = Array.from({ length: 201 }, (_, i) => i / 200);
  const amount = (id: string, t: number, part: string) => kitAt(event(id).kit, t).get(part) ?? 0;

  it('has Smaug’s glow, his smoke while he sleeps, no Arkenstone to be seen and no daylight, while Bilbo meets him', () => {
    for (const t of samples) {
      expect(amount('bilbo-meets-smaug', t, 'sink-arkenstone'), `${t}`).toBe(1);
      expect(amount('bilbo-meets-smaug', t, 'sink-stonelight'), `${t}: its light too`).toBe(1);
      expect(amount('bilbo-meets-smaug', t, 'sink-daylight'), `${t}`).toBe(1);
      expect(amount('bilbo-meets-smaug', t, 'burn-torches'), `${t}`).toBe(0);
    }
    expect(amount('bilbo-meets-smaug', 0, 'burn-glow')).toBe(1);
    // the wisp stays where he slept, so it goes when he wakes
    const rage = event('bilbo-meets-smaug').narration.find((n) => n.id === 'rage')!.t;
    for (const t of samples) expect(amount('bilbo-meets-smaug', t, 'sink-smoke'), `${t}`).toBe(t < rage ? 0 : 1);
  });

  it('opens on a shot that holds Smaug and the tunnel’s mouth, on a monitor and on a phone', () => {
    const shot = framingAt(event('bilbo-meets-smaug').camera, 0);
    // his sleeping coil across the screen (x - z), and Bilbo's place at the mouth
    for (const p of [NEST, { x: NEST.x - 1.3, z: NEST.z + 1.3 }, { x: NEST.x + 1.3, z: NEST.z - 1.3 }, MOUTH]) {
      expect(inFrame(shot, p.x, p.z, 0.2), `${p.x},${p.z} in frame`).toBe(true);
      expect(onScreen(shot, p.x, p.z, PHONE_ASPECT, 0.2, PHONE_CHROME), `${p.x},${p.z} on a phone`).toBe(true);
    }
  });

  it('is dark and empty when Smaug is not at home, lit by torches from the company’s coming', () => {
    const e = event('not-at-home');
    const passage = (p: string) => e.narration.find((n) => n.id === p)!.t;
    for (const t of samples) {
      expect(amount('not-at-home', t, 'burn-glow'), `${t}`).toBe(0);
      expect(amount('not-at-home', t, 'sink-smoke'), `${t}`).toBe(1);
      expect(amount('not-at-home', t, 'sink-cup'), `${t}`).toBe(1);
      // the wall torches take light from the company's, as they come down
      if (t < passage('hoard')) expect(amount('not-at-home', t, 'burn-torches'), `${t}`).toBe(0);
      if (t >= passage('hoard') + 0.06) expect(amount('not-at-home', t, 'burn-torches'), `${t}`).toBe(1);
      // the stone is there until he takes it, and is taken during its own passage
      if (t < passage('stone')) expect(amount('not-at-home', t, 'sink-arkenstone'), `${t}`).toBe(0);
      if (t >= passage('hoard')) expect(amount('not-at-home', t, 'sink-arkenstone'), `${t}`).toBe(1);
      if (t < passage('mithril')) expect(amount('not-at-home', t, 'sink-mithril'), `${t}`).toBe(0);
      if (t >= passage('gate')) expect(amount('not-at-home', t, 'sink-daylight'), `${t}`).toBe(0);
      else expect(amount('not-at-home', t, 'sink-daylight'), `${t}`).toBe(1);
    }
    expect(amount('not-at-home', 1, 'sink-mithril')).toBe(1);
  });

  it('keeps every staged figure out of the walls', () => {
    const inside = ['bilbo-meets-smaug', 'not-at-home'].flatMap((id) => event(id).tracks.flatMap((k) => k.keyframes
      .filter((f) => height(f.x, f.z) > 2)
      .map((f) => `${id}: ${k.characterId} at t=${f.t}`)));
    expect(inside).toEqual([]);
  });
});
