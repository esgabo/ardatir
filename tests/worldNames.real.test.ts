// The map review's failing views (#179), drawn from the real content as a phone shows them: what lies on
// what is measured rather than looked for (tests/helpers/worldPage.ts).

import { afterEach, describe, expect, it, vi } from 'vitest';
import { bandOn, DESKTOP, overlap, PHONE, roadThrough, triangleOn, worldPage, type Box } from './helpers/worldPage.ts';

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

  // The review of PR 196: hosts' names lay across roads and across other hosts' tails.
  it.each([
    ['the-quest-of-erebor', 0.83, { w: 1280, h: 800 }, 6], ['the-quest-of-erebor', 0.79, PHONE, 3], ['the-fall-of-gondolin', 0.69, PHONE, 3],
  ] as const)('%s at %f: no host\'s name lies across a road or a tail', (arc, t, size, named) => {
    const page = worldPage({ arc, t, size });
    expect(page.hosts.length).toBe(named);
    expect(page.hosts.filter((n) => roadThrough(n, page.roads) || roadThrough(n, page.trails)).map((n) => n.text)).toEqual([]);
  });
});

// #205: the thick of the battle. From the passage that brings the armies to the one that goes home (which holds
// the `battle` beat, the camera's hold on the field and every host's arrival), a fortieth of the way at a time.
const BATTLE = Array.from({ length: 41 }, (_, i) => 0.804 + 0.002 * i);

describe('the Battle of Five Armies: no host\'s name is crossed by a road or a tail (#205)', () => {
  // The floors are what keeps the rule honest: it must not be met by naming nobody. Counted over these moments
  // before the change (3ab3cda): 214 and 210 on a phone, 232 and 230 on a desktop, many of them crossed.
  it.each([
    ['en', 'phone', PHONE, 205], ['es', 'phone', PHONE, 200], ['en', 'desktop', DESKTOP, 225], ['es', 'desktop', DESKTOP, 220],
  ] as const)('%s on a %s', (lang, _screen, size, floor) => {
    const crossed: string[] = [];
    let named = 0;
    for (const t of BATTLE) {
      const page = worldPage({ arc: 'the-quest-of-erebor', t, lang, size });
      named += page.hosts.length;
      for (const host of page.hosts) {
        if (page.ribbons.some((tri) => triangleOn(host, tri))) crossed.push(`${t.toFixed(3)} ${host.text}: a road`);
        if (bandOn(host, page.bands)) crossed.push(`${t.toFixed(3)} ${host.text}: a tail`);
      }
      vi.unstubAllGlobals();
    }
    expect(crossed).toEqual([]);
    expect(named).toBeGreaterThanOrEqual(floor);
  }, 60_000);

  // The host with most of the field to say about it: its name is there from the moment the armies close until the
  // camera leaves, on the smallest screen.
  it.each([['en', 'Goblins of the Misty Mountains'], ['es', 'Trasgos de las Montañas Nubladas']] as const)('the goblins keep their name through the fight on a phone (%s)', (lang, goblins) => {
    const unnamed = BATTLE.filter((t) => t >= 0.822 && t <= 0.872).filter((t) => {
      const page = worldPage({ arc: 'the-quest-of-erebor', t, lang });
      vi.unstubAllGlobals();
      return !page.hosts.some((h) => h.text === goblins);
    });
    expect(unnamed).toEqual([]);
  }, 60_000);
});

// #205: Minas Tirith on a phone in 3019. Its mark gathers twenty-two scenes among five other marks, and every spot
// clear of them is nearer one of those: a name there would read as theirs, so it waits (CLAUDE.md, Decisions).
describe('T.A. 3019 on a phone: Minas Tirith is never given a name that reads as another mark\'s (#205)', () => {
  it.each(['en', 'es'] as const)('%s: unnamed, with its own mark and list saying it first', (lang) => {
    const page = worldPage({ year: 'third-age/3019', lang });
    expect(page.name('Minas Tirith')).toBeUndefined();
    type Mark = { visible: boolean; element?: { className: string; kids: { title: string; kids: { className: string; textContent: string }[] }[] } };
    const mark = (page.stage.scene.children as unknown as Mark[]).find((o) => o.visible && o.element?.className === 'world-diamond cluster' && o.element.kids[0].title.startsWith('Minas Tirith:'))!;
    expect(mark).toBeDefined();
    expect(mark.element!.kids[1].kids[0]).toMatchObject({ className: 'wd-head', textContent: 'Minas Tirith' });
  });
});
