// Gollum's lake and his boats (#271; The Hobbit ch. 5): the boat is a second model of him, which
// vanishes with him, so the kit's moored boats must be shown exactly when it is not on screen.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { modelAt } from '../src/timeline.ts';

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
});
