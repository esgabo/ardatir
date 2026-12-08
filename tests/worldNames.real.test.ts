// The map review's failing views (#179), drawn from the real content as a phone shows them: what lies on
// what is measured rather than looked for (tests/helpers/worldPage.ts).

import { afterEach, describe, expect, it, vi } from 'vitest';
import { overlap, PHONE, roadThrough, worldPage, type Box } from './helpers/worldPage.ts';

afterEach(() => vi.unstubAllGlobals());

/** Every name that lies on a diamond or on another name. */
const clashes = ({ names, marks }: { names: Box[]; marks: Box[] }) => names.flatMap((a, i) => [
  ...marks.filter((m) => overlap(a, m)).map(() => `${a.text} on a diamond`),
  ...names.slice(i + 1).filter((b) => overlap(a, b)).map((b) => `${a.text} on ${b.text}`),
]);

describe('the map on a phone, from the real content (#179)', () => {
  it.each([['en', 'Minas Tirith'], ['es', 'Minas Tirith']] as const)('T.A. 3019 framed on Minas Tirith (%s): its name lies on no diamond', (lang, city) => {
    const page = worldPage({ year: 'third-age/3019', focus: 'minas-tirith', lang });
    const name = page.name(city)!;
    expect(name, `named: ${page.names.map((n) => n.text)}`).toBeDefined();
    expect(page.marks.filter((m) => overlap(name, m))).toEqual([]);
  });

  it('T.A. 3019: the south is no blanket of diamonds, and no name lies on one or on another', () => {
    const page = worldPage({ year: 'third-age/3019' });
    expect(page.scope!.diamonds.length).toBeGreaterThan(40);
    expect(page.marks.length).toBeLessThanOrEqual(20);
    expect(clashes(page)).toEqual([]);
  });

  it.each([['en', 'The Lonely Mountain'], ['es', 'La Montaña Solitaria']] as const)('T.A. 2941 (%s): the eastern end of the road is named', (lang, mountain) => {
    const page = worldPage({ year: 'third-age/2941', lang });
    const name = page.name(mountain)!;
    expect(name, `named: ${page.names.map((n) => n.text)}`).toBeDefined();
    expect(name.l).toBeGreaterThanOrEqual(0);
    expect(name.r).toBeLessThan(391); // a margin is set to a whole pixel
  });

  it('the whole map names the Shire, and a sea', () => {
    const names = worldPage({}).names.map((n) => n.text);
    expect(names).toContain('The Shire');
    expect(names).toContain('Belegaer');
  });

  // The review's own case (PR 180): the battle, with the road running in to the Mountain through its name.
  it.each(['en', 'es'] as const)('the Quest of Erebor at the battle (%s): no road runs through a place\'s name', (lang) => {
    const page = worldPage({ arc: 'the-quest-of-erebor', t: 0.85, lang });
    expect(page.name(lang === 'en' ? 'The Lonely Mountain' : 'La Montaña Solitaria')).toBeDefined();
    expect(page.names.filter((n) => roadThrough(n, page.roads)).map((n) => n.text)).toEqual([]);
  });

  // The review of PR 196: hosts' names lay across roads and across other hosts' tails. They keep off both where
  // there is a spot for it; the thickest frames of the battle on a phone have none for some of them.
  it.each([
    ['the-quest-of-erebor', 0.83, { w: 1280, h: 800 }, 6], ['the-quest-of-erebor', 0.79, PHONE, 3], ['the-fall-of-gondolin', 0.69, PHONE, 3],
  ] as const)('%s at %f: no host\'s name lies across a road or a tail', (arc, t, size, named) => {
    const page = worldPage({ arc, t, size });
    expect(page.hosts.length).toBe(named);
    expect(page.hosts.filter((n) => roadThrough(n, page.roads) || roadThrough(n, page.trails)).map((n) => n.text)).toEqual([]);
  });
});
