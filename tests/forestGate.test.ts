// The forest gate of Mirkwood (#273; The Hobbit ch. 7): the kit's contract with its event.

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
const event = buildContent(path.join(root, 'content')).details.find((d) => d.id === 'gandalf-leaves-the-company')!;
const file = path.join(root, 'assets/kits/mirkwood/forest-gate.glb');

describe('the forest gate kit', () => {
  it('is the leave-taking’s set and within the kit budget', () => {
    expect(event.set).toBe('data/models/kits/mirkwood/forest-gate.glb');
    expect(fs.statSync(file).size).toBeLessThanOrEqual(MODEL_BUDGETS.kits);
  });

  it('has the ground to stand on, the path over it, and the two parts the staging shows', async () => {
    const bytes = fs.readFileSync(file);
    const tile = (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene;
    const names = new Set<string>();
    tile.traverse((o) => names.add(o.name));
    for (const n of ['terrain', 'walk', 'sink-packs', 'sink-watcher']) expect(names.has(n)).toBe(true);
  });

  it('puts the packs down at the unloading and takes them up at the setting off, in an instant each', () => {
    const at = (t: number, part: string) => kitAt(event.kit, t).get(part) ?? 0;
    expect([at(0.1, 'sink-packs'), at(0.27, 'sink-packs'), at(0.5, 'sink-packs'), at(0.77, 'sink-packs'), at(0.78, 'sink-packs')])
      .toEqual([1, 0, 0, 0, 1]);
    expect(at(0.1, 'sink-packs') + at(0.27, 'sink-packs')).toBe(1);   // no rise in between
  });

  it('shows Beorn’s shape for the unloading only, not through the edge passage', () => {
    const at = (t: number) => kitAt(event.kit, t).get('sink-watcher') ?? 0;
    expect([at(0.1), at(0.2), at(0.39), at(0.9)]).toEqual([1, 0, 0, 1]);
  });

  it('keeps every rock and crown on the tile', async () => {
    const bytes = fs.readFileSync(file);
    const tile = (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene;
    tile.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(tile.getObjectByName('forest-gate') ?? tile, true);
    expect(Math.max(box.max.x, box.max.z, -box.min.x, -box.min.z)).toBeLessThanOrEqual(7.05);
  });
});
