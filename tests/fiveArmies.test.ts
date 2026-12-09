// The Battle of Five Armies over the map, as The Hobbit ch. 17 has its end (#219): Thorin sallies at the goblins,
// the company is surrounded, and only then the Eagles come. And on a desktop paused there, the Eagles are not under
// the card.

import * as THREE from 'three';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { hostAt, NAME_MIN_GAP } from '../src/scene/hosts.ts';
import { content, DESKTOP, DESKTOP_CARD, PHONE, triangleOn, worldPage, type Box } from './helpers/worldPage.ts';

afterEach(() => vi.unstubAllGlobals());

const arc = content.arcDetails.find((a) => a.id === 'the-quest-of-erebor')!;
const placeXZ = (id: string) => {
  const map = content.index.places.find((p) => p.id === id)!.map;
  const on = (Array.isArray(map) ? map.find((m) => m.on === arc.map) : map) as { x: number; z: number };
  return { x: on.x, z: on.z };
};
const host = (id: string) => arc.hosts.find((h) => (h.faction ?? h.label?.en) === id)!;
const at = (id: string, t: number) => hostAt(host(id), t, placeXZ);

type Point = { x: number; z: number };
const from = (a: Point, b: Point): Point => ({ x: b.x - a.x, z: b.z - a.z });
const length = (v: Point) => Math.hypot(v.x, v.z);
/** The angle between two ways, in degrees. */
const angle = (a: Point, b: Point) => (Math.acos((a.x * b.x + a.z * b.z) / length(a) / length(b)) * 180) / Math.PI;

const STEP = 0.0001;
const times = (a: number, b: number) => Array.from({ length: Math.round((b - a) / STEP) + 1 }, (_, i) => a + i * STEP);
const first = (a: number, b: number, is: (t: number) => boolean) => times(a, b).find(is)!;

const GATE = placeXZ('erebor');
const COMPANY = 'thorins-company', GOBLINS = 'goblins-of-the-misty-mountains', WOLVES = 'wargs', EAGLES = 'eagles-of-the-misty-mountains';

/** The company out of the gate, and the moment it gets where it is going. */
const sallies = first(0.8, 0.884, (t) => length(from(GATE, at(COMPANY, t))) > 0.001);
const station = at(COMPANY, 0.88);
const arrives = first(sallies, 0.884, (t) => length(from(station, at(COMPANY, t))) < 0.001);
/** The Eagles on the field: within twenty-five miles of the Gate. */
const eagles = first(0.812, 0.884, (t) => length(from(GATE, at(EAGLES, t))) < 2.5);
const beorn = first(0.81, 0.884, (t) => length(from(GATE, at('Beorn', t))) < 2.5);

/** Goblins on one side of the company and wolves on the other, the wolves between it and the Mountain. */
const surrounded = (t: number) => {
  const company = at(COMPANY, t), wolves = from(company, at(WOLVES, t)), goblins = from(company, at(GOBLINS, t));
  return length(goblins) < 0.8 && length(wolves) < 0.8 && angle(goblins, wolves) > 120 && angle(from(company, GATE), wolves) < 60;
};

describe("Thorin's sally goes at the goblins (#219)", () => {
  const enemy = at(GOBLINS, 0.862); // where they stand and fight

  it('ends no further east than before #212, and no further than 0.53 units from the goblins', () => {
    expect(station.x).toBeLessThanOrEqual(74.95);
    expect(length(from(station, enemy))).toBeLessThanOrEqual(0.53);
  });

  it('runs from the Gate toward them, and nearer them all the way', () => {
    expect(angle(from(GATE, station), from(GATE, enemy))).toBeLessThan(15);
    const gaps = times(sallies, arrives).map((t) => length(from(at(COMPANY, t), enemy)));
    expect(gaps.every((gap, i) => i === 0 || gap < gaps[i - 1] + 1e-9)).toBe(true);
    expect(gaps[gaps.length - 1]).toBeLessThan(length(from(GATE, enemy)) - 0.2);
  });
});

describe('the order of ch. 17: the sally, the company surrounded, then the Eagles (#219)', () => {
  const ringed = first(sallies, 0.884, surrounded);

  it('the Eagles keep their time', () => {
    expect(eagles).toBeLessThanOrEqual(0.842);
  });

  // #225: the armies close first. Each is where it first fights, and has stopped there, before Thorin comes out.
  it('the armies close before the company sallies', () => {
    const FIVE = [GOBLINS, WOLVES, 'elves-of-mirkwood', 'men-of-lake-town', 'dwarves-of-the-iron-hills'];
    const closes = Math.max(...FIVE.map((id) => {
      const stands = at(id, sallies);
      const marching = times(0.8, sallies).filter((t) => length(from(stands, at(id, t))) > 0.001);
      return marching.length ? marching.at(-1)! + STEP : 0.8; // one already standing there has closed (Dáin's, #237)
    }));
    expect(sallies - closes).toBeGreaterThanOrEqual(0.001);
    // Where they stopped is where they fight (the wolves leave theirs later, to close the ring).
    for (const id of FIVE.filter((f) => f !== WOLVES)) expect(length(from(at(id, closes), at(id, 0.862))), id).toBeLessThan(0.001);
    // And the battle's own scene lights as they close, so the sally comes after it.
    const lit = arc.scenes.find((s) => s.event === 'battle-of-five-armies')!.t;
    expect(lit).toBeGreaterThanOrEqual(closes - STEP);
    expect(lit).toBeLessThan(sallies);
  });

  it('the company sallies, and is surrounded only once it is out', () => {
    expect(sallies).toBeLessThan(arrives);
    expect(ringed).toBeGreaterThanOrEqual(arrives);
  });

  it('the Eagles come a clear while after the sally, to a company already surrounded', () => {
    expect(eagles - sallies).toBeGreaterThanOrEqual(0.012); // two and a half seconds of the telling
    expect(eagles - arrives).toBeGreaterThanOrEqual(0.005); // and a second after it is out among them
    expect(eagles - ringed).toBeGreaterThanOrEqual(0.001);
    expect(times(ringed, eagles).filter((t) => !surrounded(t))).toEqual([]);
  });

  it('and Beorn comes after them', () => {
    expect(beorn).toBeGreaterThan(eagles);
  });
});

describe("a desktop paused on the battle: the Eagles' mark is clear of the card (#219)", () => {
  it.each(['en', 'es'] as const)('%s: never touched while they are on the map, and well clear while the shot is held', (lang) => {
    const page = worldPage({ arc: arc.id, t: 0.842, lang, size: DESKTOP });
    const camera = page.stage.camera as THREE.OrthographicCamera;
    const mesh = page.stage.scene.getObjectByName(`host:${arc.hosts.indexOf(host(EAGLES))}:flight`) as THREE.Mesh;
    /** The room between the card and the nearest triangle of the mark (its birds, halo and shadow), by their boxes. */
    const room = (): number => {
      const position = mesh.geometry.getAttribute('position'), card = DESKTOP_CARD;
      let least = Infinity;
      for (let v = 0; v < mesh.geometry.drawRange.count; v += 3) {
        const corners = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, v + k).project(camera));
        const xs = corners.map((c) => (c.x * 0.5 + 0.5) * DESKTOP.w), ys = corners.map((c) => (-c.y * 0.5 + 0.5) * DESKTOP.h);
        least = Math.min(least, Math.max(card.x - Math.max(...xs), Math.min(...xs) - (card.x + card.w), card.y - Math.max(...ys), Math.min(...ys) - (card.y + card.h)));
      }
      return least;
    };
    const touching: string[] = [], close: string[] = [];
    let drawn = 0;
    for (let t = 0.812; t <= 0.892; t += 0.00025) {
      page.seek(t);
      if (!mesh.visible) continue;
      drawn++;
      const gap = room();
      if (gap < 1) touching.push(t.toFixed(4));
      if (t >= 0.842 && t <= 0.872 && gap < 8) close.push(t.toFixed(4));
    }
    expect(drawn).toBeGreaterThan(200);
    expect(touching).toEqual([]);
    expect(close).toEqual([]);
  }, 60_000); // every moment of the battle is drawn: a few seconds here, more than vitest's five on CI
});

// The ground by the Gate is steep, so a few miles of it are a long way up the screen: the ring has to be one there.
describe('on the screen the company is ringed too, and the wolves are on no diamond (#219)', () => {
  it.each([['desktop', DESKTOP], ['phone', PHONE]] as const)('%s', (_name, size) => {
    const page = worldPage({ arc: arc.id, t: 0.862, size });
    const camera = page.stage.camera as THREE.OrthographicCamera;
    const onto = (v: THREE.Vector3) => { const p = v.clone().project(camera); return { x: (p.x * 0.5 + 0.5) * size.w, y: (-p.y * 0.5 + 0.5) * size.h }; };
    const objects = page.stage.scene.children as unknown as { element?: { className: string; style: Record<string, string> }; visible: boolean; position: THREE.Vector3 }[];
    /** Every point of a host's drawn mark, on the screen. */
    const drawn = (id: string) => {
      const mesh = page.stage.scene.children.find((o) => o.name.startsWith(`host:${arc.hosts.indexOf(host(id))}:`) && o.visible) as THREE.Mesh;
      const position = mesh.geometry.getAttribute('position');
      return Array.from({ length: mesh.geometry.drawRange.count }, (_, v) => onto(new THREE.Vector3().fromBufferAttribute(position, v)));
    };
    const middle = (points: { x: number; y: number }[]) => ({
      x: (Math.min(...points.map((p) => p.x)) + Math.max(...points.map((p) => p.x))) / 2,
      y: (Math.min(...points.map((p) => p.y)) + Math.max(...points.map((p) => p.y))) / 2,
    });
    const wolves = drawn(WOLVES);
    for (const mark of objects.filter((o) => o.visible && o.element?.className.startsWith('world-diamond'))) {
      const at = onto(mark.position), x = at.x + parseFloat(mark.element!.style.marginLeft ?? '0'), y = at.y + parseFloat(mark.element!.style.marginTop ?? '0');
      expect(wolves.filter((p) => Math.abs(p.x - x) < 11 && Math.abs(p.y - y) < 11)).toEqual([]);
    }
    // The company by its own point on the ground (its mark trails back to the Gate).
    const company = at(COMPANY, 0.862);
    const centre = onto((objects.find((o) => o.element?.className.startsWith('world-host') && Math.hypot(o.position.x - company.x, o.position.z - company.z) < 0.01))!.position);
    const w = middle(wolves), g = middle(drawn(GOBLINS));
    const toWolves = { x: w.x - centre.x, z: w.y - centre.y }, toGoblins = { x: g.x - centre.x, z: g.y - centre.y };
    expect(length(toWolves)).toBeLessThan(80);
    expect(angle(toWolves, toGoblins)).toBeGreaterThan(100);
  });
});

// #225: names as Chromium measured them in a 1280x800 window and on a 390x844 phone.
const NAMES = {
  en: ['Goblins of the Misty Mountains', 'The Wargs', 'Dwarves of the Iron Hills', 'Elves of Mirkwood', 'Men of Lake-town', "Thorin's Company", 'Eagles of the Misty Mountains', 'Beorn'],
  es: ['Trasgos de las Montañas Nubladas', 'Los wargos', 'Enanos de las Colinas de Hierro', 'Elfos del Bosque Negro', 'Hombres de la Ciudad del Lago', 'La compañía de Thorin', 'Águilas de las Montañas Nubladas', 'Beorn'],
} as const;
const WIDTHS = {
  desktop: { en: [97, 65, 80, 66, 67, 62, 97, 44], es: [110, 69, 102, 82, 93, 76, 110, 44] },
  phone: { en: [93, 62, 77, 63, 64, 59, 93, 42], es: [106, 65, 97, 79, 90, 73, 106, 42] },
};
const widthsOf = (screen: 'desktop' | 'phone', lang: 'en' | 'es') => Object.fromEntries(NAMES[lang].map((name, i) => [name, WIDTHS[screen][lang][i]]));
const SCREENS = [['desktop', 'en', DESKTOP], ['desktop', 'es', DESKTOP], ['phone', 'en', PHONE], ['phone', 'es', PHONE]] as const;
/** How far a speck wanders with the idle clock, in pixels, kept to spare. */
const WOBBLE = 2;
const grown = (b: Box, by: number): Box => ({ ...b, l: b.l - by, r: b.r + by, t: b.t - by, b: b.b + by });
const between = (a: number, b: number, step = 0.00025) => Array.from({ length: Math.round((b - a) / step) + 1 }, (_, i) => a + i * step);

describe.each(SCREENS)('the wolves on a %s (%s), through the whole of the held shot (#225)', (screen, lang, size) => {
  /** At every moment: the wolves' drawn triangles on the screen, the diamonds, and the company's name. */
  const frames = () => {
    const page = worldPage({ arc: arc.id, t: 0.824, lang, size, widths: widthsOf(screen, lang) });
    const camera = page.stage.camera as THREE.OrthographicCamera;
    const mesh = page.stage.scene.getObjectByName(`host:${arc.hosts.indexOf(host(WOLVES))}:swarm`) as THREE.Mesh;
    const company = NAMES[lang][5];
    return between(0.824, 0.872).map((t) => {
      page.seek(t);
      const position = mesh.geometry.getAttribute('position');
      const points = Array.from({ length: mesh.geometry.drawRange.count }, (_, v) => {
        const p = new THREE.Vector3().fromBufferAttribute(position, v).project(camera);
        return { x: (p.x * 0.5 + 0.5) * size.w, y: (-p.y * 0.5 + 0.5) * size.h };
      });
      const triangles = Array.from({ length: points.length / 3 }, (_, i) => points.slice(3 * i, 3 * i + 3));
      return { t: t.toFixed(4), points, triangles, diamonds: page.diamonds(), company: page.hostNames().find((n) => n.text === company) };
    });
  };
  let seen: ReturnType<typeof frames>;
  beforeAll(() => { seen = frames(); }, 60_000);

  it('are a body, never a string up the Mountain: no taller than they are wide', () => {
    const strung = seen.filter(({ points }) => {
      const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
      return Math.max(...ys) - Math.min(...ys) > Math.max(...xs) - Math.min(...xs) + 2 * WOBBLE;
    });
    expect(strung.map((f) => f.t)).toEqual([]);
  });

  it('never run across a diamond, the Lonely Mountain\'s or any other', () => {
    expect(seen.every((f) => f.diamonds.length > 0)).toBe(true);
    const crossed = seen.filter((f) => f.diamonds.some((d) => f.triangles.some((tri) => triangleOn(grown(d, WOBBLE), tri))));
    expect(crossed.map((f) => f.t)).toEqual([]);
  });

  it('put no speck under the name of Thorin\'s company', () => {
    expect(seen.filter((f) => f.company).length).toBeGreaterThan(seen.length * 0.9);
    const under = seen.filter((f) => f.company && f.triangles.some((tri) => triangleOn(grown(f.company!, WOBBLE), tri)));
    expect(under.map((f) => f.t)).toEqual([]);
  });
});

// #225: dashing round the company the wolves would lose and find their name; the staging has them run unnamed.
describe('the wolves run unnamed from the valley to their place in the ring (#225)', () => {
  const ringed = first(sallies, 0.884, surrounded);
  const quiet = host(WOLVES).keyframes.find((k) => k.named === false)!.t;
  const back = first(quiet, 0.884, (t) => at(WOLVES, t).named);

  it('is quiet for long enough not to be a blink, and named again once the ring is closed and they stand', () => {
    expect(back - quiet).toBeGreaterThanOrEqual(NAME_MIN_GAP);
    expect(back).toBeGreaterThanOrEqual(ringed);
    expect(back).toBeLessThanOrEqual(eagles);
    expect(length(from(at(WOLVES, back), at(WOLVES, 0.862)))).toBeLessThan(0.001);
  });

  it.each(SCREENS)('on a %s (%s) the marks are drawn all the while, and the name comes back with the ring', (screen, lang, size) => {
    const page = worldPage({ arc: arc.id, t: quiet, lang, size, widths: widthsOf(screen, lang) });
    const mesh = page.stage.scene.getObjectByName(`host:${arc.hosts.indexOf(host(WOLVES))}:swarm`) as THREE.Mesh;
    for (const t of between(quiet + 0.0002, back - 0.0002)) {
      page.seek(t);
      expect(mesh.visible, `t = ${t}`).toBe(true);
      expect(page.shown(), `t = ${t}`).not.toContain(NAMES[lang][1]);
    }
    page.seek(back + 0.001);
    expect(page.shown()).toContain(NAMES[lang][1]);
  });
});

describe("a desktop paused on the battle: the Eagles' name is clear of the card (#225)", () => {
  it.each(['en', 'es'] as const)('%s: named all the while the shot is held, with room under the card', (lang) => {
    const page = worldPage({ arc: arc.id, t: 0.842, lang, size: DESKTOP, widths: widthsOf('desktop', lang) });
    const card = DESKTOP_CARD, eagles = NAMES[lang][6];
    const unnamed: string[] = [], close: string[] = [];
    for (const t of between(0.812, 0.892)) {
      page.seek(t);
      const name = page.hostNames().find((n) => n.text === eagles);
      if (!name) { if (t >= 0.842 && t <= 0.87) unnamed.push(t.toFixed(4)); continue; }
      const room = Math.max(card.x - name.r, name.l - (card.x + card.w), card.y - name.b, name.t - (card.y + card.h));
      if (t <= 0.872 && room < 8) close.push(`${t.toFixed(4)}: ${room.toFixed(1)} px`); // after it the camera is leaving
    }
    expect(unnamed).toEqual([]);
    expect(close).toEqual([]);
  }, 60_000);
});

// #237: the held shot on a phone cut the Eagles at its left edge and Dáin's dwarves at its right.
describe("a phone's held battle shot holds the Eagles' and the Dwarves' marks whole (#237)", () => {
  it.each([
    ['the Eagles, from their coming', EAGLES, 'flight', 0.842],
    ['the Dwarves, from where they stand to fight', 'dwarves-of-the-iron-hills', 'column', 0.8253],
  ] as const)('%s until the camera leaves', (_name, id, mark, since) => {
    const page = worldPage({ arc: arc.id, t: since, size: PHONE });
    const camera = page.stage.camera as THREE.OrthographicCamera;
    const mesh = page.stage.scene.getObjectByName(`host:${arc.hosts.indexOf(host(id))}:${mark}`) as THREE.Mesh;
    const cut: string[] = [];
    for (const t of between(since, 0.872)) {
      page.seek(t);
      expect(mesh.visible, `t = ${t}`).toBe(true);
      const position = mesh.geometry.getAttribute('position');
      const xs = Array.from({ length: mesh.geometry.drawRange.count }, (_, v) => (new THREE.Vector3().fromBufferAttribute(position, v).project(camera).x * 0.5 + 0.5) * PHONE.w);
      const out = Math.max(-Math.min(...xs), Math.max(...xs) - PHONE.w);
      if (out > -2) cut.push(`${t.toFixed(4)}: ${out.toFixed(1)} px`); // two pixels to spare at either side
    }
    expect(cut).toEqual([]);
  }, 60_000);
});
