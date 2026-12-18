// The Elvenking's halls, cellars and water-gate (#275; The Hobbit ch. 8-9): one kit for two events.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { heightField } from '../src/scene/ground.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { parseModel } from '../src/scene/models.ts';
import { headingAt, modelAt, onTile, poseHeight, samplePose } from '../src/timeline.ts';
import { halfWidth } from './helpers/width.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const details = built.details;
const KIT = 'assets/kits/elvenking-halls/elvenkings-halls.glb';
const SET = 'data/models/kits/elvenking-halls/elvenkings-halls.glb';
const SAMPLES = Array.from({ length: 1001 }, (_, i) => i / 1000);

describe("the Elvenking's halls kit", () => {
  const events = ['prisoners-of-the-elvenking', 'barrels-out-of-bond'].map((id) => details.find((d) => d.id === id)!);

  it('is both events’ set and within the kit budget', () => {
    for (const e of events) expect(e.set).toBe(SET);
    expect(fs.statSync(path.join(root, KIT)).size).toBeLessThanOrEqual(MODEL_BUDGETS.kits);
  });

  it('has the nodes the staging names: terrain, walk, three lids, the doors, the parts that burn and sink', async () => {
    const bytes = fs.readFileSync(path.join(root, KIT));
    const tile = (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene;
    const names = new Set<string>();
    tile.traverse((o) => names.add(o.name));
    for (const n of ['terrain', 'walk', 'cover-hall', 'cover-cells', 'cover-cellar', 'door-great', 'burn-brazier-a', 'burn-brazier-b', 'burn-brazier-c', 'sink-keys']) {
      expect(names.has(n), n).toBe(true);
    }
  });

  it('lights all three braziers for both events, and has the keys on the captain’s belt until Bilbo takes them', () => {
    for (const e of events) {
      for (const p of ['burn-brazier-a', 'burn-brazier-b', 'burn-brazier-c']) expect(kitAt(e.kit, 0.5).get(p)).toBe(1);
    }
    const barrels = events[1];
    expect(kitAt(barrels.kit, 0.05).get('sink-keys') ?? 0).toBe(0);
    expect(kitAt(barrels.kit, 0.99).get('sink-keys') ?? 0).toBe(1);
    expect(SAMPLES.some((t) => (kitAt(barrels.kit, t).get('sink-keys') ?? 0) > 0)).toBe(true);
  });

  // The brief's action is in the cells and the cellar, and the diorama looks from the south-east at
  // 35° (ART.md lesson 4: `inFrame` passes a figure behind a wall). So from a standing dwarf's chest a
  // line to the camera must meet nothing the kit builds (its lids are lifted by both stagings).
  // The return of `cells()` once sat above Thorin's straw and east-wall curb, so neither was in the kit.
  it("builds Thorin's cell straw and its camera-side curb", async () => {
    const bytes = fs.readFileSync(path.join(root, KIT));
    const tile = (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene;
    tile.updateMatrixWorld(true);
    const inBox = (x0: number, x1: number, z0: number, z1: number, height: (y: number) => boolean) => {
      let n = 0;
      tile.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || o.name.startsWith('cover-')) return;
        const pos = m.geometry.getAttribute('position');
        const v = new THREE.Vector3();
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          if (v.x > x0 && v.x < x1 && v.z > z0 && v.z < z1 && height(v.y)) n++;
        }
      });
      return n;
    };
    // The curb is 0.12 thick at x 6.55, 2.6 long: some vertex lies on its outer face at the rim.
    expect(inBox(6.49, 6.61, -4.7, -2.1, () => true)).toBeGreaterThan(8);
    // The straw: a flat slab 1.1 by 1.2 at x 6.0, whose corners lie inside this box.
    expect(inBox(5.4, 6.6, -4.05, -2.75, () => true)).toBeGreaterThan(8);
  });

  it('lets the camera see into every cell and over the cellar floor: nothing stands in the line of sight', async () => {
    const bytes = fs.readFileSync(path.join(root, KIT));
    const tile = (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene;
    tile.updateMatrixWorld(true);
    const solid: THREE.Object3D[] = [];
    tile.children.forEach((o) => { if (!o.name.startsWith('cover-') && o.name !== 'walk' && !o.name.startsWith('door')) solid.push(o); });
    const ground = new THREE.Raycaster();
    const floorAt = (x: number, z: number) => {
      const walk: THREE.Object3D[] = [];
      tile.traverse((o) => { if (o.name === 'terrain' || o.name === 'walk') walk.push(o); });
      ground.set(new THREE.Vector3(x, 10, z), new THREE.Vector3(0, -1, 0));
      return ground.intersectObjects(walk, true)[0]?.point.y ?? NaN;
    };
    const el = (35 * Math.PI) / 180;
    const toCamera = new THREE.Vector3(Math.cos(el) / Math.SQRT2, Math.sin(el), Math.cos(el) / Math.SQRT2);
    const ray = new THREE.Raycaster();
    // A cell's barred front is thin: a figure behind it is seen between the bars, so a station is hidden
    // only when every one of a few lines across its width is stopped (a wall stops them all).
    const across = new THREE.Vector3(1, 0, -1).normalize();
    const blocked = (x: number, z: number, up = 0.8) => [-0.2, -0.1, 0, 0.1, 0.2].every((o) => {
      ray.set(new THREE.Vector3(x + across.x * o, floorAt(x, z) + up, z + across.z * o), toCamera);
      ray.far = 6;
      return ray.intersectObjects(solid, true).length > 0;
    });
    const stations: [string, number, number][] = [];
    for (let k = 0; k < 6; k++) {
      const x = 0.3 + 0.8 * k + 0.4;
      stations.push([`north cell ${k}`, x, -4.6], [`south cell ${k}`, x, -2.2]);
    }
    stations.push(['Thorin’s cell', 5.9, -3.4]);
    // The king's audience (#293): the twelve before his chair (the staging's three rows) and the king himself,
    // seen over the row of pillars nearer the camera, which stands pier-high for that reason. The king's
    // station is his lap, a seat's height (the dais top plus 0.46) above the floor and a little more.
    for (const x of [-2.65, -3.95, -4.6]) for (const z of [-3.7, -3.05, -2.4]) stations.push([`audience ${x},${z}`, x, z]);
    for (const [x, z] of [[0.6, 1.6], [2.0, 2.2], [3.0, 1.6], [4.4, 2.4], [1.4, 2.6]]) stations.push([`cellar ${x},${z}`, x, z]);
    const hidden = stations.filter(([, x, z]) => blocked(x, z)).map(([n]) => n);
    expect(hidden).toEqual([]);
    // From his chest, and from a standing dwarf's head, the audience is clear as well, and so is the king in his chair.
    expect(stations.filter(([n, x, z]) => n.startsWith('audience') && blocked(x, z, 0.4)).map(([n]) => n)).toEqual([]);
    expect([['king', -3.6, -5.35, 0.75], ['king’s lap', -3.6, -5.2, 0.55]].filter(([, x, z, up]) => blocked(x as number, z as number, up as number)).map(([n]) => n)).toEqual([]);
  });
});

// Every dwarf going in or out of a cell went through its bars: the open way was 0.36 of a tile and a
// dwarf is up to 0.58 wide (#445). Both are read off what the site loads: the packed kit and the models.
describe("the cells' doorways (#445)", () => {
  const DWARVES = ['thorin', 'balin', 'dwalin', 'fili', 'kili', 'dori', 'nori', 'ori', 'oin', 'gloin', 'bifur', 'bofur', 'bombur'];
  const FLOOR = 0.5;                       // every floor indoors (elvenking.py)
  const scaleOf = (id: string) => built.index.characters.find((c) => c.id === id)!.scale ?? 1;

  /** The passage, the cells either side of it and Thorin's; and the bank at the south end of the bridge. */
  const PLACES = [new THREE.Box2(new THREE.Vector2(-0.9, -5.45), new THREE.Vector2(6.7, -1.35)), new THREE.Box2(new THREE.Vector2(-4.6, 5.3), new THREE.Vector2(-2.4, 6.6))];
  const near = (objects: THREE.Object3D[]) => {
    const kept: number[] = [];
    const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const reach = PLACES.map((p) => p.clone().expandByScalar(0.5));
    for (const object of objects) object.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const at = o.geometry.getAttribute('position'), index = o.geometry.index;
      for (let i = 0; i < (index?.count ?? at.count); i += 3) {
        corners.forEach((c, k) => c.fromBufferAttribute(at, index ? index.getX(i + k) : i + k).applyMatrix4(o.matrixWorld));
        const box = new THREE.Box2().setFromPoints(corners.map((c) => new THREE.Vector2(c.x, c.z)));
        if (reach.some((r) => r.intersectsBox(box))) kept.push(...corners.flatMap((c) => [c.x, c.y, c.z]));
      }
    });
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(kept, 3));
    return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  };

  const tileOf = async () => {
    const bytes = fs.readFileSync(path.join(root, KIT));
    const tile = (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene;
    tile.updateMatrixWorld(true);
    tile.traverse((o) => { if (o instanceof THREE.Mesh) for (const m of [o.material].flat()) m.side = THREE.DoubleSide; });
    // only the stone and iron round the places looked at: a ray asks every triangle of a mesh it is given
    const solid = near(tile.children.filter((o) => !/^(cover-|walk|burn-|door|sink-)/.test(o.name)));
    const leaves = tile.children.filter((o) => o.name.startsWith('sink-door-'));
    const ground = heightField(tile.getObjectByName('terrain')!, tile.getObjectByName('walk')!);
    return { solid, leaves, floorAt: (x: number, z: number) => ground(x, z) ?? 0 };
  };

  it('each open way, Thorin’s included, is wider than the widest dwarf', async () => {
    const { solid, leaves } = await tileOf();
    const widest = 2 * Math.max(...(await Promise.all(DWARVES.map((id) => halfWidth(id, scaleOf(id), 9)))));
    expect(leaves).toHaveLength(13);
    const ray = new THREE.Raycaster();
    ray.far = 0.3;
    const narrow: string[] = [];
    for (const leaf of leaves) {
      // the leaf lies across its doorway: walk along it, looking through from one side to the other
      const box = new THREE.Box3().setFromObject(leaf), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
      const along = size.x > size.z ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
      const through = new THREE.Vector3(along.z, 0, along.x);
      let run = 0, clear = 0;
      for (let k = -60; k <= 60; k++) {
        const stopped = [0.2, 0.35, 0.6, 0.9, 1.1].some((up) => {
          ray.set(new THREE.Vector3(c.x, FLOOR + up, c.z).addScaledVector(along, k / 100).addScaledVector(through, -0.15), through);
          return ray.intersectObject(solid).length > 0;
        });
        run = stopped ? 0 : run + 0.01;
        clear = Math.max(clear, run);
      }
      if (clear <= widest) narrow.push(`${leaf.name}: ${clear.toFixed(2)} for a dwarf ${widest.toFixed(2)} wide`);
    }
    expect(narrow).toEqual([]);
  }, 30_000);

  it.each(['prisoners-of-the-elvenking', 'barrels-out-of-bond'])('%s: nobody’s width goes through a cell wall, grate, post, shut door or the bridge’s parapet', async (event) => {
    const scene = details.find((d) => d.id === event)!;
    const { solid, leaves, floorAt } = await tileOf();
    const ray = new THREE.Raycaster();
    const touched: string[] = [];
    let looked = 0;
    for (const tr of scene.tracks.filter((t) => [...DWARVES, 'bilbo'].includes(t.characterId))) {
      const id = tr.characterId;
      const low = await halfWidth(id, scaleOf(id), 0.45), full = await halfWidth(id, scaleOf(id), 9);
      const seen = new Set<string>();
      for (let i = 0; i <= 4000; i++) {
        const t = i / 4000;
        const p = samplePose(tr, t);
        // a barrel is not a dwarf
        if (!onTile(p) || !PLACES.some((r) => r.containsPoint(new THREE.Vector2(p.x, p.z))) || modelAt(tr, t)?.includes('barrel')) continue;
        const floor = poseHeight(p, floorAt);
        const h = headingAt(tr, t, scene.durationSeconds);
        const shown = leaves.filter((l) => (kitAt(scene.kit, t).get(l.name) ?? 0) < 0.99);
        const key = `${p.x.toFixed(2)},${p.z.toFixed(2)},${h.toFixed(1)},${shown.length}`;
        if (seen.has(key)) continue;
        seen.add(key);
        looked++;
        const against = [solid, ...shown];
        const hit = [-1, 1].some((side) => ([[0.2, low], [0.35, low], [0.6, full], [0.9, full]] as const).some(([up, half]) => {
          ray.set(new THREE.Vector3(p.x, floor + up, p.z), new THREE.Vector3(side * Math.cos(h), 0, -side * Math.sin(h)));
          ray.far = half;
          return ray.intersectObjects(against, true).length > 0;
        }));
        if (hit) touched.push(`${id} at ${t.toFixed(3)} (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
      }
    }
    expect(looked, 'figures are looked at in the cells').toBeGreaterThan(200);
    const who = [...new Set(touched.map((s) => s.split(' ')[0]))];
    expect(touched.slice(0, 6), `${touched.length} samples of ${who.join(', ')} go through the kit's stone and iron`).toEqual([]);
  }, 60_000);
});
