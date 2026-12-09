// The map review's failing views (#179), drawn from the real content as a phone shows them: what lies on
// what is measured rather than looked for (tests/helpers/worldPage.ts).

import type * as THREE from 'three';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { NAME_MIN_GAP } from '../src/scene/hosts.ts';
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

  // #237: the road's western end was against the edge of a phone, with no name.
  it.each([['en', 'Bag End', 141], ['es', 'Bolsón Cerrado', 159]] as const)('T.A. 2941 (%s): the Bag End end of the road is on the screen and named', (lang, home, card) => {
    const page = worldPage({ year: 'third-age/2941', lang, widths: { 'Bag End': 46, 'Bolsón Cerrado': 83 }, chrome: { card, clear: [{ x: 0, y: 0, w: PHONE.w, h: 57, marks: true }, { x: 12, y: 64, w: 366, h: card - 64 }, { x: 0, y: 799, w: PHONE.w, h: 45 }] } });
    const name = page.name(home)!;
    expect(name, `named: ${page.names.map((n) => n.text)}`).toBeDefined();
    expect(name.l).toBeGreaterThanOrEqual(0);
    // Its own diamond, whole on the screen: the westernmost mark there is.
    const west = page.diamonds().reduce((a, b) => (b.l < a.l ? b : a));
    expect(west.l).toBeGreaterThanOrEqual(0);
    expect(Math.hypot((name.l + name.r) / 2 - (west.l + west.r) / 2, (name.t + name.b) / 2 - (west.t + west.b) / 2), 'the name is by that mark').toBeLessThan(50);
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
  // (At 0.83 of the Quest of Erebor the wolves run unnamed, so five of the six hosts there are named, #225. At 0.79
  // Dáin's dwarves already stand at their place, so there are four to name, #237.)
  it.each([
    ['the-quest-of-erebor', 0.83, { w: 1280, h: 800 }, 5], ['the-quest-of-erebor', 0.79, PHONE, 4], ['the-fall-of-gondolin', 0.69, PHONE, 3],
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
  type Mark = { visible: boolean; position: THREE.Vector3; element?: { className: string; textContent: string; style: Record<string, string>; kids: { title: string; kids: { className: string; textContent: string }[] }[] } };
  /** The page, its cluster for Minas Tirith, and whether a name there would stand nearer another mark than its own. */
  const city = (lang: 'en' | 'es', focus?: string) => {
    const page = worldPage({ year: 'third-age/3019', lang, focus });
    const camera = page.stage.camera as THREE.OrthographicCamera;
    const objects = page.stage.scene.children as unknown as Mark[];
    const marks = objects.filter((o) => o.visible && o.element?.className.startsWith('world-diamond'));
    // The city's mark is the one standing where its name's own point is (a cluster stands on its heaviest scene).
    const point = objects.find((o) => o.element?.className.startsWith('world-label') && o.element.textContent === 'Minas Tirith')!.position;
    const own = marks.find((o) => Math.hypot(o.position.x - point.x, o.position.z - point.z) < 0.01)!;
    /** The room between a box and a mark, where the mark is drawn. */
    const gap = (box: Box, o: Mark) => {
      const v = o.position.clone().project(camera);
      const x = (v.x * 0.5 + 0.5) * PHONE.w + parseFloat(o.element!.style.marginLeft ?? '0');
      const y = (-v.y * 0.5 + 0.5) * PHONE.h + parseFloat(o.element!.style.marginTop ?? '0');
      return Math.hypot(Math.max(box.l - x, 0, x - box.r), Math.max(box.t - y, 0, y - box.b));
    };
    const name = page.name('Minas Tirith');
    const strays = !!name && marks.some((o) => o !== own && gap(name, o) <= gap(name, own));
    return { name, strays, own: own as Mark | undefined };
  };

  it.each(['en', 'es'] as const)('%s: whatever name it has is by its own mark, and its mark\'s list says it first', (lang) => {
    const { strays, own } = city(lang);
    expect(strays).toBe(false);
    expect(own).toBeDefined();
    expect(own!.element!.kids[1].kids[0]).toMatchObject({ className: 'wd-head', textContent: 'Minas Tirith' });
  });

  // So that the rule is seen to hold of a name too, not only of none: framed on, the city is named.
  it.each(['en', 'es'] as const)('%s: framed on, it is named by its own mark', (lang) => {
    const { name, strays, own } = city(lang, 'minas-tirith');
    expect(own).toBeDefined();
    expect(name).toBeDefined();
    expect(strays).toBe(false);
  });
});

// #212: the same battle as it plays on a phone, from the camera's way in to its leaving the field. The widths are
// the ones Chromium and WebKit (Safari's engine) measured at 390x844: the stage fits with what the page measures,
// not with a guess, and a few pixels decide whether a name has room.
const PLACES = { en: ['Dale', 'The Lonely Mountain'], es: ['Valle', 'La Montaña Solitaria'] } as const;
const HOSTS = {
  en: ['Dwarves of the Iron Hills', 'Elves of Mirkwood', 'Men of Lake-town', "Thorin's Company", 'Goblins of the Misty Mountains', 'The Wargs', 'Eagles of the Misty Mountains', 'Beorn'],
  es: ['Enanos de las Colinas de Hierro', 'Elfos del Bosque Negro', 'Hombres de la Ciudad del Lago', 'La compañía de Thorin', 'Trasgos de las Montañas Nubladas', 'Los wargos', 'Águilas de las Montañas Nubladas', 'Beorn'],
} as const;
const measured = (lang: 'en' | 'es', widths: number[]): Record<string, number> => Object.fromEntries([...PLACES[lang], ...HOSTS[lang]].map((name, i) => [name, widths[i]]));
const MEASURED = {
  Chromium: { en: measured('en', [24, 117, 77, 63, 64, 59, 93, 62, 93, 42]), es: measured('es', [26, 112, 97, 79, 90, 73, 106, 65, 106, 42]) },
  WebKit: { en: measured('en', [25, 119, 75, 62, 62, 58, 91, 61, 91, 41]), es: measured('es', [27, 116, 95, 77, 88, 72, 104, 64, 104, 41]) },
};
/** The same names set a tenth narrower or a twentieth wider: another system's fallback, or its rounding (#219). */
const scaled = (widths: Record<string, number>, by: number): Record<string, number> => Object.fromEntries(Object.entries(widths).map(([name, w]) => [name, Math.round(w * by)]));
const STEP = 0.00025, FROM = 0.804, TO = 0.872;
/** The shortest a name may be on, or off between two showings, in `t`: about two seconds of the telling. */
const BLINK = NAME_MIN_GAP;

/** Every name's showing, sample by sample, as the telling plays from `FROM` to `TO` on a phone. */
function played(lang: 'en' | 'es', widths: Record<string, number>): Map<string, boolean[]> {
  const page = worldPage({ arc: 'the-quest-of-erebor', t: FROM, lang, widths });
  const samples = Math.round((TO - FROM) / STEP) + 1;
  const names = new Map<string, boolean[]>();
  for (let i = 0; i < samples; i++) {
    page.seek(FROM + i * STEP);
    for (const name of page.shown()) {
      if (!names.has(name)) names.set(name, new Array<boolean>(samples).fill(false));
      names.get(name)![i] = true;
    }
  }
  return names;
}

describe.each([
  ['en', 'Chromium', 1], ['es', 'Chromium', 1], ['en', 'WebKit', 1], ['es', 'WebKit', 1],
  ['en', 'Chromium', 0.9], ['es', 'Chromium', 0.9], ['en', 'Chromium', 1.05], ['es', 'Chromium', 1.05],
] as const)('the Battle of Five Armies playing on a phone (%s, %s widths times %f, #212)', (lang, engine, by) => {
  let names: Map<string, boolean[]>;
  beforeAll(() => { names = played(lang, scaled(MEASURED[engine][lang], by)); }, 60_000);

  it('no name blinks: once on, or off between two showings, it stays so for a hundredth of the telling', () => {
    const blinks: string[] = [];
    for (const [name, on] of names) {
      let from = 0;
      for (let i = 1; i <= on.length; i++) {
        if (i < on.length && on[i] === on[from]) continue;
        // What the span cuts off at either end may go on beyond it.
        if (from > 0 && i < on.length && (i - from) * STEP < BLINK - STEP / 2) blinks.push(`${name} ${on[from] ? 'on' : 'off'} at ${(FROM + from * STEP).toFixed(4)} for ${((i - from) * STEP).toFixed(4)}`);
        from = i;
      }
    }
    expect(blinks).toEqual([]);
  });

  it('names the Eagles from their coming (0.842) until the camera is about to leave (0.870)', () => {
    const eagles = names.get(lang === 'en' ? 'Eagles of the Misty Mountains' : 'Águilas de las Montañas Nubladas') ?? [];
    const unnamed: string[] = [];
    for (let i = Math.round((0.842 - FROM) / STEP); i <= Math.round((0.87 - FROM) / STEP); i++) if (!eagles[i]) unnamed.push((FROM + i * STEP).toFixed(4));
    expect(unnamed).toEqual([]);
  });

  // So that neither rule is met by naming less: while the camera holds the field, each army there from its start keeps
  // its name, and at the height of the battle the late comers have theirs as well.
  it('keeps the dwarves, the elves, the men, Thorin\'s company and the goblins named from 0.824 to 0.870', () => {
    const unnamed = HOSTS[lang].slice(0, 5).flatMap((host) => {
      const on = names.get(host) ?? [];
      const gone: number[] = [];
      for (let i = Math.round((0.824 - FROM) / STEP); i <= Math.round((0.87 - FROM) / STEP); i++) if (!on[i]) gone.push(FROM + i * STEP);
      return gone.length ? [`${host}: ${gone[0].toFixed(4)} to ${gone[gone.length - 1].toFixed(4)}`] : [];
    });
    expect(unnamed).toEqual([]);
  });

  it('names all eight hosts once Beorn has come', () => {
    const at = Math.round((0.862 - FROM) / STEP);
    expect(HOSTS[lang].filter((host) => !names.get(host)?.[at])).toEqual([]);
  });
});
