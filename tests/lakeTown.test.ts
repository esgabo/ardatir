// Lake-town (Esgaroth) on the Long Lake (#276; The Hobbit ch. 10 and 14): one kit for three events.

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
const KIT = 'assets/kits/lake-town/lake-town.glb';
const SET = 'data/models/kits/lake-town/lake-town.glb';
const SAMPLES = Array.from({ length: 1001 }, (_, i) => i / 1000);
const QUARTERS = ['nw', 'n', 'ne', 'w', 'e', 'hall'];

const tile = async () => {
  const bytes = fs.readFileSync(path.join(root, KIT));
  return (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene;
};

describe('the Lake-town kit', () => {
  const [welcome, smaug, after] = ['welcome-at-lake-town', 'death-of-smaug', 'after-the-fire'].map((id) => details.find((d) => d.id === id)!);

  it('is all three events’ set and within the kit budget', () => {
    for (const e of [welcome, smaug, after]) expect(e.set).toBe(SET);
    expect(fs.statSync(path.join(root, KIT)).size).toBeLessThanOrEqual(MODEL_BUDGETS.kits);
  });

  it('has what the stagings name: ground, water, the roof, the bridge, and a quarter that founders over one that burns', async () => {
    const t = await tile();
    const byName = new Map<string, THREE.Object3D>();
    t.traverse((o) => byName.set(o.name, o));
    for (const n of ['terrain', 'walk', 'cover-roof', 'sink-bridge-planks', 'fx-smoke-town', 'burn-hearth']) expect(byName.has(n), n).toBe(true);
    for (const q of QUARTERS) {
      const burn = byName.get(`burn-${q}`);
      expect(burn, `burn-${q}`).toBeDefined();
      expect(burn!.parent?.name, `burn-${q} stands in sink-${q}`).toBe(`sink-${q}`);
      expect(byName.get(`fx-fire-${q}`)?.parent?.name, `fx-fire-${q} burns with its quarter`).toBe(`burn-${q}`);
    }
    expect(byName.get('cover-roof')!.parent?.name).toBe('burn-hall');
    // no plain hearth marker: its light would burn on in the drowned hall
    expect(byName.has('fx-fire')).toBe(false);
    expect(byName.get('fx-fire-hearth')?.parent?.name).toBe('burn-hearth');
  });

  it('sets nothing alight until the fire, and every quarter burns before the end of the death of Smaug', () => {
    for (const q of QUARTERS) {
      expect(kitAt(smaug.kit, 0.2).get(`burn-${q}`) ?? 0, `${q} before the fire`).toBe(0);
      expect(kitAt(smaug.kit, 0.8).get(`burn-${q}`) ?? 0, `${q} at the fall`).toBe(1);
    }
    for (const t of SAMPLES) for (const q of QUARTERS) expect(kitAt(welcome.kit, t).get(`burn-${q}`) ?? 0).toBe(0);
  });

  it('has the hall’s hearth lit for the feast only: out before the welcome’s morning, never after the fall', () => {
    const hearth = (e: typeof welcome, at: number) => kitAt(e.kit, at).get('burn-hearth') ?? 0;
    expect(hearth(welcome, 0.3)).toBe(0);
    expect(hearth(welcome, 0.7)).toBeGreaterThan(0);
    expect(hearth(welcome, 0.9)).toBe(0);
    for (const t of SAMPLES) for (const e of [smaug, after]) expect(hearth(e, t)).toBe(0);
  });

  it('has a camp on the shore for After the Fire alone: tents and low fires at dawn, more shelters in the march', async () => {
    const scene = await tile();
    for (const n of ['sink-camp', 'sink-shelters', 'burn-camp']) expect(scene.getObjectByName(n), n).toBeDefined();
    expect(scene.getObjectByName('fx-fire-camp')?.parent?.name).toBe('burn-camp');
    for (const t of SAMPLES) {
      for (const e of [welcome, smaug]) {
        const at = kitAt(e.kit, t);
        expect([at.get('sink-camp'), at.get('sink-shelters'), at.get('burn-camp') ?? 0], `${e.id} ${t}`).toEqual([1, 1, 0]);
      }
      expect(kitAt(after.kit, t).get('sink-camp') ?? 0).toBe(0);
      expect(kitAt(after.kit, t).get('burn-camp')).toBeGreaterThan(0);
    }
    const march = after.narration.find((n) => n.id === 'march')!.t;
    expect(kitAt(after.kit, march).get('sink-shelters')).toBe(1);
    expect(kitAt(after.kit, 1).get('sink-shelters')).toBe(0);
  });

  it('has no lantern left in the burnt town', async () => {
    const scene = await tile();
    for (let k = 0; k < 4; k++) expect(scene.getObjectByName(`fx-lamp-${k}`)?.parent?.name, `fx-lamp-${k}`).toBe('sink-lanterns');
    for (const t of SAMPLES) expect(kitAt(welcome.kit, t).get('sink-lanterns') ?? 0).toBe(0);
    expect(kitAt(after.kit, 0).get('sink-lanterns')).toBe(1);
  });

  it('cuts the bridge before the warning is over, and has Smaug fall on the quarters round the street', () => {
    expect(kitAt(smaug.kit, 0.1).get('sink-bridge-planks') ?? 0).toBe(0);
    expect(kitAt(smaug.kit, 0.3).get('sink-bridge-planks')).toBe(1);
    expect(kitAt(smaug.kit, 0.8).get('sink-hall') ?? 0).toBe(0);
    expect(kitAt(smaug.kit, 1).get('sink-hall')).toBe(1);
  });

  it('leaves only the piles after the fire: every quarter and the bridge planks are gone from the start', () => {
    for (const part of [...QUARTERS, 'bridge-planks']) expect(kitAt(after.kit, 0).get(`sink-${part}`), part).toBe(1);
    for (const part of QUARTERS) expect(kitAt(after.kit, 0.5).get(`burn-${part}`) ?? 0, `burn-${part} is never lit again`).toBe(0);
  });

  it('lifts the hall’s roof as the company is led in, and leaves it off to see them out in the morning', () => {
    const lifted = (t: number) => welcome.reveal?.filter((k) => k.cover === 'roof').reduce((last, k) => (k.t <= t ? k.amount : last), 0);
    expect(lifted(0.3)).toBe(0);
    expect(lifted(0.7)).toBe(1);
    expect(lifted(0.9)).toBe(1);
  });

  // The camera looks from the south-east, so a house on that side would shut out the street. The market
  // pool is open water, a rectangle of `walk`-less lake in the town, and every quarter stands clear of it.
  it('keeps the market pool open water: nothing is walked on over it and no house is built in it', async () => {
    const t = await tile();
    t.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    const hits: string[] = [];
    const above: THREE.Object3D[] = [];
    t.traverse((o) => { if ((o as THREE.Mesh).isMesh && !o.name.startsWith('cover-')) above.push(o); });
    for (const [x, z] of [[1.4, -3.6], [2.2, -3.0], [3.0, -2.2], [1.5, -2.2]]) {
      ray.set(new THREE.Vector3(x, 5, z), new THREE.Vector3(0, -1, 0));
      const top = ray.intersectObjects(above, true)[0];
      if (top && top.point.y > 0.05) hits.push(`${x},${z} at ${top.point.y.toFixed(2)}`);
    }
    expect(hits).toEqual([]);
  });
});
