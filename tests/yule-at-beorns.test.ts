// "Yule at Beorn's" (#286), read as the site reads it: who is where at each passage (the scene's
// order, docs/ART.md "Lessons from the Unexpected Party"), the snow that comes and goes, the seats,
// the guests from all round, and the road home. Pure samplers on the real staging.

import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { Beast, EventDetail } from '../src/data/types.ts';
import { sampleArmy } from '../src/scene/armies.ts';
import { PHONE_ASPECT, framingAt, framingWidth, inFrame } from '../src/scene/framing.ts';
import { graded, GRADES } from '../src/scene/grade.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { lightAt } from '../src/scene/lighting.ts';
import { revealAt } from '../src/scene/reveal.ts';
import { doorOpen } from '../src/scene/sets.ts';
import { modelAt, onTile, samplePose } from '../src/timeline.ts';
import { expectInFrame, expectNoCrowding, expectOnPhone, expectReadable, expectSeated } from './helpers/scene.ts';
import { onFigure, rgb } from './helpers/light.ts';

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'yule-at-beorns') as EventDetail;

const track = (id: string) => scene.tracks.find((t) => t.characterId === id)!;
const at = (id: string, t: number) => samplePose(track(id), t);
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;

const SAMPLES = Array.from({ length: 2001 }, (_, i) => i / 2000);
const between = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t <= to);
const first = (is: (t: number) => boolean) => SAMPLES.find(is) ?? NaN;
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

const ALL = ['bilbo', 'gandalf', 'beorn'];
// The kit's places (scripts/models/blender/beorn.py).
const GATE = { x: -1.35, z: 4.15 };
const HEAD_SEAT = { x: 3.34, z: -4.0 };
const inHall = (p: { x: number; z: number }) => Math.abs(p.x) < 3.5 && p.z > -5.4 && p.z < -2.6;
const inside = (p: { x: number; z: number }) => p.z < GATE.z;

const ponies = () => scene.beasts ?? [];
const pony = (b: Beast, t: number) => samplePose({ characterId: b.id, keyframes: b.keyframes }, t);
const guests = () => scene.armies ?? [];
/** How much of `part` is sunk away: 1 is gone. */
const sunk = (part: string, t: number) => kitAt(scene.kit, t).get(part);

describe('the order of the scene', () => {
  it('road: Bilbo, Gandalf and Beorn, a man again, come up the lane with three ponies behind', () => {
    for (const id of ALL) {
      expect(at(id, 0).z, `${id} starts outside`).toBeGreaterThan(GATE.z);
      expect(inside(at(id, passage('winter'))), `${id} is in`).toBe(true);
    }
    expect(ponies()).toHaveLength(3);
    for (const b of ponies()) expect(pony(b, 0).z, `${b.id} behind them`).toBeGreaterThan(Math.max(...ALL.map((id) => at(id, 0).z)));
    // one carries the two small chests, and Bilbo's own is a little one
    expect(ponies().filter((b) => /pony-dun-chests\.glb$/.test(b.model))).toHaveLength(1);
    expect(ponies().filter((b) => (b.scale ?? 1) < 1)).toHaveLength(1);
  });

  it('winter: the snow comes down as they stand inside the gate, and then they go in', () => {
    for (const part of ['sink-snow', 'sink-roofsnow']) {
      expect(sunk(part, 0), `${part} on the road`).toBe(1);
      expect(sunk(part, passage('winter') + 0.07), `${part} after`).toBe(0);
      expect(sunk(part, passage('peace')), `${part} lies on`).toBe(0);
    }
    for (const id of ALL) {
      const t = passage('winter') + 0.06;
      expect(inside(at(id, t)) && !inHall(at(id, t)), `${id} in the court`).toBe(true);
      expect(inHall(at(id, passage('yule') + 0.05)), `${id} in the hall`).toBe(true);
    }
  });

  it('yule: the hall opens, Bilbo and Gandalf sit, Beorn plays the host, and guests come', () => {
    const t = passage('yule') + 0.06;
    expect(Object.values(revealAt(scene.reveal, t))).toEqual([1, 1]);
    expectSeated(scene, ['bilbo'], t, passage('peace'), { body: 'hobbit', height: 0.34 });
    expectSeated(scene, ['gandalf'], t, passage('peace'), { body: 'tallfolk', height: 0.34 });
    expectSeated(scene, ['beorn'], t, passage('peace'), { body: 'tallfolk', height: 0.45 });
    expect(apart(at('beorn', t), HEAD_SEAT)).toBeLessThan(0.1);
    expect(guests().length).toBeGreaterThanOrEqual(2);
    for (const a of guests()) {
      expect(a.faction).toBe('woodmen');
      expect(a.unarmed, 'nobody comes armed to a feast').toBe(true);
      expect(onTile(sampleArmy(a, 0)), 'not here before the feast').toBe(false);
      const there = sampleArmy(a, passage('peace'));
      expect(inside(there) && !inHall(there) && !there.moving, 'standing in the court').toBe(true);
    }
  });

  it('peace: the feast goes on', () => {
    for (const t of between(passage('peace'), passage('chief'))) {
      for (const id of ['bilbo', 'beorn']) expect(at(id, t).action, `${id} at ${t}`).toBe('sit');
    }
  });

  it('chief: the guests are gone, spring comes, and the two walk out west, Beorn to the gate', () => {
    const leaves = first((t) => t > passage('chief') && at('bilbo', t).moving);
    const spring = first((t) => t > passage('chief') && sunk('sink-snow', t) === 1);
    expect(spring).toBeLessThan(0.86);
    expect(sunk('sink-roofsnow', 1)).toBe(1);
    expect(leaves).toBeGreaterThan(passage('chief'));
    for (const a of guests()) expect(onTile(sampleArmy(a, spring)), 'gone before the spring').toBe(false);
    for (const id of ['bilbo', 'gandalf']) {
      expect(at(id, 1).z, `${id} is out`).toBeGreaterThan(GATE.z);
      expect(at(id, 1).x, `${id} is going west`).toBeLessThan(GATE.x - 0.5);
    }
    expect(inside(at('beorn', 1))).toBe(true);
    expect(at('beorn', 0.99).moving).toBe(false);
    // the ponies come after
    for (const b of ponies()) expect(first((t) => t > passage('chief') && pony(b, t).moving), b.id).toBeGreaterThan(leaves);
  });

  it('Beorn carries no axe, and none stands by the block', () => {
    for (const t of between(0, 1)) expect(modelAt(track('beorn'), t) ?? '', `${t}`).not.toMatch(/axe/);
    for (const t of [0, 0.5, 1]) expect(sunk('sink-axe', t)).toBe(1);
  });
});

describe('what is seen', () => {
  const NAMED: Record<string, string[]> = { road: ALL, winter: ALL, yule: ALL, peace: ALL, chief: ALL };

  it('names every passage', () => expect(Object.keys(NAMED)).toEqual(scene.narration.map((n) => n.id)));

  it.each(Object.entries(NAMED))('%s: whoever it names is in frame, and whole on a phone', (id, ids) => {
    expectInFrame(scene, passage(id), ids);
    expectOnPhone(scene, passage(id), ids);
  });

  it('the guests are in the shot at the feast', () => {
    // (the window is wider than the promised square: a step more of the lawn shows, above the caption)
    for (const a of guests()) {
      const there = sampleArmy(a, passage('peace'));
      expect(inFrame(framingAt(scene.camera, passage('peace'))!, there.x, there.z, -1.1), `(${there.x}, ${there.z})`).toBe(true);
    }
  });

  it('the feast is bright enough to tell the guests apart, and still a fire on a winter night (#503)', () => {
    for (const t of between(0.46, 0.66)) {
      const light = graded(lightAt(scene.light!, t), GRADES.winter!);
      expect(onFigure(light), `at ${t}`).toBeGreaterThan(0.8);
      expect(light.sunIntensity, 'no sun at night').toBe(0);
      const [r, , b] = rgb(light.fill);
      expect(r, 'firelight is warm').toBeGreaterThan(b);
    }
  });

  it('they are seen going, at the end', () => {
    expectInFrame(scene, 1, ALL);
    expectOnPhone(scene, 1, ALL);
  });
});

describe('what is heard and thought', () => {
  it('the gate is heard only with somebody at it (lesson 2)', () => {
    const doors = scene.sound!.filter((s) => s.cue === 'door');
    expect(doors.length).toBeGreaterThanOrEqual(2);
    for (const s of doors) {
      const near = Math.min(...scene.tracks.map((tr) => apart(samplePose(tr, s.t), GATE)));
      expect(doorOpen(near), `the gate at ${s.t}`).toBeGreaterThan(0);
    }
  });

  it('comes after what it answers (lesson 3)', () => {
    const thought = (id: string, re: RegExp) => first((t) => re.test(at(id, t).thought?.en ?? ''));
    const snow = first((t) => sunk('sink-roofsnow', t) === 0);
    expect(thought('bilbo', /Snow is coming/)).toBeGreaterThan(snow);
    expect(thought('beorn', /Stay the winter/)).toBeGreaterThan(snow);
    expect(thought('bilbo', /Songs, bread/)).toBeGreaterThan(first((t) => at('bilbo', t).action === 'sit'));
    const come = first((t) => guests().length > 0 && guests().every((a) => !sampleArmy(a, t).moving && onTile(sampleArmy(a, t))));
    expect(thought('gandalf', /Guests from every side/)).toBeGreaterThanOrEqual(come);
    expect(thought('bilbo', /Spring already/)).toBeGreaterThan(first((t) => t > passage('chief') && sunk('sink-snow', t) === 1));
    expect(thought('beorn', /Come back/)).toBeGreaterThan(first((t) => t > passage('chief') && at('bilbo', t).z > GATE.z));
  });

  it('can be read muted', () => expectReadable(scene));
});

describe('the figures', () => {
  it('stand clear of one another', () => expectNoCrowding(scene));
});

describe('the feast on a phone', () => {
  it('peace: the phone holds the table, close enough to tell who sits at it', () => {
    for (const t of between(0.6, 0.78)) {
      expect(framingWidth(framingAt(scene.camera, t)!, PHONE_ASPECT)).toBeLessThanOrEqual(5.4 + 1e-9);
      expectOnPhone(scene, t, ALL);
    }
  });
});
