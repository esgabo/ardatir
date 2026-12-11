// Gollum's lake and his boats (#271; The Hobbit ch. 5): the boat is a second model of him, which
// vanishes with him, so the kit's moored boats must be shown exactly when it is not on screen.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { parseModel } from '../src/scene/models.ts';
import { modelAt } from '../src/timeline.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const riddles = buildContent(path.join(root, 'content')).details.find((d) => d.id === 'riddles-in-the-dark')!;
const gollum = riddles.tracks.find((t) => t.characterId === 'gollum')!;
const BOAT = 'data/models/characters/gollum/gollum-boat.glb';
const SAMPLES = Array.from({ length: 1001 }, (_, i) => i / 1000);

describe("Gollum's lake kit", () => {
  it('is the riddles’ set and within the kit budget', () => {
    expect(riddles.set).toBe('data/models/kits/gollums-lake/gollums-lake.glb');
    expect(fs.statSync(path.join(root, 'assets/kits/gollums-lake/gollums-lake.glb')).size).toBeLessThanOrEqual(MODEL_BUDGETS.kits);
  });

  it('shows a moored boat exactly when the boat model of him is not on screen, and one only', () => {
    let afloat = 0;
    for (const t of SAMPLES) {
      const inBoat = modelAt(gollum, t) === BOAT;
      const kit = kitAt(riddles.kit, t);
      const moored = ['sink-boat-islet', 'sink-boat-landing'].filter((p) => (kit.get(p) ?? 0) < 0.5);
      if (inBoat) afloat++;
      expect([t, inBoat ? 0 : moored.length]).toEqual([t, inBoat ? 0 : 1]);
      if (inBoat) expect([t, moored]).toEqual([t, []]);
    }
    expect(afloat).toBeGreaterThan(0);
  });

  it('leaves the boat the way he came: both moorings are used', () => {
    const shown = (part: string) => SAMPLES.some((t) => modelAt(gollum, t) !== BOAT && (kitAt(riddles.kit, t).get(part) ?? 0) < 0.5);
    expect(shown('sink-boat-islet')).toBe(true);
    expect(shown('sink-boat-landing')).toBe(true);
  });

  it('has Gollum\'s islet in the middle of the lake: water below the sheet on every side of it (ch. 5)', async () => {
    const bytes = fs.readFileSync(path.join(root, 'assets/kits/gollums-lake/gollums-lake.glb'));
    const tile = (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene;
    tile.updateMatrixWorld(true);
    const terrain: THREE.Object3D[] = [];
    tile.traverse((o) => { if (o.name === 'terrain') terrain.push(o); });
    const ray = new THREE.Raycaster();
    const ground = (x: number, z: number) => {
      ray.set(new THREE.Vector3(x, 10, z), new THREE.Vector3(0, -1, 0));
      return ray.intersectObjects(terrain, true)[0]?.point.y ?? NaN;
    };
    const [cx, cz] = [-4.6, 4.0];                      // ISLET in gollums_lake.py
    expect(ground(cx, cz)).toBeGreaterThan(0.2);       // it stands out of the water
    for (const r of [1.4, 1.5]) {
      for (let k = 0; k < 72; k++) {
        const a = (2 * Math.PI * k) / 72;
        const y = ground(cx + Math.cos(a) * r, cz + Math.sin(a) * r);
        expect([r, k, y < -0.1]).toEqual([r, k, true]);
      }
    }
  });

  it('shows the daylight at the back door for the last passage only', () => {
    const shown = (t: number) => (kitAt(riddles.kit, t).get('sink-daylight') ?? 0) < 0.5;
    expect(SAMPLES.filter((t) => t < 0.833).some(shown)).toBe(false);
    expect(SAMPLES.filter((t) => t >= 0.833).every(shown)).toBe(true);
  });
});
