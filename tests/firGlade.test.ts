// The glade of fir-trees (#272; The Hobbit ch. 6): the kit's contract with its event.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { gradeFor } from '../src/scene/grade.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { parseModel } from '../src/scene/models.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const event = buildContent(path.join(root, 'content')).details.find((d) => d.id === 'rescued-by-the-eagles')!;
const file = path.join(root, 'assets/kits/eyrie/fir-glade.glb');
const FIRS = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `burn-firs-${n}`);

async function tile() {
  const bytes = fs.readFileSync(file);
  return (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene;
}

describe('the fir glade kit', () => {
  it('is the rescue’s set, within the kit budget, on the mountains’ grade', () => {
    expect(event.set).toBe('data/models/kits/eyrie/fir-glade.glb');
    expect(fs.statSync(file).size).toBeLessThanOrEqual(MODEL_BUDGETS.kits);
    expect(gradeFor(event.place)).toBe(gradeFor('caradhras'));
  });

  it('has the ground, the way down it, the heaps of wood and a part for each fir', async () => {
    const names = new Set<string>();
    (await tile()).traverse((o) => names.add(o.name));
    for (const n of ['terrain', 'walk', 'sink-wood', ...FIRS]) expect(names.has(n), n).toBe(true);
  });

  it('draws a fir as two calls: one painted mesh and one flame, a marker for its light', async () => {
    const scene = await tile();
    for (const name of FIRS) {
      const part = scene.getObjectByName(name)!;
      const meshes: THREE.Mesh[] = [];
      part.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
      expect(meshes.map((m) => (m.material as THREE.Material).name).sort(), name).toEqual(['glow-fire-tongue', 'painted']);
      expect(scene.getObjectByName(`fx-fire-${name.slice(5)}`)?.parent?.name, name).toBe(name);
    }
  });

  it('sets the firs alight one after another, part-burnt as the eagles lift the company, wholly ablaze after, with the wood hidden until the piling', () => {
    const at = (t: number, part: string) => kitAt(event.kit, t).get(part) ?? 0;
    for (const part of FIRS) expect([at(0.2, part), at(0.75, part)], part).toEqual([0, 1]);
    // ch. 6: the company's own trees are still only part-burnt when the eagles lift them (the first
    // of them at 0.505, the last at 0.625), and the glade is wholly ablaze only once they are gone
    for (const part of FIRS) {
      expect(at(0.505, part), part).toBeLessThan(0.6);
      expect(at(0.625, part), part).toBeLessThan(0.9);
      expect(at(0.74, part), part).toBe(1);
    }
    expect(at(0.42, FIRS[7])).toBe(0);
    // a sink part at 1 is sunk: hidden until the piling, then shown
    expect([at(0.1, 'sink-wood'), at(0.5, 'sink-wood')]).toEqual([1, 0]);
  });
});
