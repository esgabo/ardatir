import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GRADES, gradeFor, graded } from '../src/scene/grade';
import { LIGHTS } from '../src/scene/lighting';

// Look, batch 1 (#393): night a little lighter, a haze under diorama captions, a cooler Yule snow.

const rgb = (c: string) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const lin = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
const lum = (c: number[]) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const contrast = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/** What reaches a figure from the sky, the fill and the sun's share, in the colour it arrives in. */
const onFigure = (l: typeof LIGHTS.night) => l.hemiIntensity * lum(rgb(l.sky)) + l.fillIntensity * lum(rgb(l.fill)) + 0.5 * l.sunIntensity * lum(rgb(l.sun));
/** Below this a figure at night is lost on a phone; a day look is roughly ten times it. Measured before the lift: night 0.61, firelight 0.24; day 1.97. */
const NIGHT_FLOOR = 0.8, FIRE_FLOOR = 0.35;

describe('night scenes', () => {
  it('light a figure above the floor, and stay far from day', () => {
    expect(onFigure(LIGHTS.night)).toBeGreaterThan(NIGHT_FLOOR);
    expect(onFigure(LIGHTS.firelight)).toBeGreaterThan(FIRE_FLOOR);
    expect(onFigure(LIGHTS.night)).toBeLessThan(0.5 * onFigure(LIGHTS.day));
  });
  it('still hold where the place takes light away', () => {
    expect(onFigure(graded(LIGHTS.night, gradeFor('trollshaws')))).toBeGreaterThan(NIGHT_FLOOR * 0.8);
  });
});

describe('caption haze', () => {
  const css = readFileSync('src/style.css', 'utf8');
  it('over a diorama is the map telling\'s own rule', () => {
    const rule = css.split('}').filter((r) => r.includes('rgba(8, 7, 14, 0.8)'))[0];
    expect(rule).toContain('body.telling-open .caption');
    expect(rule).toContain('body.diorama-stage .caption');
  });
  it('keeps words not yet spoken readable over pale ground', () => {
    const alpha = 0.8, dark = [8, 7, 14], pale = rgb('#f4ecd8'), text = [236, 228, 212];
    const behind = dark.map((d, i) => alpha * d + (1 - alpha) * pale[i]);
    const unspoken = text.map((t, i) => 0.35 * t + 0.65 * behind[i]);
    expect(contrast(unspoken, behind)).toBeGreaterThan(2.5); // unspoken words are meant to be dim; the map telling has the same 0.35
    expect(contrast(text, behind)).toBeGreaterThan(7);
  });
});

describe('winter grade', () => {
  const snow = rgb('#eef1f5');
  const tinted = (name: 'shire' | 'winter') => { const g = GRADES[name]; const t = rgb(g.tint); return snow.map((v, i) => v * (1 - g.amount) + t[i] * g.amount); };
  it('leaves snow cooler (blue over red) than the Shire grade', () => {
    const [sr, , sb] = tinted('shire'), [wr, , wb] = tinted('winter');
    expect(wb - wr).toBeGreaterThan(sb - sr);
  });
  it('is what the Yule staging asks for', () => {
    const y = readFileSync('content/events/third-age/2941-12-yule-at-beorns/staging.yaml', 'utf8');
    expect(y).toMatch(/^grade: winter$/m);
  });
});
