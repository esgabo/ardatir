import { describe, expect, it } from 'vitest';
import { arcHref, parseRoute } from '../src/routes.ts';

describe('the arc route', () => {
  it('parses #/arc/the-fall-of-gondolin?t=0.42&lang=es&audio=en', () => {
    expect(parseRoute('#/arc/the-fall-of-gondolin?t=0.42&lang=es&audio=en')).toEqual({
      kind: 'arc', id: 'the-fall-of-gondolin', t: 0.42, lang: 'es', audio: 'en',
    });
  });

  it('clamps t', () => {
    expect(parseRoute('#/arc/x?t=7')).toMatchObject({ kind: 'arc', t: 1 });
    expect(parseRoute('#/arc/x?t=-2')).toMatchObject({ kind: 'arc', t: 0 });
    expect(parseRoute('#/arc/x?t=soon')).toMatchObject({ kind: 'arc', t: undefined });
  });

  it('builds a link that parses back, leaving English out', () => {
    expect(arcHref('the-fall-of-gondolin', 'en')).toBe('#/arc/the-fall-of-gondolin');
    const h = arcHref('the-fall-of-gondolin', 'es', { t: '0.42', audio: 'en' });
    expect(h).toBe('#/arc/the-fall-of-gondolin?t=0.42&audio=en&lang=es');
    expect(parseRoute(h)).toMatchObject({ kind: 'arc', id: 'the-fall-of-gondolin', t: 0.42, lang: 'es', audio: 'en' });
  });
});
