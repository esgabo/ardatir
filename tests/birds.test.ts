// The old thrush and Roäc (#267; The Hobbit ch. 11, 12, 14 and 15): what content links, and how the
// packed models are built and move on the bird rig. Their draw calls are in drawCalls.test.ts.
// Everything is measured in fractions of the bird's height at rest, as the site scales it, facing +z.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { GAIT_PACE } from '../src/scene/modelClips.ts';
import { loadCharacter, posedBy, type Vertex } from './helpers/model.ts';

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const CLIPS = ['fly', 'idle', 'talk', 'walk'];
const BIRDS = ['thrush', 'roac'] as const;
const MOMENTS = Array.from({ length: 16 }, (_, i) => i / 16);
const models = { thrush: loadCharacter('thrush'), roac: loadCharacter('roac') };
const size = (b: THREE.Box3) => b.getSize(new THREE.Vector3());
const centre = (b: THREE.Box3) => b.getCenter(new THREE.Vector3());
const lum = (vs: Vertex[] | { color: THREE.Color }[]) =>
  vs.reduce((s, v) => s + 0.2126 * v.color.r + 0.7152 * v.color.g + 0.0722 * v.color.b, 0) / vs.length;
const WINGS = /^(arm|fore|hand)[LR]$/;

describe('what content draws the birds with', () => {
  it.each(BIRDS)('links %s to its own model', (id) => {
    expect(built.index.characters.find((c) => c.id === id)!.model).toBe(`data/models/characters/${id}/${id}.glb`);
  });

  it('has the thrush in the four events that will stage it', () => {
    for (const id of ['the-secret-door', 'bilbo-meets-smaug', 'death-of-smaug', 'the-gathering-of-the-clouds']) {
      expect(built.details.find((e) => e.id === id)!.characters, id).toContain('thrush');
    }
  });

  // Gabriel (#242): the thrush and Roäc are slightly bigger than life, so they read on a tile.
  it('draws them small, but big enough to read: a thrush under a third of a hobbit and a bit, a raven half', () => {
    const scale = (id: string) => built.index.characters.find((c) => c.id === id)!.scale!;
    expect(scale('thrush')).toBeGreaterThanOrEqual(0.3);
    expect(scale('thrush')).toBeLessThan(scale('roac'));
    expect(scale('roac')).toBeLessThanOrEqual(0.55);
  });
});

describe.each(BIRDS)('%s', (id) => {
  it('is a small download with the clips the issue names', async () => {
    expect((await models[id]).clips.map((c) => c.name).sort()).toEqual(CLIPS);
    expect(fs.statSync(path.join(root, `assets/characters/${id}/${id}.glb`)).size).toBeLessThanOrEqual(MODEL_BUDGETS.characters);
  });

  it('stands on the ground at rest and nothing goes through it, whatever it does', async () => {
    const m = await models[id];
    expect(Math.min(...posedBy(m).all.map((v) => v.p.y)), 'rest: feet on it').toBeLessThan(0.02);
    for (const clip of [undefined, ...CLIPS]) {
      for (const f of MOMENTS) {
        expect(Math.min(...posedBy(m, clip, f).all.map((v) => v.p.y)), `${clip} ${f}`).toBeGreaterThan(-0.02);
      }
    }
  });

  it('folds its wings against its flanks at rest, a beak ahead and a tail behind', async () => {
    const { all, of } = posedBy(await models[id]);
    const box = new THREE.Box3().setFromPoints(all.map((v) => v.p));
    expect(size(box).x, 'narrow').toBeLessThan(0.75);
    expect(size(box).z, 'longer than it is wide: a bird side on').toBeGreaterThan(size(box).x * 1.5);
    expect(of(/^tail$/).min.z, 'tail behind').toBeLessThan(of(/^hips$/).min.z);
    expect(of(/^head$/).max.z, 'beak ahead').toBeGreaterThan(of(/^chest$/).max.z);
  });

  it('hops: both feet together, off the ground and down again', async () => {
    const m = await models[id];
    let lifted = 0;
    for (let i = 0; i < 40; i++) {
      const p = posedBy(m, 'walk', i / 40);
      const [l, r] = [p.of(/^footL$/), p.of(/^footR$/)];
      expect(Math.abs(l.min.y - r.min.y), `together at ${i}`).toBeLessThan(0.02);
      if (l.min.y > 0.05) lifted++;
    }
    expect(lifted).toBeGreaterThan(8);
  });

  it('keeps pace with the track it hops along: feet that are down go back at the walking pace', async () => {
    const m = await models[id];
    const seconds = m.clips.find((c) => c.name === 'walk')!.duration;
    const N = 40;
    const at = Array.from({ length: N + 1 }, (_, i) => posedBy(m, 'walk', (i % N) / N).of(/^footL$/));
    const speeds: number[] = [];
    for (let i = 0; i < N; i++) {
      if (at[i].min.y < 0.012 && at[i + 1].min.y < 0.012) speeds.push((centre(at[i]).z - centre(at[i + 1]).z) / (seconds / N));
    }
    expect(speeds.length, 'down for a while').toBeGreaterThan(5);
    speeds.sort((a, b) => a - b);
    const pace = speeds[Math.floor(speeds.length / 2)] / GAIT_PACE.walk!;
    expect(pace).toBeGreaterThan(0.85);
    expect(pace).toBeLessThan(1.15);
  });

  it('spreads its wings and beats them, level, in a loop', async () => {
    const m = await models[id];
    const rest = size(posedBy(m).of(WINGS)).x;
    const widest = Math.max(...MOMENTS.map((f) => size(posedBy(m, 'fly', f).of(WINGS)).x));
    expect(widest, 'tip to tip').toBeGreaterThan(1.8);
    expect(widest).toBeGreaterThan(2.5 * rest);
    const tips = MOMENTS.map((f) => posedBy(m, 'fly', f).of(/^handL$/).max.y);
    expect(Math.max(...tips) - Math.min(...tips), 'the stroke').toBeGreaterThan(0.3);
    const [a, b] = [posedBy(m, 'fly', 0).of(/^handL$/), posedBy(m, 'fly', 1).of(/^handL$/)];
    expect(centre(a).distanceTo(centre(b))).toBeLessThan(0.01);
    const p = posedBy(m, 'fly', 0.25);
    expect(Math.abs(centre(p.of(/^chest$/)).y - centre(p.of(/^hips$/)).y), 'level').toBeLessThan(0.08);
  });

  it('opens its beak as it talks', async () => {
    const m = await models[id];
    const shut = posedBy(m).turns.get('jaw')!;
    const gape = Math.max(...MOMENTS.map((f) => posedBy(m, 'talk', f).turns.get('jaw')!.angleTo(shut)));
    expect(gape).toBeGreaterThan(THREE.MathUtils.degToRad(12));
  });
});

// From the book: the thrush is black with a spotted yellow front (ch. 11); Roäc is a very old raven
// with no feathers left on his crown (ch. 15). His grey is ours.
describe('silhouette and colour', () => {
  it('gives the thrush a pale yellow breast on a black back', async () => {
    const { all } = posedBy(await models.thrush);
    const torso = all.filter((v) => /^(spine|chest)$/.test(v.bone));
    const yellow = torso.filter((v) => v.color.r > 0.3 && v.color.g > 0.2 && v.color.b < v.color.g);
    expect(yellow.length, 'yellow on the breast').toBeGreaterThan(20);
    const black = torso.filter((v) => !yellow.includes(v));
    const mean = (vs: typeof torso, axis: 'y' | 'z') => vs.reduce((s, v) => s + v.p[axis], 0) / vs.length;
    // the breast is the underside of a body tipped up: lower than the black of the back
    expect(mean(yellow, 'y'), 'underneath').toBeLessThan(mean(black, 'y'));
    expect(lum(black), 'coal black behind').toBeLessThan(0.05);
  });

  it('makes Roäc a grey old raven with a bald pale crown, paler than the thrush\'s black', async () => {
    const roac = posedBy(await models.roac).all;
    const thrush = posedBy(await models.thrush).all;
    const body = (all: typeof roac) => all.filter((v) => v.bone === 'hips');
    expect(lum(body(roac))).toBeGreaterThan(lum(body(thrush)) * 1.5);
    const head = roac.filter((v) => v.bone === 'head');
    const top = Math.max(...head.map((v) => v.p.y));
    expect(lum(head.filter((v) => v.p.y > top - 0.05)), 'a bald crown').toBeGreaterThan(lum(body(roac)) * 2);
  });

  it('gives Roäc a heavier bill than the thrush for its size', async () => {
    const bill = async (id: 'thrush' | 'roac') => {
      return size(posedBy(await models[id]).of(/^jaw$/)).z; // the lower mandible's length
    };
    expect(await bill('roac')).toBeGreaterThan(await bill('thrush'));
  });
});
