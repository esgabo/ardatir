// The `sleep` and `lie` clips (#257; the goblins' `lie`, #263), measured on the packed models the site loads: how each lies
// (docs/MODELS.md, "Clips"), that a sleeper breathes, and that getting down and up stays above
// what it lies on.

import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { checkAnimated } from '../scripts/content/animated.ts';
import { buildContent } from '../scripts/content/build.ts';
import { clipLayers } from '../src/scene/modelClips.ts';
import { instantiate, type Model } from '../src/scene/models.ts';
import { LIE_SECONDS, lieDown, lyingAt, lyingMix } from '../src/scene/sleep.ts';
import { FADE_SECONDS, headingAt } from '../src/timeline.ts';
import type { Track } from '../src/data/types.ts';
import { loadCharacter, vertices } from './helpers/model.ts';

const DWARVES = ['thorin', 'balin', 'dwalin', 'fili', 'kili', 'dori', 'nori', 'ori', 'oin', 'gloin', 'bifur', 'bofur', 'bombur'];
/** id and the file of the model: every one with the clips, on the dwarf, wizard, hobbit and tall-folk rigs. */
const MODELS: [string, string][] = [...DWARVES.map((d) => [d, d] as [string, string]),
  ['gandalf', 'gandalf'], ['bilbo', 'bilbo'], ['bilbo', 'bilbo-travel'], ['beorn', 'beorn']];
const CASES = MODELS.map(([id, file]) => [file, id] as const);
/** The goblin rig has `lie` alone: goblins die on screen (#288, #304), and none sleeps. */
const GOBLINS = ['great-goblin', 'bolg'];
const HEIGHT = 1.07;

type Clip = 'sleep' | 'lie';

/** An instance `HEIGHT` tall posed by `clip` at `seconds`. */
function posed(model: Model, clip: 'idle' | Clip, seconds = 0) {
  const inst = instantiate(model, HEIGHT);
  inst.play([{ action: clip, seconds, w: 1 }]);
  return inst;
}

const TRUNK = /^(hips|spine|chest|neck|head|thigh|shin|foot)/;
const box = (points: THREE.Vector3[]) => new THREE.Box3().setFromPoints(points);

/** The way `bone` has turned from the rest pose. */
function turned(inst: ReturnType<typeof instantiate>, rest: ReturnType<typeof instantiate>, bone: string): THREE.Quaternion {
  const world = (i: ReturnType<typeof instantiate>) => {
    i.object.updateMatrixWorld(true);
    return i.object.getObjectByName(bone)!.getWorldQuaternion(new THREE.Quaternion());
  };
  return world(inst).multiply(world(rest).invert());
}

/** Head behind, the middle of the trunk over the origin, and what is lowest on it. */
function expectLaid(model: Model, clip: Clip, seconds: number) {
  const all = vertices(posed(model, clip, seconds).object).filter((v) => !v.bone.startsWith('instrument'));
  const low = box(all.map((v) => v.p)).min.y;
  expect(low, 'rests on the origin').toBeGreaterThan(-0.05);
  expect(low, 'rests on the origin').toBeLessThan(0.02);
  const trunk = box(all.filter((v) => TRUNK.test(v.bone)).map((v) => v.p));
  const middle = trunk.getCenter(new THREE.Vector3());
  expect(Math.abs(middle.x), 'across').toBeLessThan(0.08);
  expect(Math.abs(middle.z), 'along').toBeLessThan(0.08);
  expect(trunk.max.y, 'low enough to be lying').toBeLessThan(0.5 * HEIGHT);
  const head = box(all.filter((v) => v.bone === 'head').map((v) => v.p)).getCenter(new THREE.Vector3());
  const feet = box(all.filter((v) => v.bone.startsWith('foot')).map((v) => v.p)).getCenter(new THREE.Vector3());
  expect(head.z, 'head behind').toBeLessThan(-0.15 * HEIGHT);
  expect(head.z, 'head behind the feet').toBeLessThan(feet.z - 0.4 * HEIGHT);
}

/** Which way the hips face in `clip`: +y is up. */
const face = (m: Model, clip: Clip) =>
  new THREE.Vector3(0, 0, 1).applyQuaternion(turned(posed(m, clip), instantiate(m, HEIGHT), 'hips'));

/** The angle at the left knee in `clip`, in degrees: 180 is a straight leg. */
function knee(m: Model, clip: Clip) {
  const inst = posed(m, clip);
  inst.object.updateMatrixWorld(true);
  const at = (n: string) => inst.object.getObjectByName(n)!.getWorldPosition(new THREE.Vector3());
  return THREE.MathUtils.radToDeg(at('thighL').sub(at('shinL')).angleTo(at('footL').sub(at('shinL'))));
}

/** How far the furthest vertex is from where it was. */
const moved = (a: THREE.Vector3[], b: THREE.Vector3[]) => Math.max(...a.map((p, i) => p.distanceTo(b[i])));
const pointsAt = (m: Model, clip: Clip, seconds: number) => vertices(posed(m, clip, seconds).object).map((v) => v.p);

describe.each(CASES)('%s', (file, id) => {
  const model = loadCharacter(id, file);

  it('has both clips: a sleep that loops in two seconds, a lie of one pose', async () => {
    const m = await model;
    expect(m.clips.map((c) => c.name)).toEqual(expect.arrayContaining(['sleep', 'lie']));
    expect(m.clips.find((c) => c.name === 'sleep')!.duration).toBeCloseTo(2, 1);
    const at = (clip: Clip, seconds: number) => pointsAt(m, clip, seconds);
    // A breath: seen, but only just.
    expect(moved(at('sleep', 0), at('sleep', 0.5))).toBeGreaterThan(0.003 * HEIGHT);
    expect(moved(at('sleep', 0), at('sleep', 0.5))).toBeLessThan(0.05 * HEIGHT);
    expect(moved(at('sleep', 0), at('sleep', 1.999))).toBeLessThan(0.002 * HEIGHT);
    const duration = m.clips.find((c) => c.name === 'lie')!.duration;
    expect(moved(at('lie', 0), at('lie', duration * 0.5))).toBeLessThan(1e-4);
  });

  it.each(['sleep', 'lie'] as const)('%s: head behind, middle over the origin, resting at its height', async (clip) => {
    const m = await model;
    for (const seconds of clip === 'sleep' ? [0, 0.5, 1, 1.5] : [0]) expectLaid(m, clip, seconds);
  });

  it('lies on its back for lie, and curled on its right side for sleep', async () => {
    const m = await model;
    expect(face(m, 'lie').y, 'face up').toBeGreaterThan(0.97);
    expect(face(m, 'sleep').x, 'on the right side').toBeLessThan(-0.85);
    // Curled: knees well bent and drawn up, where one laid out has them straight.
    expect(knee(m, 'lie')).toBeGreaterThan(155);
    expect(knee(m, 'sleep')).toBeLessThan(125);
  });

  it('keeps any instrument put away', async () => {
    const m = await model;
    for (const clip of ['sleep', 'lie'] as const) {
      const scene = posed(m, clip).object;
      scene.updateMatrixWorld(true);
      scene.traverse((o) => {
        if ((o as THREE.Bone).isBone && o.name.startsWith('instrument')) {
          const s = o.getWorldScale(new THREE.Vector3()), k = o.parent!.getWorldScale(new THREE.Vector3());
          expect(s.x / k.x, `${clip}: ${o.name}`).toBeCloseTo(0, 2);
        }
      });
    }
  });
});

describe.each(GOBLINS)('%s', (id) => {
  const model = loadCharacter(id, id);

  it('has a lie of one pose', async () => {
    const m = await model;
    const lie = m.clips.find((c) => c.name === 'lie');
    expect(lie, 'a lie clip').toBeDefined();
    expect(moved(pointsAt(m, 'lie', 0), pointsAt(m, 'lie', lie!.duration * 0.5))).toBeLessThan(1e-4);
  });

  it('lie: head behind, middle over the origin, resting at its height', async () => {
    expectLaid(await model, 'lie', 0);
  });

  it('lies flat on its back, the stoop and the bent knees gone', async () => {
    const m = await model;
    expect(face(m, 'lie').y, 'face up').toBeGreaterThan(0.97);
    expect(knee(m, 'lie')).toBeGreaterThan(155);
    const all = vertices(posed(m, 'lie').object);
    const centre = (bone: string) => box(all.filter((v) => v.bone === bone).map((v) => v.p)).getCenter(new THREE.Vector3());
    // Standing he carries his head low and forward; laid out it is not propped up off the ground.
    expect(centre('head').y - centre('chest').y, 'head down').toBeLessThan(0.07 * HEIGHT);
  });
});

const S = 60;
const east = { x: 20, z: 0 }, west = { x: -20, z: 0 };

/** Facing east, down at t = 0.4 with the head toward `look` (lie) or away from it (sleep), up at 0.7. */
const downAndUp = (action: Clip, look: { x: number; z: number }): Track => ({ characterId: 'a', keyframes: [
  { t: 0, x: 0, z: 0, action: 'idle', look: east },
  { t: 0.4, x: 0, z: 0, action, look },
  { t: 0.7, x: 0, z: 0, action: 'idle' },
] });

/** The figure at t as the diorama composes it: the clips by weight, the body turned in the figure. */
function figure(m: Model, track: Track, t: number) {
  const inst = instantiate(m, HEIGHT);
  const fig = new THREE.Group();
  fig.add(inst.object);
  fig.rotation.y = headingAt(track, t, S);
  inst.play(clipLayers(lyingMix(track, t, S), S, t, 0));
  lieDown(inst.object, lyingAt(track, t, S, inst.clips), HEIGHT);
  fig.updateMatrixWorld(true);
  return { fig, inst };
}

describe('getting down and up with a clip', () => {
  const moments = (from: number) => Array.from({ length: 33 }, (_, i) => from + (i * LIE_SECONDS) / 32 / S);

  const lowest = (fig: THREE.Object3D) => Math.min(...vertices(fig).filter((v) => !v.bone.startsWith('instrument')).map((v) => v.p.y));
  const falls = [['lie', east], ['lie', west], ['sleep', east], ['sleep', west]] as const;

  // Some part of a falling or rising body is always on what it lies on (#257, PR 334).
  it.each([['thorin', 'thorin'], ['bombur', 'bombur'], ['gandalf', 'gandalf'], ['bilbo', 'bilbo-travel'], ['bilbo', 'bilbo'], ['beorn', 'beorn'],
    ['great-goblin', 'great-goblin'], ['bolg', 'bolg']])(
    '%s (%s) neither sinks nor hovers, tipping back or falling forward, down or up', async (id, file) => {
      const m = await loadCharacter(id, file);
      // A goblin is only laid out: it has no `sleep` clip, and no scene puts one to sleep.
      for (const [action, look] of falls.filter(([a]) => m.clips.some((c) => c.name === a))) {
        const track = downAndUp(action, look);
        for (const t of [...moments(0.4), ...moments(0.7)]) {
          const { fig, inst } = figure(m, track, t);
          const low = lowest(fig), when = `${action} look ${look.x} at ${t.toFixed(4)}`;
          expect(low, `${when} sinks`).toBeGreaterThan(-0.04);
          expect(low, `${when} hovers`).toBeLessThan(0.04);
          inst.dispose();
        }
      }
    });

  // Elrond has no clips: the diorama's own laying down is held to a looser line.
  it('a model with no clip stays near it too', async () => {
    const m = await loadCharacter('elrond');
    for (const [action, look] of falls) {
      for (const t of [...moments(0.4), ...moments(0.7)]) {
        const low = lowest(figure(m, downAndUp(action, look), t).fig);
        expect(Math.abs(low), `${action} look ${look.x} at ${t.toFixed(4)}`).toBeLessThan(0.07);
      }
    }
  });

  it.each(falls)('%s, look %o: nothing jumps on the way down or up', async (action, look) => {
    const m = await loadCharacter('gandalf');
    const track = downAndUp(action, look);
    for (const from of [0.4, 0.7]) {
      let last: THREE.Vector3[] | undefined;
      // From just before to just after, a two-hundredth of a second at a time.
      for (let s = -0.02; s <= LIE_SECONDS + 0.02; s += 0.005) {
        const { fig, inst } = figure(m, track, from + s / S);
        const now = vertices(fig).map((v) => v.p);
        if (last) expect(Math.max(...now.map((p, i) => p.distanceTo(last![i]))), `${s.toFixed(3)} s from ${from}`).toBeLessThan(0.05);
        last = now;
        inst.dispose();
      }
    }
  });

  it.each(['sleep', 'lie'] as const)('ends %s as the clip has it, head where the look says', async (action) => {
    const m = await loadCharacter('thorin');
    // `lie` toward the look, `sleep` away from it; falling forward or tipping back alike.
    for (const look of [east, west]) {
      const { fig } = figure(m, downAndUp(action, look), 0.6);
      const head = box(vertices(fig).filter((v) => v.bone === 'head').map((v) => v.p)).getCenter(new THREE.Vector3());
      const want = (action === 'lie' ? 1 : -1) * Math.sign(look.x);
      expect(head.x * want).toBeGreaterThan(0.15 * HEIGHT);
      expect(Math.abs(head.z)).toBeLessThan(0.2 * HEIGHT);
    }
  });

  it('takes as long as the site\'s own laying down, in and out of either', () => {
    const track = downAndUp('sleep', west);
    const half = LIE_SECONDS / 2 / S;
    expect(lyingMix(track, 0.4 + half, S)).toEqual({ action: 'sleep', previous: 'idle', w: expect.closeTo(0.5, 5) });
    expect(lyingMix(track, 0.7 + half, S)).toEqual({ action: 'idle', previous: 'sleep', w: expect.closeTo(0.5, 5) });
    const walking: Track = { characterId: 'a', keyframes: [{ t: 0, x: 0, z: 0, action: 'idle' }, { t: 0.5, x: 0, z: 0, action: 'talk' }] };
    expect(lyingMix(walking, 0.5 + (FADE_SECONDS * 1.01) / S, S)).toEqual({ action: 'talk', w: 1 });
  });

  // One that fell forward and then sleeps, with nothing new to look at, does not swing end for end.
  it('keeps its head where it fell when it goes on to sleep', async () => {
    const m = await loadCharacter('thorin');
    const track: Track = { characterId: 'a', keyframes: [
      { t: 0, x: 0, z: 0, action: 'idle', look: east },
      { t: 0.3, x: 0, z: 0, action: 'lie', look: east },
      { t: 0.6, x: 0, z: 0, action: 'sleep' },
    ] };
    for (const t of [0.5, 0.6 + 0.4 / S, 0.8]) {
      const { fig } = figure(m, track, t);
      const head = box(vertices(fig).filter((v) => v.bone === 'head').map((v) => v.p)).getCenter(new THREE.Vector3());
      expect(head.x, `t = ${t}`).toBeGreaterThan(0.15 * HEIGHT);
    }
  });
});

describe('breathing', () => {
  it('a sleeper plays on the clock; one laid out holds still', () => {
    expect(clipLayers({ action: 'sleep', w: 1 }, 60, 0.7, 3)).toEqual([{ action: 'sleep', seconds: 42, w: 1 }]);
    expect(clipLayers({ action: 'lie', w: 1 }, 60, 0.7, 3)).toEqual([{ action: 'lie', seconds: 0, w: 1 }]);
  });

  it('a model without the clip holds its idle still instead', async () => {
    const m = await loadCharacter('elrond');
    const at = (action: 'idle' | Clip, seconds: number) => vertices(posed(m, action as Clip, seconds).object).map((v) => v.p.toArray());
    for (const action of ['sleep', 'lie'] as const) expect(at(action, 1.3)).toEqual(at('idle', 0));
  });
});

describe('Beorn\'s guests (#257)', () => {
  it('no figure wants a `sleep` clip it has not got', () => {
    const root = path.resolve(import.meta.dirname, '..');
    const built = buildContent(path.join(root, 'content'));
    const detail = built.details.find((d) => d.id === 'guests-of-beorn')!;
    const problems: string[] = [];
    checkAnimated((m) => problems.push(m), detail, (c) => built.index.characters.find((x) => x.id === c)?.model,
      new Set(), path.join(root, 'assets'), { recordings: false });
    expect(detail.tracks.filter((k) => k.keyframes.some((f) => f.action === 'sleep'))).toHaveLength(14);
    expect(problems.filter((p) => /"(sleep|lie)"/.test(p))).toEqual([]);
  });
});
