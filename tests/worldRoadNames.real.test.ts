// #237: no road runs through a place's name. Held over every year and whole map the site can open, every view an
// event's *World* button opens and both tellings, on a 1280x800 window (sidebar open and shut) and a 390x844
// phone, in both languages, against the roads' own ribbons as drawn. The names' widths are those a browser
// measured (tests/fixtures/worldNameWidths.json); a place added since is guessed.

import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { content, DESKTOP, PHONE, triangleOn, worldPage, type View } from './helpers/worldPage.ts';
import { momentSpan, parseMoment } from '../src/moment.ts';
import { isRegion, mapPoint } from '../src/scene/mapView.ts';
import { scopeAt } from '../src/worldScope.ts';
import { worldLinkFor } from '../src/worldLink.ts';
import type { Lang, MapId } from '../src/data/types.ts';

const MEASURED = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, 'fixtures', 'worldNameWidths.json'), 'utf8')) as Record<string, Record<string, [number, number]>>;
const { index } = content;

// These tests are long and never wait for anything, and Vitest's worker gives up on its own call to the runner
// after a minute without a turn of the event loop: the run fails with every test passing. So each gives it one.
afterEach(() => new Promise<void>((done) => setTimeout(done, 10)));

type Screen = 'desktop' | 'closed' | 'phone';
const SIZES = { desktop: DESKTOP, closed: { w: 1204, h: 800 }, phone: PHONE };
const SCREENS: [Screen, Lang][] = (['desktop', 'closed', 'phone'] as const).flatMap((s) => (['en', 'es'] as const).map((l): [Screen, Lang] => [s, l]));

const widths = (screen: Screen, lang: Lang, map: MapId) => Object.fromEntries(index.places.flatMap((p) => {
  const at = mapPoint(p, map);
  const name = p.name[lang] ?? p.name.en;
  const measured = MEASURED[`${screen === 'phone' ? 'phone' : 'desktop'}/${lang}`][name];
  return at && measured ? [[name, measured[isRegion(at) ? 1 : 0]]] : [];
}));

/** The page's chrome over an atlas, as a browser measured it: the title bar, the card by what it lists, the small print. */
function chrome(screen: Screen, lang: Lang, year: boolean, roads: number): View['chrome'] {
  const es = lang === 'es';
  const { w } = SIZES[screen];
  if (screen === 'phone') {
    const h = roads === 0 ? 32 : roads === 1 || roads > 6 ? 58 : roads === 2 ? 77 : roads === 3 ? (es ? 95 : 77) : 114;
    return { card: 64 + h, clear: [{ x: 0, y: 0, w, h: 57, marks: true }, { x: 12, y: 64, w: 366, h }, { x: 0, y: 799, w, h: 45 }] };
  }
  const h = !year ? (es ? 112 : 94) : roads === 0 ? (es ? 133 : 113) : Math.round((es ? 159 : 140) + (roads > 6 ? 0 : roads - 1) * 18.4);
  return { card: 68 + h, clear: [{ x: 0, y: 0, w, h: 54, marks: true }, { x: 20, y: 68, w: 320, h }] };
}

interface Atlas { map: MapId; year?: string; focus?: string; roads: number }

/** One year for every different thing a map ever shows, and each map with no year. */
function everyAtlas(): Atlas[] {
  const seen = new Map<string, Atlas>();
  for (const { id: map } of content.geographies) {
    seen.set(map, { map, roads: 0 });
    for (const age of index.ages) {
      for (let y = 1; y <= 7500; y++) {
        const moment = parseMoment(`${age.id}/${y}`, index.ages);
        const span = moment && momentSpan(moment, index.ages);
        if (!span) continue;
        const scope = scopeAt(index, map, span);
        if (!scope.roads.length && !scope.diamonds.length) continue;
        const key = `${map}|${scope.roads.map((r) => `${r.id} ${r.legs.map((l) => +l.told).join('')}`).join()}|${scope.diamonds.map((d) => `${d.place}:${d.events.length}`).join()}`;
        if (!seen.has(key)) seen.set(key, { map, year: `${age.id}/${y}`, roads: scope.roads.length });
      }
    }
  }
  return [...seen.values()];
}

const open = (a: Atlas, screen: Screen, lang: Lang) => worldPage({ ...a, lang, size: SIZES[screen], widths: widths(screen, lang, a.map), chrome: chrome(screen, lang, !!a.year, a.roads) });

/**
 * The names a road's ribbon runs through, each a pixel taller than the helper has it (a browser's are 17 and 23).
 * A name on its plate is not run through: the road passes under it (the framed place's own, below).
 */
const crossed = (page: ReturnType<typeof worldPage>) => page.names
  .filter((n) => !n.plated && page.ribbons.some((tri) => triangleOn({ ...n, t: n.t - 1, b: n.b + 1 }, tri)))
  .map((n) => n.text);

/** Every view the *World* button opens from an event: its map and year, framed on its place. */
function everyFocus(): Atlas[] {
  const ctx = { places: index.places, maps: content.geographies.map((g) => g.id), ages: index.ages };
  const seen = new Map<string, Atlas>();
  for (const e of index.events) {
    const to = worldLinkFor(e, ctx);
    if (!to) continue;
    const span = to.where ? momentSpan(parseMoment(to.where, index.ages)!, index.ages) : undefined;
    seen.set(`${to.map} ${to.where} ${to.focus}`, { map: to.map, year: to.where, focus: to.focus, roads: span ? scopeAt(index, to.map, span).roads.length : 0 });
  }
  return [...seen.values()];
}

const atlases = everyAtlas();

describe('no road runs through a name on any year of any map (#237)', () => {
  it('looks at every map, and at years with many roads', () => {
    expect(new Set(atlases.map((a) => a.map))).toEqual(new Set(content.geographies.map((g) => g.id)));
    expect(atlases.length).toBeGreaterThan(40);
    expect(Math.max(...atlases.map((a) => a.roads))).toBeGreaterThan(8);
  });

  it.each(SCREENS)('%s, %s', (screen, lang) => {
    const found: string[] = [];
    for (const a of atlases) {
      const page = open(a, screen, lang);
      for (const name of crossed(page)) found.push(`${a.map} ${a.year ?? 'no year'}: ${name}`);
      for (const n of page.names) if (n.plated) found.push(`${a.map} ${a.year ?? 'no year'}: ${n.text} is on a plate with no place framed`);
      vi.unstubAllGlobals();
    }
    expect(found).toEqual([]);
  }, 60_000);
});

// The place a view was framed on is what the view is for, and often where the roads meet: with a road through
// every spot it could stand in, its name is set on a plate of the map's paper, and the road passes under it.
describe('nor on a view framed on a place, its own name included (#237)', () => {
  const focused = everyFocus();
  it.each(SCREENS)('%s, %s', (screen, lang) => {
    const found: string[] = [], unnamed: string[] = [];
    let plated = 0;
    for (const a of focused) {
      const page = open(a, screen, lang);
      for (const name of crossed(page)) found.push(`${a.map} ${a.year ?? 'no year'} ${a.focus}: ${name}`);
      const place = index.places.find((p) => p.id === a.focus)!;
      const own = page.names.find((n) => n.text === (place.name[lang] ?? place.name.en));
      if (!own) unnamed.push(`${a.map} ${a.year ?? 'no year'} ${a.focus}`);
      for (const n of page.names) if (n.plated && n !== own) found.push(`${a.map} ${a.year ?? 'no year'} ${a.focus}: ${n.text} is on a plate, and is not the framed place`);
      if (own?.plated) plated++;
      vi.unstubAllGlobals();
    }
    expect(focused.length).toBeGreaterThan(60);
    expect(found).toEqual([]);
    expect(unnamed, 'the place the view was framed on is named').toEqual([]);
    expect(plated / focused.length, 'a plate is the last resort').toBeLessThan(0.2);
  }, 120_000);
});

describe('nor while a story is told over the map (#237)', () => {
  const told = content.arcDetails.filter((a) => a.hosts && a.map);
  it.each(SCREENS)('%s, %s', (screen, lang) => {
    const found: string[] = [];
    for (const arc of told) {
      for (let i = 0; i <= 50; i++) {
        const page = worldPage({ arc: arc.id, t: i / 50, lang, size: SIZES[screen], widths: widths(screen, lang, arc.map!) });
        for (const name of crossed(page)) found.push(`${arc.id} ${i / 50}: ${name}`);
        vi.unstubAllGlobals();
      }
    }
    expect(told.length).toBe(2);
    expect(found).toEqual([]);
  }, 120_000);
});

// So the rule is not met by naming less: the names the issue was about are still there, off the roads.
describe('the names that had a road through them are still read (#237)', () => {
  const named = (year: string, screen: Screen, lang: Lang) => {
    const roads = scopeAt(index, 'middle-earth', momentSpan(parseMoment(year, index.ages)!, index.ages)!).roads.length;
    const a = { map: 'middle-earth' as const, year, roads };
    return open(a, screen, lang).names.map((n) => n.text);
  };
  const nameOf = (id: string, lang: Lang) => { const p = index.places.find((x) => x.id === id)!; return p.name[lang] ?? p.name.en; };

  // With the sidebar open the view is too narrow to name Goblin-town apart from the marks round it, as before.
  it.each(SCREENS.filter(([s]) => s !== 'phone'))('T.A. 2941 on a desktop (%s, %s): the Elvenking\'s Halls, and Goblin-town where there is room', (screen, lang) => {
    const names = named('third-age/2941', screen, lang);
    expect(names).toContain(nameOf('elvenking-halls', lang));
    if (screen === 'closed') expect(names).toContain(nameOf('goblin-town', lang));
  });

  it.each(['en', 'es'] as const)('T.A. 3019 on a phone (%s): the Anduin', (lang) => {
    expect(named('third-age/3019', 'phone', lang)).toContain(nameOf('anduin', lang));
  });
});
