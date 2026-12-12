// Deep Mirkwood, the spiders' glade (#274; The Hobbit ch. 8): the kit's contract with its event.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { gradeFor } from '../src/scene/grade.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { lightAt } from '../src/scene/lighting.ts';
import { parseModel } from '../src/scene/models.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const event = buildContent(path.join(root, 'content')).details.find((d) => d.id === 'spiders-of-mirkwood')!;
const FIRES = ['burn-fire-a', 'burn-fire-b', 'burn-fire-c'];
const file = path.join(root, 'assets/kits/mirkwood/mirkwood.glb');

async function tile() {
  const bytes = fs.readFileSync(file);
  return (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene;
}

describe('the Mirkwood glade kit', () => {
  it('is the spiders’ set, within the kit budget, on Mirkwood’s grade', () => {
    expect(event.set).toBe('data/models/kits/mirkwood/mirkwood.glb');
    expect(fs.statSync(file).size).toBeLessThanOrEqual(MODEL_BUDGETS.kits);
    expect(gradeFor(event.place)).toBe(gradeFor('mirkwood'));
  });

  it('has the ground, the elf-path, the feast, three fires and twelve hanging points', async () => {
    const names = new Set<string>();
    (await tile()).traverse((o) => names.add(o.name));
    for (const n of ['terrain', 'walk', 'sink-feast', ...FIRES]) expect(names.has(n), n).toBe(true);
    for (let k = 1; k <= 12; k++) expect(names.has(`fx-hang-${k}`), `fx-hang-${k}`).toBe(true);
  });

  it('lights the clearing only by its three fires: one flame call each, a marker under each, no plain hearth', async () => {
    const scene = await tile();
    for (const name of FIRES) {
      const part = scene.getObjectByName(name)!;
      const meshes: THREE.Mesh[] = [];
      part.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
      expect(meshes.map((m) => (m.material as THREE.Material).name), name).toEqual(['glow-fire-tongue']);
      expect(scene.getObjectByName(`fx-fire-${name.slice(10)}`)?.parent?.name, name).toBe(name);
    }
    expect(scene.getObjectByName('fx-fire')).toBeUndefined();
    const feast: THREE.Mesh[] = [];
    scene.getObjectByName('sink-feast')!.traverse((o) => { if ((o as THREE.Mesh).isMesh) feast.push(o as THREE.Mesh); });
    expect(feast.map((m) => (m.material as THREE.Material).name)).toEqual(['painted']);
  });

  it('shows the feast and puts it out three times, its fires burning only while it stands', () => {
    const at = (t: number, part: string) => kitAt(event.kit, t).get(part) ?? 0;
    const GONE = [0.183, 0.223, 0.265];       // the three darks, then the last for good
    const SHOWN = [0.05, 0.203, 0.244];
    for (const t of GONE) {
      expect(at(t, 'sink-feast'), `feast at ${t}`).toBe(1);
      for (const f of FIRES) expect(at(t, f), `${f} at ${t}`).toBe(0);
    }
    for (const t of SHOWN) {
      expect(at(t, 'sink-feast'), `feast at ${t}`).toBe(0);
      for (const f of FIRES) expect(at(t, f), `${f} at ${t}`).toBe(1);
    }
    for (const t of [0.4, 0.7, 1]) expect([at(t, 'sink-feast'), ...FIRES.map((f) => at(t, f))]).toEqual([1, 0, 0, 0]);
    expect(lightAt(event.light, 0.5).sunIntensity).toBeGreaterThan(0);
  });

  it('hangs twelve bundles at least 0.7 apart, high over the ground, so twelve dwarves do not touch', async () => {
    const scene = await tile();
    scene.updateMatrixWorld(true);
    const points = Array.from({ length: 12 }, (_, k) => scene.getObjectByName(`fx-hang-${k + 1}`)!.getWorldPosition(new THREE.Vector3()));
    // A standing figure's radius in the build's crowding check is 0.82 * 0.3 * scale; the dwarves' scale is about 1.
    const need = 2 * 0.82 * 0.3 * 1.05;
    let nearest = Infinity;
    for (const [i, a] of points.entries()) {
      for (const b of points.slice(i + 1)) nearest = Math.min(nearest, Math.hypot(a.x - b.x, a.z - b.z));
    }
    expect(nearest).toBeGreaterThanOrEqual(0.7);
    expect(nearest).toBeGreaterThan(need);
    for (const p of points) {
      expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeLessThan(7);
      expect(p.y).toBeGreaterThan(1.8);
    }
  });

  it('keeps every trunk and crown on the tile', async () => {
    const scene = await tile();
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene.getObjectByName('mirkwood') ?? scene, true);
    expect(Math.max(box.max.x, box.max.z, -box.min.x, -box.min.z)).toBeLessThanOrEqual(7.1);
  });
});
