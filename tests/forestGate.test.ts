// The forest gate of Mirkwood (#273; The Hobbit ch. 7): the kit's contract with its event.

import fs from 'node:fs';
import path from 'node:path';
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

  it('shows the packs only from the unloading to the setting off, and the watcher only while the ponies go', () => {
    const at = (t: number, part: string) => kitAt(event.kit, t).get(part) ?? 0;
    expect([at(0.05, 'sink-packs'), at(0.4, 'sink-packs'), at(0.95, 'sink-packs')]).toEqual([1, 0, 1]);
    expect([at(0.1, 'sink-watcher'), at(0.9, 'sink-watcher')]).toEqual([0, 1]);
  });
});
