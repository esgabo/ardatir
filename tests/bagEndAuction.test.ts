// Bag End on the day of the auction (#282; The Hobbit ch. 19): the party's tile with the door standing
// open, the lots out on the lawn and the garden path, a notice on the gate, and in the parlour, under
// the Hill's cover, the sword over the mantelpiece. Read from the packed kit, which the staging (#308)
// will stand on. The party's own kit, bag-end.glb, is not this one and is not rebuilt.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { groundHeight } from '../src/scene/diorama.ts';
import { parseModel } from '../src/scene/models.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const KIT = 'assets/kits/shire/bag-end-auction.glb';
const SET = 'data/models/kits/shire/bag-end-auction.glb';
const event = built.details.find((d) => d.id === 'the-auction-at-bag-end')!;

// The tile's own numbers (scripts/models/blender/shire.py, docs/MODELS.md).
const FLOOR = 0.15;
const DOOR = { x: -1.1, zf: -0.7 };                 // the round door in the front bank
const GATE = { x: -0.6, z: 2.95 };
const MANTEL = { x: -3.7, z: -4.75, top: FLOOR + 0.89 };

/** The ways a crowd of hobbits walks, as ground-plane lines. The staging (#308) keeps to these. */
const WAYS: Record<string, [number, number][]> = {
  'up the garden path to the door': [[2.2, 4.1], [0.6, 3.6], [-0.55, 3.4], [-0.62, 2.9], [-0.65, 2.3], [-0.85, 1.4], [-1.05, 0.4], [-1.1, -0.45], [-1.1, -1.5]],
  'to the auctioneer on the east lawn': [[-0.9, 0.55], [0.1, 0.35], [0.85, 0.05]],
  'round the end of the hedge': [[0.1, 0.35], [0.7, 0.05], [0.85, -0.45], [0.95, -1.5], [2.4, -2.3], [3.9, -0.6], [4.5, 1.5], [3.7, 2.9], [2.2, 4.1]],
  'across the west lawn': [[-1.05, 0.4], [-2.0, 0.2], [-2.9, 0.45], [-3.3, 1.3], [-3.25, 2.3]],
};
/** Half a hobbit's width and a bit. */
const HALF_WIDTH = 0.28;

const load = async (file: string) => {
  const bytes = fs.readFileSync(path.join(root, file));
  const tile = new THREE.Group();
  tile.add((await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene);
  tile.updateMatrixWorld(true);
  return tile;
};

let tile: THREE.Group;
let party: THREE.Group;
beforeAll(async () => {
  tile = await load(KIT);
  party = await load('assets/kits/shire/bag-end.glb');
});

const under = (o: THREE.Object3D, name: string | RegExp): boolean =>
  (typeof name === 'string' ? o.name === name : name.test(o.name)) || (!!o.parent && under(o.parent, name));
const meshes = (of: THREE.Group, skip?: RegExp) => {
  const out: THREE.Mesh[] = [];
  of.traverse((c) => { if ((c as THREE.Mesh).isMesh && !(skip && under(c, skip))) out.push(c as THREE.Mesh); });
  return out;
};
const materialOf = (m: THREE.Mesh) => (m.material as THREE.MeshStandardMaterial).name;
const made = (name: string) => meshes(tile).filter((m) => materialOf(m) === name);
const points = (of: THREE.Mesh[]) => of.flatMap((m) => {
  const p = m.geometry.getAttribute('position');
  return Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld));
});
const triangles = (of: THREE.Mesh[]) => of.flatMap((m) => {
  const p = m.geometry.getAttribute('position'), index = m.geometry.index!;
  return Array.from({ length: index.count / 3 }, (_, i) => {
    const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, index.getX(3 * i + k)).applyMatrix4(m.matrixWorld));
    return new THREE.Triangle(a, b, c);
  });
});

/** The diorama looks from the south-east, about 35 degrees down (dioramaStage.ts). */
const EL = (35 * Math.PI) / 180;
const TO_CAMERA = new THREE.Vector3(Math.cos(EL) / Math.SQRT2, Math.sin(EL), Math.cos(EL) / Math.SQRT2);
/** What stands between a point and the camera. */
const inTheWay = (at: THREE.Vector3, of: THREE.Mesh[]) =>
  new THREE.Raycaster(at.clone().addScaledVector(TO_CAMERA, 0.03), TO_CAMERA, 0, 40).intersectObjects(of, false)[0];
const inSight = (at: THREE.Vector3, skip?: RegExp) => !inTheWay(at, meshes(tile, skip));

/** How many of the clusters of points lie at least `apart` from each other. */
const clusters = (all: THREE.Vector3[], apart: number) => {
  const found: THREE.Vector3[] = [];
  for (const p of all) if (!found.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < apart)) found.push(p);
  return found;
};

describe('the Bag End auction kit', () => {
  it("is the event's set and within the kit budget, and the party keeps its own", () => {
    expect(event.set).toBe(SET);
    expect(built.details.find((d) => d.id === 'unexpected-party')!.set).toBe('data/models/kits/shire/bag-end.glb');
    expect(fs.statSync(path.join(root, KIT)).size).toBeLessThanOrEqual(MODEL_BUDGETS.kits);
  });

  it('has the ground, the covers and the spoons the story drives, and no door the site would shut', () => {
    for (const name of ['terrain', 'walk', 'cover-hill', 'cover-vaults', 'sink-spoons']) {
      expect(tile.getObjectByName(name), name).toBeDefined();
    }
    const doors: string[] = [];
    tile.traverse((o) => { if (o.name.startsWith('door')) doors.push(o.name); });
    expect(doors).toEqual([]);
  });

  it('keeps the markers the hour needs: the hearth, its reach, the lamps and the chimney', () => {
    for (const name of ['fx-fire', 'fx-fire-reach', 'fx-smoke', 'fx-lamp-hall', 'fx-lamp-parlour', 'fx-lamp-door']) {
      expect(tile.getObjectByName(name), name).toBeDefined();
    }
  });

  it('stands its round door open: the way in runs straight into the hall', () => {
    // A ray from the doorstep northwards, at a hobbit's chest: the party's kit is stopped by the shut door.
    const ray = (of: THREE.Group) => new THREE.Raycaster(new THREE.Vector3(DOOR.x, FLOOR + 0.45, 0.2), new THREE.Vector3(0, 0, -1), 0, 10)
      .intersectObjects(meshes(of), false)[0];
    expect(ray(party).point.z).toBeGreaterThan(-0.9);
    expect(ray(tile)?.point.z ?? -99).toBeLessThan(-1.4);
  });

  it('nails the notice on the gate, above the hedge and in sight', () => {
    const notice = points(made('notice'));
    expect(notice.length).toBeGreaterThan(0);
    const box = new THREE.Box3().setFromPoints(notice);
    const centre = box.getCenter(new THREE.Vector3());
    expect(Math.hypot(centre.x - GATE.x, centre.z - GATE.z)).toBeLessThan(0.7);
    expect(box.min.y - groundHeight(tile, centre.x, centre.z)).toBeGreaterThan(0.55);
    // Its face, all over, seen from the camera.
    const face = triangles(made('notice')).map((t) => t.getMidpoint(new THREE.Vector3()));
    expect(face.filter((p) => inSight(p)).length / face.length).toBeGreaterThan(0.5);
  });

  it('sets the lots out, each with a ticket, on the lawn and the path and in sight', () => {
    const tickets = points(made('ticket'));
    const lots = clusters(tickets, 0.5);
    expect(lots.length).toBeGreaterThanOrEqual(8);
    for (const p of lots) {
      expect(p.z, 'in front of the Hill or beside it').toBeGreaterThan(-3);
      expect(p.z, 'inside the hedge').toBeLessThan(GATE.z);
      expect(Math.abs(p.x)).toBeLessThan(5);
      expect(p.y - groundHeight(tile, p.x, p.z), 'on a lot, not on the grass').toBeGreaterThan(0.1);
    }
    expect(lots.filter((p) => !inSight(p)).map((p) => `${p.x.toFixed(2)},${p.z.toFixed(2)} ${materialOf(inTheWay(p, meshes(tile))!.object as THREE.Mesh)}`)).toEqual([]);
  });

  it('lays the silver spoons out where the staging can carry them off', () => {
    const spoons = points(meshes(tile).filter((m) => under(m, 'sink-spoons')));
    const box = new THREE.Box3().setFromPoints(spoons);
    const centre = box.getCenter(new THREE.Vector3());
    expect(centre.z).toBeGreaterThan(-0.7);
    expect(centre.z).toBeLessThan(GATE.z);
    expect(box.min.y - groundHeight(tile, centre.x, centre.z), 'on a table').toBeGreaterThan(0.25);
    expect(box.max.y - box.min.y).toBeLessThan(0.15);
    expect(inSight(new THREE.Vector3(centre.x, box.max.y, centre.z))).toBe(true);
  });

  it('hangs a sword over the mantelpiece, hidden by the cover until it lifts', () => {
    const blade = points(made('sword_blade'));
    expect(blade.length).toBeGreaterThan(0);
    const box = new THREE.Box3().setFromPoints(blade);
    expect(box.min.y).toBeGreaterThan(MANTEL.top);
    expect(box.max.x).toBeLessThan(MANTEL.x + 0.4);
    expect(box.min.z).toBeGreaterThan(MANTEL.z - 0.7);
    expect(box.max.z).toBeLessThan(MANTEL.z + 0.7);
    expect(box.max.z - box.min.z, 'a blade long enough to read').toBeGreaterThan(0.45);
    const at = box.getCenter(new THREE.Vector3());
    expect(inSight(at), 'covered').toBe(false);
    expect(inSight(at, /^cover-/), 'seen once the cover lifts').toBe(true);
  });

  it.each(Object.entries(WAYS))('leaves the way %s clear for a crowd', (_name, way) => {
    // What stands up out of the ground: not the ground itself, the paving, the lids or what grows.
    const solid = meshes(tile, /^(terrain|walk|cover-)/).filter((m) => !/^(flower|leaf|moss|hedge)/.test(materialOf(m)));
    const boxes = solid.flatMap((m) => triangles([m]).map((t) => ({ of: materialOf(m), t }))).map(({ t, of }) => ({ t, of, box: new THREE.Box3().setFromPoints([t.a, t.b, t.c]) }));
    const blocked: string[] = [];
    for (let i = 1; i < way.length; i++) {
      const [ax, az] = way[i - 1], [bx, bz] = way[i];
      const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.1);
      for (let k = 0; k <= steps; k++) {
        const x = ax + ((bx - ax) * k) / steps, z = az + ((bz - az) * k) / steps;
        const y = groundHeight(tile, x, z);
        // A hobbit from over the ankles to the shoulders (the round door is narrow at the top of a head).
        const column = new THREE.Box3(new THREE.Vector3(x - HALF_WIDTH, y + 0.14, z - HALF_WIDTH), new THREE.Vector3(x + HALF_WIDTH, y + 0.7, z + HALF_WIDTH));
        const hit = boxes.find((f) => column.intersectsBox(f.box) && column.intersectsTriangle(f.t));
        if (hit) { blocked.push(`(${x.toFixed(2)}, ${z.toFixed(2)}) ${hit.of}`); break; }
      }
    }
    expect(blocked).toEqual([]);
  });
});
