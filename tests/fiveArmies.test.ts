// The Battle of Five Armies over the map, as The Hobbit ch. 17 has its end (#219): Thorin sallies at the goblins,
// the company is surrounded, and only then the Eagles come. And on a desktop paused there, the Eagles are not under
// the card.

import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hostAt } from '../src/scene/hosts.ts';
import { content, DESKTOP, DESKTOP_CARD, PHONE, worldPage } from './helpers/worldPage.ts';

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
