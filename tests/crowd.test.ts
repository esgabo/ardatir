// Crowds are modelled figures, never blocks (#479): the packed file holds every kind of person, and
// every `armies:` entry of every event is drawn from it, or from the creature built for its kind.

import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { CROWD_CREATURES, CROWD_FILE, CROWD_MODELS, crowdBody, isModelled } from '../src/data/crowd.ts';
import type { ArmyKind } from '../src/data/types.ts';
import { createArmies } from '../src/scene/armies.ts';
import { creatureBody, drawnCorners, FIXED } from '../src/scene/crowd.ts';
import { EAGLE_PARTS, PART, variantMask } from '../src/scene/crowdRig.ts';
import { bodies, dressedArmies, maskOf } from './helpers/crowd.ts';

const built = buildContent(path.join(import.meta.dirname, '../content'));
const factions = new Map(built.index.factions.map((f) => [f.id, f]));
const withArmies = built.details.filter((d) => d.armies?.length);
const kindOf = (faction: string) => factions.get(faction)!.kind as ArmyKind;

describe('the packed crowd', () => {
  it('has every kind of person', () => {
    expect([...bodies.keys()].sort()).toEqual([...CROWD_MODELS].sort());
  });

  it.each([...CROWD_MODELS])('%s: two finishes, a height, a leg, and few enough triangles', (kind) => {
    const body = bodies.get(kind)!;
    const info = body.geometry.getAttribute('aInfo');
    expect(new Set(Array.from({ length: info.count }, (_, i) => info.getZ(i))).size, 'a coat in the faction’s colour and its own').toBe(2);
    expect(body.leg).toBeGreaterThan(0.2);
    expect(body.height).toBeGreaterThan(body.leg * 1.8);
    expect(info.count / 3).toBeLessThan(700);
    body.geometry.computeBoundingBox();
    expect(body.geometry.boundingBox!.min.y).toBeCloseTo(0, 2);
  });

  // A blank face shows on a sentry seen close (review of PR 483). Goblins have their own, yellow.
  it.each(['man', 'elf', 'dwarf', 'hobbit'] as const)('%s: has two dark eyes on its face', (kind) => {
    const { geometry } = bodies.get(kind)!;
    const at = geometry.getAttribute('position'), color = geometry.getAttribute('color'), info = geometry.getAttribute('aInfo');
    const dark = new THREE.Color('#1c1612');
    const eyes = Array.from({ length: at.count }, (_, i) => i).filter((i) => info.getX(i) === PART.head && info.getZ(i) === FIXED
      && Math.hypot(color.getX(i) - dark.r, color.getY(i) - dark.g, color.getZ(i) - dark.b) < 0.003);
    for (const side of [1, -1]) {
      const eye = eyes.filter((i) => at.getX(i) * side > 0.01);
      expect(eye.length, side > 0 ? 'left' : 'right').toBeGreaterThan(0);
      for (const i of eye) expect(at.getZ(i), 'on the front of the head').toBeGreaterThan(0.05);
    }
  });

  it.each([...CROWD_MODELS])('%s: nobody in a crowd is one copy', (kind) => {
    for (const wears of [{}, { unarmed: true }]) {
      const looks = new Set(Array.from({ length: 12 }, (_, k) => drawnCorners(bodies.get(kind)!, variantMask(kind, wears, 0, k)).join()));
      expect(looks.size, JSON.stringify(wears)).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('every crowd of every event', () => {
  it('is looked at', () => expect(withArmies.length).toBeGreaterThanOrEqual(14));

  it.each(withArmies.map((d) => [d.id, d] as const))('%s is drawn as people and creatures', (_id, event) => {
    const armies = event.armies!;
    const people = armies.some((a) => isModelled(crowdBody(kindOf(a.faction))));
    expect(event.crowd, 'the event downloads the people it draws').toBe(people ? `data/models/${CROWD_FILE}` : undefined);
    const made = dressedArmies(armies, factions, new THREE.Group(), 1, { banners: false });
    armies.forEach((a, n) => {
      const body = crowdBody(kindOf(a.faction));
      const figures = made.figures(n);
      expect(figures.length, `${a.faction} is drawn`).toBeGreaterThan(0);
      for (const f of figures) {
        if (f.mesh.userData.crowd === 'sleeper') continue;
        expect(f.mesh.userData.crowd, a.faction).toBe(body);
        if (isModelled(body)) expect(f.mesh.userData.body, 'from the packed file').toBe(bodies.get(body));
        else expect(CROWD_CREATURES).toContain(body);
      }
    });
    // and each is on the screen at some moment
    const seen = new Set<number>();
    for (let t = 0; t <= 1; t += 0.02) {
      made.update(t, 0);
      armies.forEach((_, n) => { if (!seen.has(n) && made.figures(n).some((f) => f.corners().length)) seen.add(n); });
    }
    expect(seen.size).toBe(armies.length);
    for (let n = 0; n < armies.length; n++) {
      for (const f of made.figures(n)) if (isModelled(f.mesh.userData.crowd) && f.corners().length) expect(maskOf(f)).toBeGreaterThan(0);
    }
  });

  it('draws nobody, rather than a stand-in, until the people have arrived', () => {
    for (const event of withArmies) {
      const made = createArmies(event.armies!, factions, new THREE.Group(), 1, { banners: false });
      event.armies!.forEach((a, n) => {
        if (isModelled(crowdBody(kindOf(a.faction))) && a.keyframes[0].action !== 'sleeping') expect(made.figures(n), `${event.id} ${a.faction}`).toEqual([]);
      });
    }
  });
});

// A flight seen from the diorama read as darts (#304): an eagle is broad wings with splayed
// feathers at their tips, a fanned tail and a hooked beak.
describe('the crowd eagle', () => {
  const body = creatureBody('eagle');
  const at = body.geometry.getAttribute('position');
  const info = body.geometry.getAttribute('aInfo');
  const corners = Array.from({ length: at.count }, (_, i) => ({ p: new THREE.Vector3().fromBufferAttribute(at, i), part: info.getX(i), i }));
  const half = Math.max(...corners.map((c) => c.p.x));
  const wing = corners.filter((c) => c.part === EAGLE_PARTS['wing-l'] || c.part === EAGLE_PARTS['wing-r']);

  it('has broad wings, as deep at the middle as a third of their length', () => {
    const middle = wing.filter((c) => c.p.x > half * 0.25 && c.p.x < half * 0.75).map((c) => c.p.z);
    expect(Math.max(...middle) - Math.min(...middle)).toBeGreaterThan(half * 0.33);
  });

  it('spreads separate feathers at each wing tip', () => {
    for (const side of [1, -1]) {
      const tips = new Set(wing.filter((c) => c.p.x * side > half * 0.86).map((c) => c.p.z.toFixed(2)));
      expect(tips.size, side > 0 ? 'left' : 'right').toBeGreaterThanOrEqual(4);
    }
  });

  it('fans its tail behind it and has a hooked yellow beak', () => {
    const tail = corners.filter((c) => c.part === EAGLE_PARTS.body && c.p.z < -0.3);
    expect(Math.max(...tail.map((c) => c.p.x)) - Math.min(...tail.map((c) => c.p.x))).toBeGreaterThan(0.2);
    const color = body.geometry.getAttribute('color'), yellow = new THREE.Color('#e0b040');
    const beak = corners.filter((c) => Math.hypot(color.getX(c.i) - yellow.r, color.getY(c.i) - yellow.g, color.getZ(c.i) - yellow.b) < 0.003);
    expect(beak.length).toBeGreaterThan(0);
    for (const c of beak) expect(c.p.z).toBeGreaterThan(0.25);
    expect(Math.min(...beak.map((c) => c.p.y)), 'curving down').toBeLessThan(0.01);
  });

  it('is still one small mesh', () => expect(at.count / 3).toBeLessThan(80));
});
