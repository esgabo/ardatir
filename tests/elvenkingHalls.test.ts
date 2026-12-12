// The Elvenking's halls, cellars and water-gate (#275; The Hobbit ch. 8-9): one kit for two events.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { parseModel } from '../src/scene/models.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const details = buildContent(path.join(root, 'content')).details;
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
