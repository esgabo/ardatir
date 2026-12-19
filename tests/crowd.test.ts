// Crowds are modelled figures, never blocks (#479): the packed file holds every kind of person, and
// every `armies:` entry of every event is drawn from it, or from the creature built for its kind.

import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { CROWD_CREATURES, CROWD_FILE, CROWD_MODELS, crowdBody, isModelled } from '../src/data/crowd.ts';
import type { ArmyKind } from '../src/data/types.ts';
import { createArmies } from '../src/scene/armies.ts';
import { creatureBody, drawnCorners, FIXED, TINT } from '../src/scene/crowd.ts';
import { EAGLE_PARTS, WOLF_PARTS, PART, variantMask } from '../src/scene/crowdRig.ts';
import { dimness, LIGHTS } from '../src/scene/lighting.ts';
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

// The first wolf read as a plank on posts, its dark head lost among the stones (the review of
// PR 488): a wolf is a deep chest and a narrow waist, a neck that lifts the head, a long bushy
// tail, and a coat darker than the ground it runs on.
describe('the crowd wolf', () => {
  const body = creatureBody('wolf');
  const at = body.geometry.getAttribute('position');
  const info = body.geometry.getAttribute('aInfo');
  const color = body.geometry.getAttribute('color');
  const corners = Array.from({ length: at.count }, (_, i) => ({
    p: new THREE.Vector3().fromBufferAttribute(at, i), part: info.getX(i), finish: info.getZ(i), shade: color.getY(i),
  }));
  const of = (part: number) => corners.filter((c) => c.part === part);
  const trunk = of(WOLF_PARTS.body), head = of(WOLF_PARTS.head);
  const legs = corners.filter((c) => c.part >= WOLF_PARTS.fl);
  const top = (cs: typeof corners) => Math.max(...cs.map((c) => c.p.y));
  const fore = (cs: typeof corners) => Math.max(...cs.map((c) => c.p.z));
  const aft = (cs: typeof corners) => Math.min(...cs.map((c) => c.p.z));
  const wide = (cs: typeof corners) => Math.max(...cs.map((c) => c.p.x)) - Math.min(...cs.map((c) => c.p.x));
  const slice = (z: number) => trunk.filter((c) => Math.abs(c.p.z - z) < 0.02);
  const chest = Math.max(...legs.map((c) => c.p.z)) - 0.04, rump = aft(legs) + 0.04;

  it('tapers from a deep chest to a narrow waist, with haunches behind', () => {
    const waist = (chest + rump) / 2;
    const widest = (from: number) => Math.max(...[-0.03, 0, 0.03].map((d) => (slice(from + d).length ? wide(slice(from + d)) : 0)));
    const narrow = trunk.filter((c) => Math.abs(c.p.z - waist) < 0.05);
    expect(narrow.length, 'a section at the waist').toBeGreaterThan(0);
    expect(widest(chest)).toBeGreaterThan(wide(narrow) * 1.35);
    expect(widest(rump)).toBeGreaterThan(wide(narrow) * 1.1);
  });

  it('lifts its head on a neck, above and ahead of its back, with two pricked ears', () => {
    const back = top(trunk);
    expect(top(head)).toBeGreaterThan(back + 0.13);
    expect(fore(head)).toBeGreaterThan(fore(trunk) + 0.15);
    const tips = head.filter((c) => c.p.y > top(head) - 0.01);
    expect(tips.some((c) => c.p.x > 0.02) && tips.some((c) => c.p.x < -0.02), 'an ear each side').toBe(true);
  });

  it('trails a long tail, bushy and coming to a point', () => {
    const tail = trunk.filter((c) => c.p.z < aft(legs) - 0.04);
    expect(aft(legs) - aft(trunk)).toBeGreaterThan(0.24);
    // fuller half way along than where it leaves the rump
    const length = aft(legs) - aft(trunk), from = (u: number) => tail.filter((c) => Math.abs(c.p.z - (aft(trunk) + length * u)) < length * 0.15);
    expect(wide(from(0.45))).toBeGreaterThan(wide(from(0.95)) * 1.3);
    expect(wide(tail.filter((c) => c.p.z < aft(trunk) + 0.02))).toBeLessThan(0.03);
  });

  it('wears a coat darker than its faction’s colour, paler under the chest and muzzle', () => {
    const coat = corners.filter((c) => c.finish === TINT);
    const back = coat.filter((c) => c.part === WOLF_PARTS.body && c.p.y > 0.24);
    expect(back.length).toBeGreaterThan(0);
    for (const c of back) expect(c.shade).toBeLessThan(0.45);
    expect(Math.max(...coat.map((c) => c.shade))).toBeGreaterThan(0.7);
  });

  // Under the firs at night the dark coat merged with the ground (#313). The wolf alone gives a
  // little of its coat's colour back, and only as the sun goes: by day it would undo the dark coat.
  it('gives a little of its own light back at night, and none by day', () => {
    expect(body.lift).toBeGreaterThan(0.2);
    expect(body.lift).toBeLessThan(0.8);
    for (const other of ['eagle', 'spider'] as const) expect(creatureBody(other).lift ?? 0, other).toBe(0);
    expect(dimness(LIGHTS.night)).toBe(1);
    expect(dimness(LIGHTS.dusk)).toBeGreaterThan(0.3);
    expect(dimness(LIGHTS.evening)).toBe(0);
    expect(dimness(LIGHTS.day)).toBe(0);
    const host = { faction: 'wargs', size: 'small' as const, keyframes: [{ t: 0, x: 0, z: 0 }] };
    const made = createArmies([host], factions, new THREE.Group(), 1, { banners: false, seconds: 60 });
    const uniform = () => {
      const mesh = made.group.getObjectByProperty('isInstancedMesh', true) as THREE.InstancedMesh;
      const material = mesh.material as THREE.MeshStandardMaterial;
      const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: '', fragmentShader: '#include <common>\n#include <emissivemap_fragment>' };
      material.onBeforeCompile(shader as never, undefined as never);
      expect(shader.fragmentShader).toContain('uLift');
      return shader.uniforms.uLift!;
    };
    const lift = uniform();
    made.update(0.5, 0);
    expect(lift.value).toBe(0);
    made.update(0.5, 0, 1);
    expect(lift.value).toBe(body.lift);
  });

  it('is still one small mesh', () => expect(at.count / 3).toBeLessThan(400));
});
