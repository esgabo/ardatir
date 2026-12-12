import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build';
import { GRADES, gradeFor, graded } from '../src/scene/grade';
import { lightAt, LIGHTS } from '../src/scene/lighting';
import { framingAt, onScreen, PHONE_ASPECT, PHONE_CHROME } from '../src/scene/framing';
import { onTile, samplePose } from '../src/timeline';

// Look, batch 2 (#420): the two cave scenes lifted a little more than batch 1 lifted night (#393), and a closer phone camera at the forest gate.

const rgb = (c: string) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const lin = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
const lum = (c: number[]) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
/** What reaches a figure, as in tests/lookBatch1.test.ts. */
const onFigure = (l: typeof LIGHTS.night) => l.hemiIntensity * lum(rgb(l.sky)) + l.fillIntensity * lum(rgb(l.fill)) + 0.5 * l.sunIntensity * lum(rgb(l.sun));
const NIGHT_FLOOR = 0.8, FIRE_FLOOR = 0.35; // batch 1's floors, measured before its lift
// Underground, batch 1's night measured 0.84 and firelight 0.42: the caves are lifted by half again above the floors, not only past them.
const CAVE_NIGHT = 1.2, CAVE_FIRE = 0.6;

const built = buildContent('content');
const CAVES = ['riddles-in-the-dark', 'captured-in-goblin-town'];
const detail = (id: string) => built.details.find((d) => d.id === id)!;
const SAMPLES = Array.from({ length: 401 }, (_, i) => i / 400);

describe('the cave grade', () => {
  const cave = GRADES.cave;
  it('lights a figure above batch 1\'s floors, and well short of day', () => {
    expect(onFigure(graded(LIGHTS.night, cave))).toBeGreaterThan(CAVE_NIGHT);
    expect(onFigure(graded(LIGHTS.firelight, cave))).toBeGreaterThan(CAVE_FIRE);
    expect(onFigure(graded(LIGHTS.night, cave))).toBeGreaterThan(NIGHT_FLOOR);
    expect(onFigure(graded(LIGHTS.firelight, cave))).toBeGreaterThan(FIRE_FLOOR);
    expect(onFigure(graded(LIGHTS.night, cave))).toBeLessThan(0.7 * onFigure(LIGHTS.day));
  });
  it('keeps the cave\'s mood: the underground\'s tint, still darker and greyer than open air', () => {
    expect(cave.sun).toBeLessThan(1);
    expect(cave.ambient).toBeLessThan(1);
    expect(cave.saturation).toBeLessThan(1);
    expect(cave.tint).toBe(GRADES.underground.tint);
  });
  it('leaves the underground grade, and so every other cave, as it was', () => {
    expect(GRADES.underground).toEqual({ tint: '#4a4452', amount: 0.32, sun: 0.5, ambient: 0.62, saturation: 0.78, fog: 1.5, fill: 1.9 });
    expect(gradeFor('elvenking-halls')).toBe(GRADES.underground);
  });
});

describe.each(CAVES)('%s', (id) => {
  const ev = detail(id);
  it('asks for the cave grade', () => {
    expect(ev.grade).toBe('cave');
  });
  it('lights a figure above the lifted floors at every moment (firelight is the dimmest it gets)', () => {
    for (const t of SAMPLES) expect(onFigure(graded(lightAt(ev.light, t), GRADES[ev.grade!])), `t ${t}`).toBeGreaterThan(CAVE_FIRE);
    expect(onFigure(graded(lightAt(ev.light, 0), GRADES[ev.grade!]))).toBeGreaterThan(CAVE_NIGHT);
  });
});

describe('gandalf-leaves-the-company on a phone (#420)', () => {
  const ev = detail('gandalf-leaves-the-company');
  // the phone column before this change (staging.yaml's `portrait`, by key time)
  const BEFORE = [{ t: 0, portrait: 5.6 }, { t: 0.12, portrait: 5.2 }, { t: 0.2, portrait: 6.4 }, { t: 0.34, portrait: 6 }, { t: 0.4, portrait: 5.2 }, { t: 0.58, portrait: 5.2 }];
  const wide = (keys: { t: number; portrait: number }[], t: number) => { const [a, b] = [[...keys].reverse().find((k) => k.t <= t)!, keys.find((k) => k.t >= t)!]; return b.t === a.t ? a.portrait : a.portrait + (b.portrait - a.portrait) * (t - a.t) / (b.t - a.t); };
  it('holds a narrower column from the arrival to the warning, the halt a quarter or more tighter', () => {
    for (const k of BEFORE) expect(framingAt(ev.camera, k.t)!.portrait, `t ${k.t}`).toBeLessThan(k.portrait);
    for (const t of [0.4, 0.5, 0.58]) expect(framingAt(ev.camera, t)!.portrait! / wide(BEFORE, t), `t ${t}`).toBeLessThanOrEqual(0.75);
  });
  it('keeps the whole company on the screen while it is on the tile, arrival to the warning', () => {
    for (let i = 0; i <= 580; i += 2) {
      const t = i / 1000, shot = framingAt(ev.camera, t)!;
      for (const k of ev.tracks) {
        const p = samplePose(k, t);
        if (onTile(p)) expect(onScreen(shot, p.x, p.z, PHONE_ASPECT, 0.3, PHONE_CHROME), `${k.characterId} at ${t}`).toBe(true);
      }
    }
  });
  it('leaves the monitor\'s shot as it was', () => {
    expect(framingAt(ev.camera, 0.45)!.width).toBe(8.8);
    expect(framingAt(ev.camera, 0.2)!.width).toBe(12.5);
  });
});
