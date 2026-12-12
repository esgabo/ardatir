// The Elvenking's halls, cellars and water-gate (#275; The Hobbit ch. 8-9): one kit for two events.

import fs from 'node:fs';
import path from 'node:path';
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

  it('lights all three braziers for both events, and has the keys on the table until Bilbo takes them', () => {
    for (const e of events) {
      for (const p of ['burn-brazier-a', 'burn-brazier-b', 'burn-brazier-c']) expect(kitAt(e.kit, 0.5).get(p)).toBe(1);
    }
    const barrels = events[1];
    expect(kitAt(barrels.kit, 0.05).get('sink-keys') ?? 0).toBe(0);
    expect(kitAt(barrels.kit, 0.99).get('sink-keys') ?? 0).toBe(1);
    expect(SAMPLES.some((t) => (kitAt(barrels.kit, t).get('sink-keys') ?? 0) > 0)).toBe(true);
  });
});
