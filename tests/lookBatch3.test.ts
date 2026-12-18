import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build';
import { framingAt, onScreen, PHONE_ASPECT, PHONE_CHROME } from '../src/scene/framing';
import { GRADES, gradeFor, graded } from '../src/scene/grade';
import { lightAt, LIGHTS } from '../src/scene/lighting';
import { samplePose } from '../src/timeline';

// Look, batch 3 (#461): Mirkwood's spiders lifted a little, still a night in a dark wood; the Elvenking closer on a phone.

const rgb = (c: string) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const lin = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
const lum = (c: number[]) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
/** What reaches a figure, as in tests/lookBatch1.test.ts. */
const onFigure = (l: typeof LIGHTS.night) => l.hemiIntensity * lum(rgb(l.sky)) + l.fillIntensity * lum(rgb(l.fill)) + 0.5 * l.sunIntensity * lum(rgb(l.sun));
/** Batch 2 lifted the caves past this (#420). Before this change the spiders' glade measured 0.49 to 0.71, under batch 1's 0.8. */
const FLOOR = 1.2;

const built = buildContent('content');
const detail = (id: string) => built.details.find((d) => d.id === id)!;
const SAMPLES = Array.from({ length: 401 }, (_, i) => i / 400);

describe("the spiders' glade", () => {
  const ev = detail('spiders-of-mirkwood');
  it('lights a figure above the lifted floor at every moment, and stays well short of day', () => {
    const grade = GRADES[ev.grade ?? 'mirkwood']!;
    for (const t of SAMPLES) {
      const lit = onFigure(graded(lightAt(ev.light, t), grade));
      expect(lit, `t ${t}`).toBeGreaterThan(FLOOR);
      expect(lit, `t ${t}`).toBeLessThan(0.75 * onFigure(LIGHTS.day));
    }
  });
  it('is still a night in a dark wood: night light from the dark on, over a dim sky', () => {
    for (const t of SAMPLES.filter((t) => t >= 0.12)) expect(lightAt(ev.light, t).background, `t ${t}`).toBe(LIGHTS.night.background);
    const grade = GRADES[ev.grade ?? 'mirkwood']!;
    expect(grade.tint).toBe(GRADES.mirkwood.tint);
    expect(grade.sun).toBeLessThan(1);
    expect(grade.saturation).toBeLessThan(1);
  });
  it('leaves the Mirkwood grade, and so the forest gate and Dol Guldur, as it was', () => {
    expect(GRADES.mirkwood).toEqual({ tint: '#3f4a33', amount: 0.3, sun: 0.68, ambient: 0.74, saturation: 0.68, fog: 1.9, fill: 1.45 });
    expect(gradeFor('forest-gate')).toBe(GRADES.mirkwood);
  });
});

describe('the Elvenking on a phone', () => {
  const ev = detail('prisoners-of-the-elvenking');
  const [from, to] = [0.415, 0.55];
  it('is a fifth closer or more through the audience, with the king and the twelve on the screen', () => {
    for (let t = from; t <= to; t += 0.005) {
      const shot = framingAt(ev.camera, t)!;
      expect(shot.portrait, `t ${t.toFixed(3)}`).toBeLessThanOrEqual(4.3);          // (it was 5.4)
      for (const track of ev.tracks.filter((k) => !['bilbo', 'thorin'].includes(k.characterId))) {
        const p = samplePose(track, t);
        expect(onScreen(shot, p.x, p.z, PHONE_ASPECT, 0.25, PHONE_CHROME), `${track.characterId} at ${t.toFixed(3)}`).toBe(true);
      }
    }
  });
});
