// "Back in Rivendell" (#285), read as the site reads it: who is where at each passage (the scene's
// order, docs/ART.md "Lessons from the Unexpected Party"), the ponies they lead in, the elves in
// the trees, and what is thought only once there is something to answer. Pure samplers on the real
// staging.

import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { Beast, EventDetail } from '../src/data/types.ts';
import { PHONE_ASPECT, PHONE_CHROME, framingAt, inFrame, onScreen } from '../src/scene/framing.ts';
import { onTile, samplePose } from '../src/timeline.ts';
import { expectInFrame, expectOnPhone, expectReadable, expectSeated } from './helpers/scene.ts';

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'return-to-rivendell') as EventDetail;

const track = (id: string) => scene.tracks.find((t) => t.characterId === id)!;
const at = (id: string, t: number) => samplePose(track(id), t);
const beasts = () => scene.beasts ?? [];
const beastAt = (b: Beast, t: number) => samplePose({ characterId: b.id, keyframes: b.keyframes }, t);
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const endOf = (id: string) => scene.narration[scene.narration.findIndex((n) => n.id === id) + 1]?.t ?? 1;
const SAMPLES = Array.from({ length: 2001 }, (_, i) => i / 2000);
const between = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t <= to);
const first = (is: (t: number) => boolean) => SAMPLES.find(is) ?? NaN;
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const thought = (id: string, re: RegExp) => first((t) => re.test(at(id, t).thought?.en ?? ''));
/** The bench Bilbo dozes on (scripts/models/blender/rivendell.py). */
const BENCH = { x: -0.2, z: 3.1 };

describe('the order of the scene', () => {
  it('arrive: Bilbo and Gandalf come down into the valley leading their tired ponies', () => {
    for (const id of ['bilbo', 'gandalf']) {
      const from = at(id, 0);
      expect(from.x + from.z, `${id} starts out on the path`).toBeGreaterThan(8);
      expect(between(0, endOf('arrive')).some((t) => at(id, t).moving), id).toBe(true);
    }
    expect(beasts()).toHaveLength(3);
    for (const b of beasts()) {
      expect(b.rider, b.id).toBeUndefined();
      const walks = between(0, endOf('arrive')).filter((t) => beastAt(b, t).moving);
      expect(walks.length, b.id).toBeGreaterThan(0);
      for (const t of walks) {
        const near = Math.min(apart(beastAt(b, t), at('bilbo', t)), apart(beastAt(b, t), at('gandalf', t)));
        expect(near, `${b.id} is led at ${t}`).toBeLessThan(2.2);
      }
    }
  });

  it('arrive: the ponies are walked, at a walking pace', () => {
    // a hobbit is 0.82 tall on the tile and 1.05 m in the books (docs/MODELS.md)
    const speeds = beasts().flatMap((b) => b.keyframes.slice(1).flatMap((to, i) => {
      const from = b.keyframes[i];
      const gone = apart(from, to);
      return gone < 1e-3 ? [] : [{ id: b.id, speed: (gone * (1.05 / 0.82)) / ((to.t - from.t) * scene.durationSeconds) }];
    }));
    expect(speeds).toHaveLength(3);
    for (const { id, speed } of speeds) {
      expect(speed, id).toBeGreaterThanOrEqual(1);
      expect(speed, id).toBeLessThanOrEqual(1.6);
    }
  });

  it('arrive: the elves are among the trees, and only watch', () => {
    const elves = scene.armies ?? [];
    expect(elves.length).toBeGreaterThan(0);
    for (const a of elves) {
      expect(a.faction).toBe('elves-of-rivendell');
      for (const k of a.keyframes) expect([k.x, k.z]).toEqual([a.keyframes[0].x, a.keyframes[0].z]);
    }
  });

  it('arrive, tales: the elves who greet and listen are seen, on a phone too, and nobody walks into them', () => {
    for (const t of ['arrive', 'tales'].flatMap((id) => [passage(id), (passage(id) + endOf(id)) / 2])) {
      const shot = framingAt(scene.camera, t);
      const seen = (scene.armies ?? []).map((a) => a.keyframes[0])
        .filter((p) => inFrame(shot, p.x, p.z, 0.6) && onScreen(shot, p.x, p.z, PHONE_ASPECT, 0.6, PHONE_CHROME));
      expect(seen.length, `elves in view at ${t}`).toBeGreaterThan(0);
    }
    // a small block of foot is some 1.8 across and 0.7 deep (src/scene/armies.ts)
    for (const a of scene.armies ?? []) {
      for (const t of between(0, 1)) {
        for (const id of ['bilbo', 'gandalf', 'elrond']) expect(apart(at(id, t), a.keyframes[0]), `${id} at ${t}`).toBeGreaterThan(1);
        for (const b of beasts()) expect(apart(beastAt(b, t), a.keyframes[0]), `${b.id} at ${t}`).toBeGreaterThan(1);
      }
    }
  });

  it('tales: Bilbo sits on the bench and tells it, with Elrond close by to hear', () => {
    expectSeated(scene, ['bilbo'], passage('tales'), passage('home'), { body: 'hobbit', height: 0.345 });
    for (const t of between(passage('tales') + 0.04, endOf('tales'))) {
      expect(at('bilbo', t).action, `${t}`).toBe('sit');
      expect(apart(at('bilbo', t), BENCH), `${t}`).toBeLessThan(0.5);
    }
    expect(apart(at('elrond', endOf('tales') - 0.005), BENCH)).toBeLessThan(2);
    expect(thought('bilbo', /dragon said/)).toBeGreaterThanOrEqual(passage('tales'));
    expect(thought('elrond', /long tale/)).toBeGreaterThan(thought('bilbo', /dragon said/));
  });

  it('drowsy and news: Gandalf and Elrond talk apart, and Bilbo dozes within earshot', () => {
    for (const t of between((passage('drowsy') + endOf('drowsy')) / 2, endOf('news'))) {
      expect(at('bilbo', t).action, `${t}`).toBe('sit');
      for (const id of ['gandalf', 'elrond']) {
        expect(apart(at(id, t), BENCH), `${id} at ${t}`).toBeGreaterThan(2.4);
        expect(at(id, t).moving, `${id} at ${t}`).toBe(false);
      }
      expect(apart(at('gandalf', t), at('elrond', t)), `${t}`).toBeLessThan(1.6);
    }
    expect(between(passage('news'), endOf('news')).some((t) => at('gandalf', t).action === 'talk')).toBe(true);
  });

  it('news: Bilbo hears of the Necromancer after Gandalf speaks of him (lesson 3)', () => {
    expect(thought('gandalf', /Necromancer/)).toBeGreaterThanOrEqual(passage('news'));
    expect(thought('bilbo', /Necromancer/)).toBeGreaterThan(thought('gandalf', /Necromancer/));
    expect(thought('bilbo', /Necromancer/)).toBeLessThan(endOf('news'));
  });

  it('home: Bilbo gets up and sets off toward the west edge', () => {
    expect(thought('bilbo', /my own chair/)).toBeGreaterThanOrEqual(passage('home'));
    expect(between(passage('home'), 1).some((t) => at('bilbo', t).moving)).toBe(true);
    expect(at('bilbo', 1).x).toBeLessThan(-3.5);
  });
});

describe('what is seen', () => {
  const NAMED: Record<string, string[]> = {
    arrive: ['bilbo', 'gandalf'], tales: ['bilbo', 'elrond'], drowsy: ['bilbo', 'gandalf', 'elrond'],
    news: ['bilbo', 'gandalf'], home: ['bilbo'],
  };

  it('names every passage', () => expect(Object.keys(NAMED)).toEqual(scene.narration.map((n) => n.id)));

  it.each(Object.entries(NAMED))('%s: whoever it names is in frame, and whole on a phone', (id, ids) => {
    for (const t of [passage(id), (passage(id) + endOf(id)) / 2]) {
      expectInFrame(scene, t, ids);
      expectOnPhone(scene, t, ids);
    }
  });

  it('Bilbo is followed as he walks away', () => {
    for (const t of between(passage('home'), 1)) {
      expectInFrame(scene, t, ['bilbo']);
      expectOnPhone(scene, t, ['bilbo']);
    }
  });

  it('every shot is written for a phone', () => {
    expect(scene.camera!.length).toBeGreaterThan(0);
    for (const k of scene.camera!) expect(k.portrait, `camera at ${k.t}`).toBeDefined();
  });

  it('everyone is on the tile throughout', () => {
    for (const id of ['bilbo', 'gandalf', 'elrond']) for (const t of between(0, 1)) expect(onTile(at(id, t)), `${id} at ${t}`).toBe(true);
  });
});

describe('what is heard and read', () => {
  // Nobody in the scene can be seen to pour or to clatter a plate, so nothing is heard (lesson 2).
  it('has no sound cue of its own', () => expect(scene.sound ?? []).toEqual([]));
  it('can be read muted', () => expectReadable(scene));
});
