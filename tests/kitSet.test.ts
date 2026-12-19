// The set burns and sinks its kit's parts (src/scene/sets.ts, #254): the real loader and set on
// the fixture kit (scripts/models/make-test-kit.ts), whose `burn-house` stands at x = 2 with
// flames on its roof and whose `sink-pier` stands at x = -2.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { EventDetail } from '../src/data/types';
import { createDioramaStage } from '../src/scene/dioramaStage';
import { BURN_LIGHT } from '../src/scene/kitState';
import { fireAt, LIGHTS } from '../src/scene/lighting';
import { QUALITIES, QUALITY, RENDER_BUDGETS } from '../src/scene/quality';
import { loadSet } from '../src/scene/sets';

vi.mock('../src/scene/models', async (original) => {
  const real = await original<typeof import('../src/scene/models')>();
  const kits = new Map<string, ReturnType<typeof real.parseModel>>(); // one promise a URL, as the loader's cache has it
  return {
    ...real,
    loadModel: (url: string) => {
      // The fixture kit, or the shipped Bag End: a kit with a hearth and no parts.
      const file = url.endsWith('bag-end.glb') ? '../assets/kits/shire/bag-end.glb'
        : url.endsWith('lake-town.glb') ? '../assets/kits/lake-town/lake-town.glb'
          : url.endsWith('trolls-camp.glb') ? '../assets/kits/trollshaws/trolls-camp.glb' : 'fixtures/kits/burning-test.glb';
      let kit = kits.get(file);
      if (!kit) {
        const b = fs.readFileSync(path.join(import.meta.dirname, file));
        kits.set(file, kit = real.parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer));
      }
      return kit;
    },
  };
});

const day = LIGHTS.morning;
const night = LIGHTS.night;
const parts = (amounts: Record<string, number>) => new Map(Object.entries(amounts));

async function set(quality = QUALITY.high) {
  const inst = await loadSet('burning-test.glb', quality);
  const run = (amounts: Record<string, number> = {}, light = day) => {
    inst.update(light, 1, [], {}, parts(amounts));
    inst.object.updateMatrixWorld(true);
  };
  run();
  return { ...inst, inst, run };
}

const under = (root: THREE.Object3D, name: string) => {
  const out: THREE.Mesh[] = [];
  root.getObjectByName(name)!.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); });
  return out;
};
const material = (root: THREE.Object3D, part: string, name: string) =>
  under(root, part).map((m) => m.material as THREE.MeshStandardMaterial).find((m) => m.name === name)!;
const brightness = (m: THREE.MeshStandardMaterial) => m.color.r + m.color.g + m.color.b;
const bounds = (root: THREE.Object3D, name: string) => new THREE.Box3().setFromObject(root.getObjectByName(name)!, true);
/** Whether three.js would draw it: nothing over it hidden, and its material not switched off. */
const shown = (o: THREE.Object3D) => {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return (o as THREE.Mesh).material === undefined || ((o as THREE.Mesh).material as THREE.Material).visible;
};
const pointLights = (root: THREE.Object3D) => {
  const out: THREE.PointLight[] = [];
  root.traverse((o) => { if ((o as THREE.PointLight).isPointLight) out.push(o as THREE.PointLight); });
  return out;
};
/** The fire's light: the one in the fire's colour. */
const fires = (root: THREE.Object3D) => pointLights(root).filter((l) => l.color.getHexString() === 'ff8a3a');
const lampUnder = (root: THREE.Object3D, marker: string) => pointLights(root.getObjectByName(marker)!)[0];
const puffs = (root: THREE.Object3D) => root.getObjectByName('fx-smoke-house')!.children[0].children;

describe('a set with a part that burns', () => {
  it('stands as built until it burns: no flames, no smoke, no fire light', async () => {
    const s = await set();
    expect(under(s.object, 'flames').some(shown)).toBe(false);
    expect(puffs(s.object).some(shown)).toBe(false);
    expect(fires(s.object).map((l) => l.intensity)).toEqual([0]);
    expect(material(s.object, 'burn-house', 'wall').color.getHexString()).toBe('d8c8a8');
  });

  it('chars the part as it burns, and nothing else of the kit', async () => {
    const s = await set();
    const wall = brightness(material(s.object, 'burn-house', 'wall'));
    const ground = brightness(under(s.object, 'terrain')[0].material as THREE.MeshStandardMaterial);
    s.run({ 'burn-house': 0.5 });
    const half = brightness(material(s.object, 'burn-house', 'wall'));
    s.run({ 'burn-house': 1 });
    const whole = brightness(material(s.object, 'burn-house', 'wall'));
    expect(half).toBeLessThan(wall);
    expect(whole).toBeLessThan(half);
    expect(whole).toBeLessThan(wall * 0.25);
    expect(brightness(under(s.object, 'terrain')[0].material as THREE.MeshStandardMaterial)).toBe(ground);
    // The well shares the house's colour and finish, and stays as it was.
    expect((under(s.object, 'well')[0].material as THREE.MeshStandardMaterial).color.getHexString()).toBe('ffffff');
    expect(material(s.object, 'burn-tree', 'needle').color.getHexString()).toBe('2f4a2a');
  });

  it('grows flames from their base, glowing as it burns', async () => {
    const s = await set();
    s.run({ 'burn-house': 0.25 });
    const [flame] = under(s.object, 'flames');
    expect(shown(flame)).toBe(true);
    const small = bounds(s.object, 'flames');
    const dim = (flame.material as THREE.MeshStandardMaterial).emissiveIntensity;
    s.run({ 'burn-house': 1 });
    const full = bounds(s.object, 'flames');
    expect(full.max.y).toBeCloseTo(2, 2); // as built
    expect(full.min.y).toBeCloseTo(1.4, 2);
    expect(small.min.y).toBeCloseTo(full.min.y, 2);
    // a half-burnt part's flames are already most of their height (#290: they must be seen), and still grow
    expect(small.max.y).toBeLessThan(full.max.y - 0.05);
    expect(small.max.y - small.min.y).toBeGreaterThan(0.8 * (full.max.y - full.min.y) * 0.9);
    expect((flame.material as THREE.MeshStandardMaterial).emissiveIntensity).toBeGreaterThan(dim);
    // Flames are the fire, not what burns: they keep their colour and cast no shadow.
    expect((flame.material as THREE.MeshStandardMaterial).color.getHexString()).toBe('ff8a2a');
    expect(flame.castShadow).toBe(false);
  });

  it('smokes as much as it burns', async () => {
    const s = await set();
    s.run({ 'burn-house': 0.25 });
    expect(puffs(s.object)).toHaveLength(QUALITY.high.smokePuffs);
    const [puff] = puffs(s.object) as THREE.Mesh[];
    const [size, thickness] = [puff.scale.x, (puff.material as THREE.Material).opacity];
    s.run({ 'burn-house': 1 });
    expect(shown(puff)).toBe(true);
    expect(puff.scale.x).toBeGreaterThan(size);
    expect((puff.material as THREE.Material).opacity).toBeGreaterThan(thickness);
  });

  it('lights the one fire light at the burning part, and puts the part\'s own lamp out', async () => {
    const s = await set();
    s.run({}, night);
    expect(lampUnder(s.object, 'fx-lamp-house').intensity).toBeGreaterThan(0);
    s.run({ 'burn-house': 1 }, night);
    const [fire, ...more] = fires(s.object);
    expect(more).toEqual([]);
    expect(fire.intensity).toBeGreaterThan(0.55 * BURN_LIGHT); // it flickers below the full
    expect(fire.intensity).toBeLessThanOrEqual(BURN_LIGHT);
    expect(fire.getWorldPosition(new THREE.Vector3()).distanceTo(new THREE.Vector3(2, 1.8, 0))).toBeLessThan(0.01);
    expect(lampUnder(s.object, 'fx-lamp-house').intensity).toBe(0);
    expect(lampUnder(s.object, 'fx-lamp-pier').intensity).toBeGreaterThan(0);
    // Always there, so no material is compiled again when something catches (CLAUDE.md, rehearsal).
    expect(shown(fire)).toBe(true);
  });
});

describe('a set with a hearth and no parts', () => {
  it('keeps its fire as it was: on the hearth\'s marker, by the hour, within its room', async () => {
    const s = await loadSet('bag-end.glb');
    s.update(LIGHTS.firelight, 0, []);
    const [fire, ...more] = fires(s.object);
    expect(more).toEqual([]);
    expect(fire.parent!.name).toBe('fx-fire');
    expect(fire.position.toArray()).toEqual([0, 0, 0]);
    s.object.updateMatrixWorld(true);
    const at = (name: string) => s.object.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
    const expected = fireAt(LIGHTS.firelight, at('fx-fire').distanceTo(at('fx-fire-reach')));
    expect(fire.intensity).toBeCloseTo(expected.intensity * 0.8, 6); // the flicker at ambient 0
    expect(fire.distance).toBeCloseTo(expected.reach, 6);
  });
});

describe('a hearth on a part that sinks', () => {
  // The trolls' fire (#307): burning in Roast Mutton, gone a year on, its light with it.
  it('lights as any hearth while it stands, and goes out with it', async () => {
    const s = await loadSet('trolls-camp.glb');
    const run = (gone: number) => s.update(LIGHTS.day, 0, [], {}, parts({ 'sink-fire': gone }));
    run(0);
    const [fire, ...more] = fires(s.object);
    expect(more).toEqual([]);
    expect(fire.intensity).toBeCloseTo(fireAt(LIGHTS.day).intensity * 0.8, 6); // the flicker at ambient 0
    run(0.75);                                           // half faded (sinkFade)
    expect(fire.intensity).toBeCloseTo(fireAt(LIGHTS.day).intensity * 0.4, 6);
    run(1);
    expect(fire.intensity).toBe(0);
    // Still on screen, so no material is compiled again.
    expect(shown(fire)).toBe(true);
    run(0);
    expect(fire.intensity).toBeGreaterThan(0);
  });
});

describe('a set with a part that sinks', () => {
  it('lowers it by that much of its own height, tilted, still whole half way', async () => {
    const s = await set();
    const built = bounds(s.object, 'sink-pier');
    s.run({ 'sink-pier': 0.5 });
    const half = bounds(s.object, 'sink-pier');
    const drop = built.getCenter(new THREE.Vector3()).y - half.getCenter(new THREE.Vector3()).y;
    expect(drop).toBeCloseTo(0.5 * (built.max.y - built.min.y), 1);
    // Tilted: its top no longer level, so its box is taller than it was.
    expect(half.max.y - half.min.y).toBeGreaterThan(built.max.y - built.min.y + 0.03);
    // It stays where it stood: a part is not swung about the middle of the tile.
    expect(half.getCenter(new THREE.Vector3()).x).toBeCloseTo(built.getCenter(new THREE.Vector3()).x, 1);
    for (const m of under(s.object, 'sink-pier')) {
      expect(shown(m)).toBe(true);
      expect((m.material as THREE.Material).opacity).toBe(1);
    }
  });

  it('fades it as it goes under, and takes its lamp and shadow with it', async () => {
    const s = await set();
    s.run({ 'sink-pier': 0.75 }, night);
    for (const m of under(s.object, 'sink-pier')) {
      expect((m.material as THREE.Material).opacity).toBeCloseTo(0.5, 6);
      expect((m.material as THREE.Material).transparent).toBe(true);
      expect(m.castShadow).toBe(false);
    }
    s.run({ 'sink-pier': 1 }, night);
    expect(under(s.object, 'sink-pier').some(shown)).toBe(false);
    expect(lampUnder(s.object, 'fx-lamp-pier').intensity).toBe(0);
    // The light itself stays: hiding it would change the lights on screen and recompile them all.
    expect(shown(lampUnder(s.object, 'fx-lamp-pier'))).toBe(true);
  });
});

describe('a part gone from sight', () => {
  // A light more or less on screen compiles every material again, so only surfaces are switched off.
  it('switches off its surfaces alone, hiding no node that could carry a light', async () => {
    const s = await set();
    s.run({ 'burn-house': 0, 'sink-pier': 1 }, night);
    expect(under(s.object, 'sink-pier').every((m) => m.visible)).toBe(true);
    for (const light of pointLights(s.object)) {
      for (let p: THREE.Object3D | null = light; p; p = p.parent) expect(p.visible, p.name).toBe(true);
    }
  });
});

describe('a cover on a part', () => {
  const awning = async () => {
    const s = await set();
    const [mesh] = under(s.object, 'cover-awning');
    const run = (lift: number, sunk: number, times = 1) => {
      for (let i = 0; i < times; i++) s.inst.update(day, 1, [], { awning: lift }, parts({ 'sink-pier': sunk }));
      return [shown(mesh), (mesh.material as THREE.Material).opacity, mesh.castShadow] as const;
    };
    return { run };
  };

  it('is lifted and sunk at once, the fades multiplying, the same however often drawn', async () => {
    const { run } = await awning();
    expect(run(0, 0)).toEqual([true, 1, true]);
    expect(run(0.5, 0)[1]).toBeCloseTo(0.5, 6);
    expect(run(0.5, 0.75)[1]).toBeCloseTo(0.25, 6);
    expect(run(0.5, 0.75, 5)[1]).toBeCloseTo(0.25, 6);
    expect(run(0, 0.75)[1]).toBeCloseTo(0.5, 6);
    expect(run(0, 0.75)[2]).toBe(false);
    expect(run(0, 1)[0]).toBe(false);
    expect(run(1, 0)[0]).toBe(false); // lifted clear
    expect(run(0, 0)).toEqual([true, 1, true]);
  });
});

describe('scrubbing', () => {
  const picture = (root: THREE.Object3D) => {
    const out: string[] = [];
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      const m = mesh.material as THREE.MeshStandardMaterial | undefined;
      out.push([o.name, shown(o), mesh.isMesh && mesh.castShadow, ...o.matrixWorld.elements.map((v) => v.toFixed(5)),
        m?.color?.getHexString(), m?.opacity, m?.emissiveIntensity, (o as THREE.PointLight).intensity].join(' '));
    });
    return out;
  };

  it('lands on the same picture, however it got there', async () => {
    const s = await set();
    s.run({ 'burn-house': 0.4, 'sink-pier': 0.3 }, night);
    const first = picture(s.object);
    s.run({ 'burn-house': 1, 'sink-pier': 1 }, night);
    s.run({}, night);
    s.run({ 'burn-house': 0.4, 'sink-pier': 0.3 }, night);
    expect(picture(s.object)).toEqual(first);
  });

  it('leaves the cached kit as it was, for the next scene that loads it', async () => {
    const burnt = await set();
    burnt.run({ 'burn-house': 1, 'sink-pier': 1 });
    const next = await set();
    expect(material(next.object, 'burn-house', 'wall').color.getHexString()).toBe('d8c8a8');
    expect(bounds(next.object, 'sink-pier').max.y).toBeCloseTo(0.6, 2);
    expect(under(next.object, 'sink-pier').every(shown)).toBe(true);
  });
});

/** What three.js would submit for one frame: a call for each shown thing, one more into the shadow map. */
function drawCalls(scene: THREE.Object3D, shadows: boolean): number {
  let calls = 0;
  scene.traverseVisible((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !(mesh.material as THREE.Material).visible) return;
    if (mesh.isMesh) calls += 1 + (shadows && mesh.castShadow ? 1 : 0);
    else if ((o as THREE.Points).isPoints || (o as THREE.Sprite).isSprite) calls += 1;
  });
  return calls;
}

describe('the diorama of a burning event', () => {
  const event = {
    id: 'x', place: 'trollshaws', set: 'data/models/burning-test.glb', durationSeconds: 20, tracks: [],
    kit: [
      { t: 0.2, part: 'burn-house', amount: 0 }, { t: 0.6, part: 'burn-house', amount: 1 },
      { t: 0.2, part: 'burn-tree', amount: 0 }, { t: 0.6, part: 'burn-tree', amount: 1 },
      { t: 0.6, part: 'sink-pier', amount: 0 }, { t: 0.9, part: 'sink-pier', amount: 1 },
    ],
  } as unknown as EventDetail;

  it.each(QUALITIES)('drives its set from `kit` at each t, within the draw calls of %s', async (q) => {
    const stage = createDioramaStage(event, new Map(), 'en', new Map(), { ...QUALITY[q], contactShadows: false }); // no canvas here
    await stage.ready;
    const set = stage.scene.getObjectByName('set')!;
    let most = 0;
    for (let i = 0; i <= 100; i++) {
      stage.update(i / 100, 1, 20);
      most = Math.max(most, drawCalls(stage.scene, QUALITY[q].shadows));
    }
    expect(under(set, 'sink-pier').some(shown)).toBe(false); // at t = 1 the pier is under
    expect(under(set, 'flames').every(shown)).toBe(true);
    expect(most).toBeLessThanOrEqual(RENDER_BUDGETS[q].drawCalls);
    stage.dispose();
  });
});

// Lake-town's steam (#299): where the dragon goes into the lake, what rises is not smoke.
describe('a steam marker on a burning part', () => {
  it('rises pale and higher than the part\'s own reek', async () => {
    const inst = await loadSet('lake-town.glb', QUALITY.high);
    const puff = (marker: string) => inst.object.getObjectByName(marker)!.children[0].children[QUALITY.high.smokePuffs - 1] as THREE.Mesh;
    const at = (amounts: Record<string, number>) => { inst.update(night, 1, [], {}, parts(amounts)); inst.object.updateMatrixWorld(true); };
    at({});
    for (const m of ['fx-smoke-steam-a', 'fx-smoke-steam-b']) expect(shown(puff(m)), m).toBe(false);
    at({ 'burn-steam': 1, 'burn-n': 1 });
    const steam = puff('fx-smoke-steam-a'), reek = puff('fx-smoke-town');
    const colour = (p: THREE.Mesh) => brightness(p.material as THREE.MeshStandardMaterial);
    expect(shown(steam)).toBe(true);
    expect(colour(steam)).toBeGreaterThan(colour(reek));
    // white in a night lit by fire, which would tan it: it carries a little light of its own
    expect((steam.material as THREE.MeshStandardMaterial).emissive.getHex()).toBeGreaterThan(0);
    expect((reek.material as THREE.MeshStandardMaterial).emissive.getHex()).toBe(0);
    expect(steam.scale.x).toBeGreaterThan(reek.scale.x);
    expect(steam.position.y).toBeGreaterThan(reek.position.y);
  });
});
