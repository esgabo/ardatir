// A storm over a diorama (staging `storm`, #383): rain where the staging says it falls, and lightning
// that lights the scene gently enough for anyone to watch.

import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LIGHTS, lightAt, type Light } from '../src/scene/lighting.ts';
import { GRADES, graded } from '../src/scene/grade.ts';
import { createDioramaStage } from '../src/scene/dioramaStage.ts';
import { createRain } from '../src/scene/rain.ts';
import { LIGHTNING_FALL, LIGHTNING_RISE, lightningAt, rainAt, rainDrops, stormLit, struck } from '../src/scene/storm.ts';
import { LIGHT_PRESETS, type EventDetail, type Storm } from '../src/data/types.ts';
import { QUALITIES, QUALITY, RENDER_BUDGETS } from '../src/scene/quality.ts';

const storm: Storm = {
  rain: [{ x: 4, z: 3, rx: 5, rz: 4 }],
  dry: [{ x: 4, z: 3, rx: 2, rz: 1.5 }],
  keys: [{ t: 0, amount: 1 }, { t: 0.4, amount: 1 }, { t: 0.6, amount: 0 }],
  lightning: [0.1, 0.3],
};

const lin = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
const lum = (c: string) => { const n = parseInt(c.slice(1), 16); return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); };

/** The relative luminance of pale stone that faces the sky, the fill and the sun, as three.js lights it (Lambert, no tone mapping). */
const STONE = 0.35;
const stone = (l: Light) => STONE / Math.PI * (l.hemiIntensity * lum(l.sky) + l.fillIntensity * lum(l.fill) + l.sunIntensity * lum(l.sun));
/** WCAG's general flash: a change of a tenth of white's luminance. Under it, no rate of flashing is a hazard. */
const GENERAL_FLASH = 0.1;

describe('rain', () => {
  it('falls as hard as the staging says, eased between its keys, and not at all without a storm', () => {
    expect(rainAt(undefined, 0.2)).toBe(0);
    expect(rainAt(storm, 0)).toBe(1);
    expect(rainAt(storm, 0.4)).toBe(1);
    expect(rainAt(storm, 0.5)).toBeCloseTo(0.5);
    expect(rainAt(storm, 0.6)).toBe(0);
    expect(rainAt(storm, 1)).toBe(0);
  });

  it('lands inside where it rains and outside what is dry, the same every time', () => {
    const drops = rainDrops(storm, 500);
    expect(drops).toHaveLength(500);
    expect(rainDrops(storm, 500)).toEqual(drops);
    const inside = (e: { x: number; z: number; rx: number; rz: number }, p: { x: number; z: number }) => ((p.x - e.x) / e.rx) ** 2 + ((p.z - e.z) / e.rz) ** 2 <= 1;
    for (const d of drops) {
      expect(storm.rain.some((e) => inside(e, d))).toBe(true);
      expect(storm.dry!.some((e) => inside(e, d))).toBe(false);
    }
  });
});

describe('rain over the edge of the tile', () => {
  it('lands only on the tile, all the drops asked for, so none is spent on the air beside it', () => {
    const wide: Storm = { rain: [{ x: 4.6, z: 3.6, rx: 5.6, rz: 5.6 }], keys: storm.keys, lightning: [] };
    const drops = rainDrops(wide, 900);
    expect(drops).toHaveLength(900);
    for (const d of drops) expect(Math.max(Math.abs(d.x), Math.abs(d.z)), `(${d.x.toFixed(2)}, ${d.z.toFixed(2)})`).toBeLessThanOrEqual(7);
  });
});

describe('a dry patch in the picture', () => {
  const inside = (e: { x: number; z: number; rx: number; rz: number }, x: number, z: number) => ((x - e.x) / e.rx) ** 2 + ((z - e.z) / e.rz) ** 2 <= 1;

  it('has no rain drawn across it: a drop in front of it falls from only as high as keeps below it', () => {
    const drops = rainDrops(storm, 600);
    for (const d of drops) {
      expect(d.top).toBeGreaterThanOrEqual(0.5);
      expect(d.top).toBeLessThanOrEqual(3.5);
      // the camera looks along (1, 1, 1): a point `up` over a landing is seen where the ground `up` behind it is
      for (let up = 0; up <= d.top; up += 0.02) expect(inside(storm.dry![0], d.x - up, d.z - up), `(${d.x.toFixed(2)}, ${d.z.toFixed(2)}) at ${up.toFixed(2)}`).toBe(false);
    }
    // behind the patch it falls from the full height
    expect(drops.some((d) => d.x + d.z < 4 && d.top === 3.5)).toBe(true);
    // and in front of it there is still rain, lower
    expect(drops.some((d) => d.x + d.z > 9 && d.top < 2)).toBe(true);
  });

  it('is never fallen into by a streak, at any moment', () => {
    const rain = createRain(storm, 200, () => 0);
    const drops = rainDrops(storm, 200);
    const m = new THREE.Matrix4(), p = new THREE.Vector3();
    for (let s = 0; s < 30; s++) {
      rain.update(1, s * 0.119, 0);
      drops.forEach((d, i) => {
        rain.object.getMatrixAt(i, m);
        expect(p.setFromMatrixPosition(m).y).toBeLessThanOrEqual(d.top + 1e-6);
      });
    }
  });
});

describe('lightning', () => {
  const seconds = (length: number) => (t: number) => t * length;
  const at = (s: number, length = 100) => lightningAt(storm, 0.1 + s / length, seconds(length));

  it('is dark before a strike, one soft pulse, and dark again after it', () => {
    expect(lightningAt(storm, 0, seconds(100))).toBe(0);
    expect(at(-0.01)).toBe(0);
    expect(at(LIGHTNING_RISE)).toBeCloseTo(1);
    expect(at(LIGHTNING_RISE + LIGHTNING_FALL + 0.01)).toBe(0);
    // one pulse: it only rises, then only falls, so a strike never flickers
    const samples = Array.from({ length: 200 }, (_, i) => at(i / 100));
    const peak = samples.indexOf(Math.max(...samples));
    for (let i = 1; i <= peak; i++) expect(samples[i]).toBeGreaterThanOrEqual(samples[i - 1]);
    for (let i = peak + 1; i < samples.length; i++) expect(samples[i]).toBeLessThanOrEqual(samples[i - 1]);
  });

  it('lasts as long in seconds whatever the clock', () => {
    for (const s of [0.05, 0.3, 0.7]) expect(at(s, 40)).toBeCloseTo(at(s, 200), 5);
  });

  it('never rises faster than a soft flash should', () => {
    expect(LIGHTNING_RISE).toBeGreaterThanOrEqual(0.1);
    expect(LIGHTNING_FALL).toBeGreaterThanOrEqual(0.5);
  });

  it('lights the scene without touching the story in the light', () => {
    const night = LIGHTS.night;
    expect(struck(night, 0)).toEqual(night);
    const lit = struck(night, 1);
    for (const k of ['sunIntensity', 'lamps', 'hearth', 'fireflies', 'fogDepth'] as const) expect(lit[k]).toBe(night[k]);
  });

  it('is seen, and never a general flash, in any hour under any grade', () => {
    for (const preset of LIGHT_PRESETS) {
      for (const [name, grade] of Object.entries(GRADES)) {
        const base = graded(LIGHTS[preset], grade);
        const lit = struck(base, 1);
        expect(stone(lit) - stone(base), `${preset}/${name} stone`).toBeLessThan(GENERAL_FLASH);
        expect(lum(lit.background) - lum(base.background), `${preset}/${name} sky`).toBeLessThan(GENERAL_FLASH);
      }
    }
    const cave = graded(LIGHTS.night, GRADES.cave);
    expect(stone(struck(cave, 1)) - stone(cave)).toBeGreaterThan(0.06);
    expect(lum(struck(cave, 1).background) - lum(cave.background)).toBeGreaterThan(0.03);
  });
});

describe('a storm under reduced motion', () => {
  const seconds = (t: number) => t * 100;
  const night = graded(LIGHTS.night, GRADES.cave);

  it('strikes for those who have not asked for less motion, and never for those who have', () => {
    const t = 0.1 + LIGHTNING_RISE / 100;
    expect(stormLit(night, storm, t, seconds, false)).toEqual(struck(night, 1));
    expect(stormLit(night, storm, t, seconds, true)).toEqual(night);
    expect(stormLit(night, undefined, t, seconds, false)).toEqual(night);
  });
});

describe('the flash of a staff under reduced motion', () => {
  const keys = [{ t: 0, preset: 'night' as const }, { t: 0.4, preset: 'night' as const }, { t: 0.5, preset: 'flash' as const }, { t: 0.6, preset: 'night' as const }];

  it('is damped below a general flash, and still seen', () => {
    for (const grade of [GRADES.cave, GRADES.plain]) {
      const night = graded(LIGHTS.night, grade), calm = graded(lightAt(keys, 0.5, true), grade);
      expect(stone(calm) - stone(night)).toBeLessThan(GENERAL_FLASH);
      expect(stone(calm) - stone(night)).toBeGreaterThan(0.02);
      expect(lum(calm.background) - lum(night.background)).toBeLessThan(GENERAL_FLASH);
    }
  });

  it('leaves the flash as it is for everyone else, and every other hour alone', () => {
    expect(lightAt(keys, 0.5)).toEqual(LIGHTS.flash);
    for (const t of [0, 0.2, 0.4, 0.6, 1]) expect(lightAt(keys, t, true)).toEqual(lightAt(keys, t));
  });
});

describe('the rain on the tile', () => {
  /** A step in the ground: 0 west of x = 4, 1 east of it. */
  const ground = (x: number) => (x > 4 ? 1 : 0);
  const make = (count = 300) => createRain(storm, count, ground);
  const places = (rain: ReturnType<typeof make>) => {
    const m = new THREE.Matrix4();
    return Array.from({ length: rain.object.count }, (_, i) => { rain.object.getMatrixAt(i, m); return new THREE.Vector3().setFromMatrixPosition(m); });
  };

  it('is one draw call of as many streaks as the quality asks, casting nothing and hiding nothing', () => {
    const rain = make(123);
    expect(rain.object).toBeInstanceOf(THREE.InstancedMesh);
    expect(rain.object.count).toBe(123);
    expect(Array.isArray(rain.object.material)).toBe(false);
    expect((rain.object.material as THREE.Material).depthWrite).toBe(false);
    expect(rain.object.castShadow).toBe(false);
  });

  it('is there only while it rains', () => {
    const rain = make();
    rain.update(0, 1, 0);
    expect(rain.object.visible).toBe(false);
    rain.update(1, 1, 0);
    expect(rain.object.visible).toBe(true);
    const full = (rain.object.material as THREE.MeshBasicMaterial).opacity;
    rain.update(0.5, 1, 0);
    expect((rain.object.material as THREE.MeshBasicMaterial).opacity).toBeLessThan(full);
  });

  it('falls on the idle seconds, never below the ground it lands on', () => {
    const rain = make();
    rain.update(1, 2, 0);
    const before = places(rain);
    rain.update(1, 2.01, 0);
    const after = places(rain);
    // each has fallen the same 0.06, or has just begun again from the top of its own fall
    rainDrops(storm, rain.object.count).forEach((d, i) => {
      const fell = before[i].y - after[i].y;
      expect(Math.min(Math.abs(fell - 0.06), Math.abs(fell + d.top - 0.06))).toBeLessThan(1e-4);
    });
    for (let s = 0; s < 40; s++) {
      rain.update(1, s * 0.173, 0);
      const drops = rainDrops(storm, rain.object.count);
      places(rain).forEach((p, i) => expect(p.y).toBeGreaterThanOrEqual(ground(drops[i].x) - 1e-6));
    }
    rain.update(1, 2, 0);
    expect(places(rain)).toEqual(before);
  });

  it('falls at half the speed under reduced motion', () => {
    const [a, b] = [make(), make()];
    a.update(1, 3, 0, true);
    b.update(1, 1.5, 0);
    expect(places(a)).toEqual(places(b));
  });

  it('brightens a little as lightning strikes', () => {
    const rain = make();
    const colour = () => (rain.object.material as THREE.MeshBasicMaterial).opacity;
    rain.update(1, 1, 0);
    const dim = colour();
    rain.update(1, 1, 1);
    expect(colour()).toBeGreaterThan(dim);
  });

  it('costs a phone little', () => {
    for (const q of QUALITIES) {
      expect(2 * QUALITY[q].rainStreaks).toBeLessThan(0.01 * RENDER_BUDGETS[q].triangles);
    }
    expect(QUALITY.low.rainStreaks).toBeLessThan(QUALITY.medium.rainStreaks);
    expect(QUALITY.medium.rainStreaks).toBeLessThan(QUALITY.high.rainStreaks);
  });
});

describe('the diorama in a storm', () => {
  const event = { id: 'x', place: 'goblin-town', audioFiles: {}, tracks: [], durationSeconds: 100, light: [{ t: 0, preset: 'night' }], storm } as unknown as EventDetail;
  const make = () => createDioramaStage(event, new Map(), 'en', new Map(), { ...QUALITY.low, contactShadows: false }); // no canvas here
  const rainIn = (stage: ReturnType<typeof make>) => stage.scene.getObjectByName('rain') as THREE.InstancedMesh | undefined;
  const sky = (stage: ReturnType<typeof make>) => `#${(stage.scene.background as THREE.Color).getHexString()}`;
  afterEach(() => vi.unstubAllGlobals());

  it('rains while the storm does, and the sky lights as a strike falls', async () => {
    const stage = make();
    await stage.ready;
    stage.update(0.2, 1, 100);
    expect(rainIn(stage)!.visible).toBe(true);
    expect(rainIn(stage)!.count).toBe(QUALITY.low.rainStreaks);
    const dark = sky(stage);
    stage.update(0.1 + LIGHTNING_RISE / 100, 1, 100);
    expect(lum(sky(stage))).toBeGreaterThan(lum(dark));
    stage.update(0.8, 1, 100);
    expect(rainIn(stage)!.visible).toBe(false);
    stage.dispose();
  });

  it('times a strike by the playhead where it is told it', async () => {
    const stage = make();
    await stage.ready;
    stage.update(0.2, 1, 100);
    const dark = sky(stage);
    // a clock that runs ten times slower here than the event's average: still in the strike
    stage.update(0.1 + 0.05, 1, 100, (t) => t * 10);
    expect(lum(sky(stage))).toBeGreaterThan(lum(dark));
    stage.dispose();
  });

  it('keeps the sky still for a visitor who has asked for less motion', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' }));
    const stage = make();
    await stage.ready;
    stage.update(0.2, 1, 100);
    const dark = sky(stage);
    stage.update(0.1 + LIGHTNING_RISE / 100, 1, 100);
    expect(sky(stage)).toBe(dark);
    expect(rainIn(stage)!.visible).toBe(true); // the rain still falls, more slowly
    stage.dispose();
  });
});
