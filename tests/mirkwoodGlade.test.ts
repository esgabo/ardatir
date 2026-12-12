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

  it('has the ground, the elf-path, the feast and twelve hanging points on the bough', async () => {
    const names = new Set<string>();
    (await tile()).traverse((o) => names.add(o.name));
    for (const n of ['terrain', 'walk', 'sink-feast']) expect(names.has(n), n).toBe(true);
    for (let k = 1; k <= 12; k++) expect(names.has(`fx-hang-${k}`), `fx-hang-${k}`).toBe(true);
  });

  it('draws the feast as two calls, its fires’ light standing under no part', async () => {
    const scene = await tile();
    const feast = scene.getObjectByName('sink-feast')!;
    const meshes: THREE.Mesh[] = [];
    feast.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
    expect(meshes.map((m) => (m.material as THREE.Material).name).sort()).toEqual(['glow-fire-tongue', 'painted']);
    const hearth = scene.getObjectByName('fx-fire')!;
    for (let p: THREE.Object3D | null = hearth; p; p = p.parent) expect(p.name.startsWith('sink-')).toBe(false);
  });

  it('shows the feast and goes under each time the dwarves reach it, and the fire is the light while it stands', () => {
    const gone = (t: number) => kitAt(event.kit, t).get('sink-feast') ?? 0;
    expect([0.05, 0.19, 0.215, 0.24, 0.27, 0.6, 1].map(gone)).toEqual([0, 0, 1, 0, 1, 1, 1]);
    const hearth = (t: number) => lightAt(event.light, t).hearth;
    expect(hearth(0.19)).toBe(1);
    expect(hearth(0.215)).toBe(1);   // night keeps its own fire; the lamps decide the dark, not the hearth
    expect(lightAt(event.light, 0.19).lamps).toBeLessThan(lightAt(event.light, 0.215).lamps);
    expect(lightAt(event.light, 0.5).sunIntensity).toBeGreaterThan(0);
  });

  it('keeps every trunk and crown on the tile', async () => {
    const scene = await tile();
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene.getObjectByName('mirkwood') ?? scene, true);
    expect(Math.max(box.max.x, box.max.z, -box.min.x, -box.min.z)).toBeLessThanOrEqual(7.1);
  });
});
