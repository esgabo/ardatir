import { describe, expect, it } from 'vitest';
import { arcHref, parseRoute, worldHref } from '../src/routes.ts';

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

describe('the world route', () => {
  it('parses #/world/middle-earth/third-age/2941?focus=erebor', () => {
    expect(parseRoute('#/world/middle-earth/third-age/2941?focus=erebor')).toEqual({
      kind: 'world', map: 'middle-earth', where: 'third-age/2941', focus: 'erebor', lang: undefined,
    });
  });

  it('needs only a map: #/world/middle-earth', () => {
    expect(parseRoute('#/world/middle-earth')).toEqual({ kind: 'world', map: 'middle-earth', where: undefined, focus: undefined, lang: undefined });
    expect(parseRoute('#/world/beleriand/')).toMatchObject({ kind: 'world', map: 'beleriand', where: undefined });
  });

  it('ignores the quality a link may carry: it belongs to the renderer', () => {
    expect(parseRoute('#/world/middle-earth?quality=low&lang=es')).toMatchObject({ kind: 'world', map: 'middle-earth', lang: 'es' });
  });

  it('worldHref round-trips with lang=es', () => {
    const h = worldHref('middle-earth', 'third-age/2941', 'es', { focus: 'erebor' });
    expect(h).toBe('#/world/middle-earth/third-age/2941?focus=erebor&lang=es');
    expect(parseRoute(h)).toEqual({ kind: 'world', map: 'middle-earth', where: 'third-age/2941', focus: 'erebor', lang: 'es' });
    expect(worldHref('middle-earth', undefined, 'en')).toBe('#/world/middle-earth');
  });

  it('an unknown map is the front door', () => {
    expect(parseRoute('#/world/narnia/third-age/2941')).toMatchObject({ kind: 'event', eventId: undefined });
    expect(parseRoute('#/world')).toMatchObject({ kind: 'event', eventId: undefined });
    expect(parseRoute('#/world/')).toMatchObject({ kind: 'event', eventId: undefined });
  });

  it('drops a focus that is not an id', () => {
    expect(parseRoute('#/world/middle-earth?focus=../x')).toMatchObject({ kind: 'world', focus: undefined });
  });
});
