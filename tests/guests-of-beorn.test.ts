// "The Guests of Beorn" (#286), read as the site reads it: who is where at each passage (the
// scene's order, docs/ART.md "Lessons from the Unexpected Party"), the axe left standing, the seats,
// the night, and the two notes from review (#338): nobody is cut off getting up, and nobody turns
// round lying down. Pure samplers on the real staging.

import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { EventDetail } from '../src/data/types.ts';
import { PHONE_ASPECT, framingAt, framingWidth } from '../src/scene/framing.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { LIE_SECONDS } from '../src/scene/sleep.ts';
import { doorOpen } from '../src/scene/sets.ts';
import { headingAt, modelAt, onTile, samplePose } from '../src/timeline.ts';
import { halfWidth } from './helpers/width.ts';
import { expectInFrame, expectNoCrowding, expectOnPhone, expectReadable, expectSeated } from './helpers/scene.ts';

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'guests-of-beorn') as EventDetail;

const track = (id: string) => scene.tracks.find((t) => t.characterId === id)!;
const at = (id: string, t: number) => samplePose(track(id), t);
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const endOf = (id: string) => scene.narration[scene.narration.findIndex((n) => n.id === id) + 1]?.t ?? 1;

const SAMPLES = Array.from({ length: 4001 }, (_, i) => i / 4000);
const between = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t <= to);
const first = (is: (t: number) => boolean) => SAMPLES.find(is) ?? NaN;
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

const KNOTS = [['thorin', 'dori'], ['nori', 'ori'], ['balin', 'dwalin'], ['fili', 'kili'], ['oin', 'gloin'], ['bifur', 'bofur', 'bombur']];
const DWARVES = KNOTS.flat();
const COMPANY = ['gandalf', 'bilbo', ...DWARVES];

// The kit's places (scripts/models/blender/beorn.py).
const GATE = { x: -1.35, z: 4.15 };
const BLOCK = { x: 0.81, z: 0.55 };
const HEAD_SEAT = { x: 3.34, z: -4.0 };
const HALL = { x0: -3.5, x1: 3.5, z0: -5.4, z1: -2.6 };
const inHall = (p: { x: number; z: number }) => p.x > HALL.x0 && p.x < HALL.x1 && p.z > HALL.z0 && p.z < HALL.z1;

/** The chopping block, as the kit builds it (`woodpile`): its radius and height. */
const BLOCK_RADIUS = 0.24, BLOCK_HEIGHT = 0.45;

/** When Beorn leaves his axe standing: the first moment he is drawn without it. */
const putDown = () => first((t) => modelAt(track('beorn'), t) === undefined);

describe('the courtyard', () => {
  // No figure walks through what stands in the court (docs/ART.md, item 2; #309): a straight leg
  // from the gate ran Kíli through Beorn's chopping block.
  it('nobody walks through the chopping block', async () => {
    let passing = 0;
    for (const tr of scene.tracks) {
      const scale = built.index.characters.find((c) => c.id === tr.characterId)!.scale ?? 1;
      const half = await halfWidth(tr.characterId, scale, BLOCK_HEIGHT);
      for (const t of between(0, 1)) {
        const p = samplePose(tr, t);
        if (!onTile(p) || !p.moving) continue;
        const gap = apart(p, BLOCK) - BLOCK_RADIUS;
        if (gap < 1) passing++;
        expect(gap, `${tr.characterId}, ${half.toFixed(2)} to a side, at ${t}`).toBeGreaterThan(half);
      }
    }
    expect(passing, 'walkers pass near it').toBeGreaterThan(0);
  });
});

describe('the night on a phone', () => {
  // The whole hall on a 390 px screen draws a sleeper a few pixels long, and Bilbo, who the passage
  // is about, can't be picked out (docs/ART.md, item 3; #309). The shot comes in on his end of it.
  it('night: the phone holds Bilbo, close enough to tell him from the sleepers', () => {
    for (const t of between(0.7, 0.82)) {
      expect(framingWidth(framingAt(scene.camera, t)!, PHONE_ASPECT), `the ground held at ${t}`).toBeLessThanOrEqual(5.4);
      expectOnPhone(scene, t, ['bilbo']);
    }
  });
});

describe('the order of the scene', () => {
  it('beorn: he is in the courtyard by his block, and Gandalf and Bilbo come in at the gate alone', () => {
    expect(apart(at('beorn', 0), BLOCK)).toBeLessThan(1);
    expect(inHall(at('beorn', 0))).toBe(false);
    for (const id of ['gandalf', 'bilbo']) {
      expect(at(id, 0).z, `${id} starts outside`).toBeGreaterThan(GATE.z);
      expect(at(id, endOf('beorn') - 0.05).z, `${id} is in`).toBeLessThan(2);
    }
    // the dwarves wait out of sight, down the lane, until their turn
    for (const id of DWARVES) for (const t of between(0, passage('tale') - 0.005)) {
      const p = at(id, t);
      expect(onTile(p) && p.z < GATE.z, `${id} at ${t}`).toBe(false);
    }
  });

  it('beorn: his axe is in his hands only while he stands there, and then it stands by the block', () => {
    expect(modelAt(track('beorn'), 0)).toMatch(/beorn-axe\.glb$/);
    expect(putDown()).toBeLessThan(passage('tale'));
    for (const t of between(0, 1)) if (modelAt(track('beorn'), t)) {
      expect(at('beorn', t).moving, `he walks with it at ${t}`).toBe(false);
    }
    // the kit's own axe takes its place in the same instant
    expect(kitAt(scene.kit, putDown() - 0.001).get('sink-axe')).toBe(1);
    expect(kitAt(scene.kit, putDown() + 0.001).get('sink-axe')).toBe(0);
    expect(kitAt(scene.kit, 1).get('sink-axe')).toBe(0);
  });

  it('it is summer the whole way: no snow lies', () => {
    for (const t of [0, 0.5, 1]) for (const part of ['sink-snow', 'sink-roofsnow']) {
      expect(kitAt(scene.kit, t).get(part), `${part} at ${t}`).toBe(1);
    }
  });

  it('tale: Beorn, Gandalf and Bilbo sit outside, and the dwarves come up in knots, Thorin\'s first', () => {
    const t = passage('tale') + 0.03;
    expectSeated(scene, ['gandalf'], t, t, { body: 'tallfolk', height: 0.34 });
    expectSeated(scene, ['bilbo'], t, t, { body: 'hobbit', height: 0.34 });
    expectSeated(scene, ['beorn'], t, t, { body: 'tallfolk', height: 0.46 });
    for (const id of ['beorn', 'gandalf', 'bilbo']) expect(inHall(at(id, t)), id).toBe(false);
    const arrives = (id: string) => first((s) => onTile(at(id, s)) && at(id, s).z < GATE.z);
    const came = KNOTS.map((knot) => knot.map(arrives));
    came.forEach((knot, i) => {
      for (const s of knot) {
        expect(s, KNOTS[i].join()).toBeGreaterThan(passage('tale'));
        expect(s, KNOTS[i].join()).toBeLessThan(passage('welcome'));
      }
      if (i) expect(Math.min(...knot), KNOTS[i].join()).toBeGreaterThan(Math.max(...came[i - 1].filter((_, j) => KNOTS[i - 1][j] !== 'bombur')));
    });
    // Bombur comes with the last two, not left till the end by much
    expect(arrives('bombur') - arrives('bifur')).toBeLessThan(0.03);
  });

  it('welcome: all go into the hall', () => {
    for (const id of [...COMPANY, 'beorn']) {
      expect(inHall(at(id, passage('welcome'))), `${id} starts outside`).toBe(false);
      // the last are through the door as the supper begins
      expect(inHall(at(id, endOf('welcome') + 0.02)), `${id} is in`).toBe(true);
    }
  });

  it('supper: all fifteen sit at the long table, and Beorn at its head', () => {
    // every one is in their place by the time the mead is poured
    const t = scene.sound!.find((s) => s.cue === 'pour')!.t;
    for (const id of [...COMPANY, 'beorn']) expect(at(id, t).action, id).toBe('sit');
    expectSeated(scene, DWARVES, t, t, { body: 'dwarf', height: 0.34 });
    expectSeated(scene, ['gandalf'], t, t, { body: 'tallfolk', height: 0.34 });
    expectSeated(scene, ['bilbo'], t, t, { body: 'hobbit', height: 0.34 });
    expectSeated(scene, ['beorn'], t, t, { body: 'tallfolk', height: 0.45 });
    expect(apart(at('beorn', t), HEAD_SEAT)).toBeLessThan(0.1);
  });

  it('supper: Beorn goes out after the mead is poured, and is gone before anything is heard outside', () => {
    const pour = scene.sound!.find((s) => s.cue === 'pour')!.t;
    const thud = scene.sound!.find((s) => s.cue === 'thud')!.t;
    const leaves = first((t) => t > passage('supper') && at('beorn', t).moving);
    expect(leaves).toBeGreaterThan(pour);
    for (const t of between(thud, 0.8)) expect(onTile(at('beorn', t)), `${t}`).toBe(false);
  });

  it('night: Gandalf and the dwarves sleep in the hall, and Bilbo wakes and listens', () => {
    const thud = scene.sound!.find((s) => s.cue === 'thud')!.t;
    for (const t of between(thud, 0.8)) {
      for (const id of ['gandalf', ...DWARVES]) {
        expect(at(id, t).action, `${id} at ${t}`).toBe('sleep');
        expect(inHall(at(id, t)), `${id} at ${t}`).toBe(true);
      }
      expect(at('bilbo', t).action, `${t}`).not.toBe('sleep');
    }
    expect(first((t) => /sniffing/.test(at('bilbo', t).thought?.en ?? ''))).toBeGreaterThan(thud);
  });

  it('gifts: Beorn is home, the company stands in the courtyard, and four ponies are led in', () => {
    for (const id of [...COMPANY, 'beorn']) {
      const p = at(id, 0.995);
      expect(onTile(p), id).toBe(true);
      expect(inHall(p), id).toBe(false);
      expect(p.moving, `${id} stands`).toBe(false);
    }
    const ponies = scene.beasts ?? [];
    expect(ponies).toHaveLength(4);
    for (const b of ponies) {
      const pose = (t: number) => samplePose({ characterId: b.id, keyframes: b.keyframes }, t);
      expect(onTile(pose(passage('gifts'))), `${b.id} is not here yet`).toBe(false);
      expect(onTile(pose(1)), b.id).toBe(true);
      expect(pose(1).z, `${b.id} is inside the hedge`).toBeLessThan(GATE.z);
    }
  });
});

describe('getting up and lying down (the review of #338)', () => {
  const D = scene.durationSeconds;
  const sleepers = () => ['gandalf', ...DWARVES];
  const asleep = (id: string) => track(id).keyframes.find((k) => k.action === 'sleep')!.t;
  const wakes = (id: string) => track(id).keyframes.find((k) => k.t > asleep(id) && k.action !== 'sleep')!.t;

  it('nobody walks off before they are on their feet', () => {
    for (const id of sleepers()) {
      for (const t of between(wakes(id), wakes(id) + LIE_SECONDS / D + 0.001)) {
        expect(at(id, t).moving, `${id} at ${t}`).toBe(false);
      }
    }
  });

  it('nobody turns round lying down, or while getting up', () => {
    for (const id of sleepers()) {
      const heading = headingAt(track(id), asleep(id) + 0.001, D);
      for (const t of between(asleep(id) + 0.001, wakes(id) + LIE_SECONDS / D)) {
        const turned = Math.atan2(Math.sin(headingAt(track(id), t, D) - heading), Math.cos(headingAt(track(id), t, D) - heading));
        expect(Math.abs(turned), `${id} at ${t}`).toBeLessThan(0.01);
      }
    }
  });
});

describe('what is seen', () => {
  const NAMED: Record<string, string[]> = {
    beorn: ['beorn', 'gandalf', 'bilbo'],
    tale: ['beorn', 'gandalf', 'bilbo'],
    welcome: ['beorn', 'gandalf', 'bilbo', 'thorin', 'bombur'],
    supper: ['beorn', 'gandalf', 'bilbo', 'thorin', 'bombur'],
    night: ['gandalf', 'bilbo', 'thorin', 'dwalin'],
    gifts: ['gandalf', 'bilbo', 'thorin'],
  };

  it('names every passage', () => expect(Object.keys(NAMED)).toEqual(scene.narration.map((n) => n.id)));

  it.each(Object.entries(NAMED))('%s: whoever it names is in frame, and whole on a phone', (id, ids) => {
    expectInFrame(scene, passage(id), ids);
    expectOnPhone(scene, passage(id), ids);
  });

  it('the knots are seen as they come in, and once they stand before him', () => {
    for (const [i, knot] of KNOTS.entries()) {
      const t = first((s) => onTile(at(knot[0], s)) && at(knot[0], s).z < GATE.z - 0.8);
      expectInFrame(scene, t, knot.slice(0, 2));
      expectOnPhone(scene, t, knot.slice(0, 2));
      expect(t, `knot ${i}`).toBeLessThan(passage('welcome'));
    }
    expectInFrame(scene, passage('welcome'), [...DWARVES, 'beorn', 'gandalf', 'bilbo']);
    expectOnPhone(scene, passage('welcome'), [...DWARVES, 'beorn', 'gandalf', 'bilbo']);
  });

  it('the whole table and every sleeper are in the shot', () => {
    for (const t of [passage('supper') + 0.045, passage('night') + 0.05]) {
      const ids = t < passage('night') ? [...COMPANY, 'beorn'] : COMPANY;
      expectInFrame(scene, t, ids);
      expectOnPhone(scene, t, ids);
    }
  });

  it('the court at the end holds the company, Beorn and the ponies', () => {
    expectInFrame(scene, 0.995, [...COMPANY, 'beorn']);
    expectOnPhone(scene, 0.995, [...COMPANY, 'beorn']);
  });
});

describe('what is heard and thought', () => {
  it('a gate is heard only with somebody at it (lesson 2)', () => {
    const doors = scene.sound!.filter((s) => s.cue === 'door');
    expect(doors.length).toBeGreaterThanOrEqual(KNOTS.length);
    for (const s of doors) {
      const near = Math.min(...scene.tracks.map((tr) => apart(samplePose(tr, s.t), GATE)));
      expect(doorOpen(near), `the gate at ${s.t}`).toBeGreaterThan(0);
    }
  });

  it('comes after what it answers (lesson 3)', () => {
    const thought = (id: string, re: RegExp) => first((t) => re.test(at(id, t).thought?.en ?? ''));
    expect(thought('beorn', /goblins/)).toBeGreaterThan(passage('tale'));
    expect(thought('bombur', /Honey/)).toBeGreaterThan(passage('supper'));
    expect(thought('beorn', /for myself/)).toBeGreaterThan(passage('supper'));
    expect(thought('beorn', /was true/)).toBeGreaterThan(passage('gifts'));
    expect(thought('thorin', /We take/)).toBeGreaterThan(thought('beorn', /was true/));
  });

  it('can be read muted', () => expectReadable(scene));
});

describe('the figures', () => {
  it('stand clear of one another', () => expectNoCrowding(scene));
});
