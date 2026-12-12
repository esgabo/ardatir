// The barrel, Bilbo astride and the silk cocoon (#268; The Hobbit ch. 8 and 9): how the packed
// models are built and move. Their draw calls are in drawCalls.test.ts. They are moving props, so
// each is a model of the figure who has it (`becomes`, #256), drawn as tall at rest as that figure.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { parseModel, type Model } from '../src/scene/models.ts';
import { FIGURE_HEIGHT, sitY } from '../src/scene/seats.ts';
import { crowding } from '../src/timeline.ts';
import type { Track } from '../src/data/types.ts';
import { loadCharacter, posedBy } from './helpers/model.ts';

const root = path.resolve(import.meta.dirname, '..');
const load = (file: string): Promise<Model> => {
  const b = fs.readFileSync(path.join(root, 'assets', file));
  return parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
};
const size = (file: string) => fs.statSync(path.join(root, 'assets', file)).size;

const barrel = load('props/barrel/barrel.glb');
const cocoon = load('props/cocoon/cocoon.glb');
const astride = loadCharacter('bilbo', 'bilbo-astride');
// The top of a barrel lying on its side, in barrel heights (`SADDLE` in barrels.py): AXIS + GIRTH.
const SADDLE = 0.1 * 0.31 + 0.31;
const STEPS = 12;
const moments = Array.from({ length: STEPS }, (_, i) => i / STEPS);

async function clipLength(m: Promise<Model>, clip: string) {
  return (await m).clips.find((c) => c.name === clip)!.duration;
}

/** Every frame of a clip must close on its first: loops that jump are a visible hitch. */
async function expectLoops(m: Promise<Model>, clip: string) {
  const [first, last] = [posedBy(await m, clip, 0), posedBy(await m, clip, 1 - 1e-4)];
  const drift = Math.max(...first.all.map((v, i) => v.p.distanceTo(last.all[i].p)));
  expect(drift, `${clip} loops`).toBeLessThan(0.01);
}

describe('the barrel', () => {
  it('is a small download with the two clips', async () => {
    expect((await barrel).clips.map((c) => c.name).sort()).toEqual(['idle', 'sit', 'walk']);
    expect(size('props/barrel/barrel.glb')).toBeLessThanOrEqual(MODEL_BUDGETS.props);
  });

  // A wine butt: a fat, upright cask, not a drum and not a tub, and closed (the dwarf is inside).
  it('is a closed cask, taller than it is wide', async () => {
    const m = await barrel;
    const size3 = posedBy(m).of(/./).getSize(new THREE.Vector3());
    expect(size3.y).toBeCloseTo(1, 1);
    for (const girth of [size3.x, size3.z]) {
      expect(girth).toBeGreaterThan(0.55);
      expect(girth).toBeLessThan(0.7);
    }
    expect(posedBy(m).all.filter((v) => v.p.y > 0.97).length, 'a lid').toBeGreaterThan(10);
  });

  it('idle stands upright, barely moving, and loops', async () => {
    await expectLoops(barrel, 'idle');
    for (const f of moments) {
      const box = posedBy(await barrel, 'idle', f).of(/./);
      expect(box.max.y, `${f}`).toBeGreaterThan(0.95);
      expect(box.min.y, `${f}`).toBeGreaterThan(-0.03);
    }
  });

  // Afloat it lies on its side and rides low, and the top of its side holds still: a rider is carried
  // by keyframes (`sit` -> `sit`), so a top that heaved would leave him in the air or in the staves.
  it('walk lies on its side, half under the water, with its top held still', async () => {
    await expectLoops(barrel, 'walk');
    const tops: number[] = [];
    for (const f of moments) {
      const box = posedBy(await barrel, 'walk', f).of(/./);
      const [w, h, d] = [box.getSize(new THREE.Vector3()).x, box.getSize(new THREE.Vector3()).y, box.getSize(new THREE.Vector3()).z];
      expect(h, `${f}: on its side, its height is about its width`).toBeLessThan(0.75);
      expect(Math.max(w, d), `${f}: and it lies along the ground`).toBeGreaterThan(0.9);
      expect(box.min.y, `${f}: riding low, half of it under the water`).toBeLessThan(-0.15);
      tops.push(box.max.y);
    }
    expect(Math.min(...tops), 'the saddle').toBeGreaterThan(SADDLE - 0.03);
    expect(Math.max(...tops), 'the saddle').toBeLessThan(SADDLE + 0.03);
  });

  // At a stop in the river it floats on its side too, never standing up out of the water; `sit` is
  // the barrel's rest afloat (`idle` is upright, for the cellar and the quay).
  it('sit rests on its side in the water, at the same level as walk', async () => {
    await expectLoops(barrel, 'sit');
    for (const f of moments) {
      const box = posedBy(await barrel, 'sit', f).of(/./);
      expect(box.getSize(new THREE.Vector3()).y, `${f}: on its side`).toBeLessThan(0.75);
      expect(box.min.y, `${f}: half under the water`).toBeLessThan(-0.15);
      expect(box.max.y, `${f}: its top where walk holds it`).toBeGreaterThan(SADDLE - 0.03);
      expect(box.max.y).toBeLessThan(SADDLE + 0.03);
    }
  });
});

// The recipe in docs/MODELS.md "Barrels": Bilbo `sit` on a dwarf's own keyframes, at the saddle's
// `y`. It must not trip the build's crowding check, or #294's `npm test` would fail on a warning.
describe('the rider recipe', () => {
  const scale = 1.3; // Thorin's
  const top = SADDLE * FIGURE_HEIGHT * scale;
  const y = sitY(top, 'hobbit', 1);
  const ride = (action: 'walk' | 'sit'): Track[] => {
    const ks = [{ t: 0, x: 0, z: 0 }, { t: 0.5, x: 4, z: 0 }, { t: 1, x: 8, z: 1 }];
    return [
      { characterId: 'thorin', keyframes: ks.map((k) => ({ ...k, action })) },
      { characterId: 'bilbo', keyframes: ks.map((k) => ({ ...k, y, action: 'sit' as const })) },
    ];
  };
  const found = (tracks: Track[]) => crowding(tracks, (id) => (id === 'thorin' ? scale : 1), 400).map((c) => `${c.a}|${c.b}`);

  it('raises no crowding warning for the whole ride', () => {
    expect(found(ride('walk'))).toEqual([]);
    expect(found(ride('sit'))).toEqual([]); // and at a stop, the barrel resting on the water
  });

  // A barrel afloat is `walk` or `sit`; anything else (a dwarf standing, talking, lying, asleep) carries nobody.
  it.each(['idle', 'talk', 'lie', 'sleep', 'hide', 'fight'] as const)('finds a figure seated on the spot of a dwarf who is %s: nothing carries him', (action) => {
    // (a figure on the move plays `walk` whatever its keyframe says, so both stand where they are)
    const spot = { x: 3, z: 1 };
    const dwarf = { characterId: 'thorin', keyframes: [{ t: 0, ...spot, action }, { t: 1, ...spot, action }] };
    const rider = { characterId: 'bilbo', keyframes: [{ t: 0, ...spot, y, action: 'sit' as const }, { t: 1, ...spot, y, action: 'sit' as const }] };
    expect(found([dwarf, rider])).toEqual(['thorin|bilbo']);
    // the same pair, with the dwarf afloat (a barrel at rest is `sit`), is a ride
    expect(found([{ ...dwarf, keyframes: dwarf.keyframes.map((k) => ({ ...k, action: 'sit' as const })) }, rider])).toEqual([]);
  });

  it('still finds a standing figure through the dwarf, and one seated beside him', () => {
    const [thorin] = ride('walk');
    const stands = { characterId: 'bilbo', keyframes: thorin.keyframes.map((k) => ({ ...k, action: 'walk' as const })) };
    expect(found([thorin, stands]), 'on the same ground, not riding').toEqual(['thorin|bilbo']);
    const beside = { characterId: 'bilbo', keyframes: thorin.keyframes.map((k) => ({ ...k, x: k.x + 0.2, y, action: 'sit' as const })) };
    expect(found([thorin, beside]), 'a seat in him is not a ride').toEqual(['thorin|bilbo']);
  });
});

describe('Bilbo astride', () => {
  const bilboTravel = loadCharacter('bilbo', 'bilbo-travel');
  it('is a character-sized download with idle and sit', async () => {
    expect((await astride).clips.map((c) => c.name).sort()).toEqual(['idle', 'sit']);
    expect(size('characters/bilbo/bilbo-astride.glb')).toBeLessThanOrEqual(MODEL_BUDGETS.characters);
  });

  // He is a rider on a dwarf's barrel, so nothing under him is his: the Ring's veil (#251) touches
  // every mesh of a figure, and a barrel in his mesh would turn faint with him.
  it('has no barrel in him, and the same rest pose as the travelling Bilbo', async () => {
    const vs = posedBy(await astride).all;
    for (const v of vs) expect(v.bone, 'only his own bones').not.toBe('float');
    const oak = new Set(['8e5d36', '6c4527', 'a77647', '3d3a3b']);
    const hexes = new Set(vs.map((v) => v.color.getHexString()));
    for (const h of oak) expect(hexes.has(new THREE.Color().setStyle(`#${h}`).convertSRGBToLinear().getHexString()), h).toBe(false);
    const [a, b] = [await astride, await bilboTravel];
    expect(a.box.max.y - a.box.min.y).toBeCloseTo(b.box.max.y - b.box.min.y, 3);
  });

  // Seated astride: the thighs' underside at SIT_HIP (what `sitY` works the keyframe's `y` from), the
  // knees out round the cask and the hands on its top in front of him.
  it.each(['sit', 'idle'])('%s sits at SIT_HIP with his legs open and his hands on the top', async (clip) => {
    await expectLoops(astride, clip);
    for (const f of moments) {
      const { all, of } = posedBy(await astride, clip, f);
      const thighs = all.filter((v) => v.bone.startsWith('thigh') && v.w > 0.99);
      expect(Math.min(...thighs.map((v) => v.p.y)), `${clip} ${f}: underside of the thighs`).toBeGreaterThan(0.2 - 0.02);
      expect(Math.min(...thighs.map((v) => v.p.y)), `${clip} ${f}: underside of the thighs`).toBeLessThan(0.2 + 0.02);
      for (const side of ['L', 'R']) {
        const foot = of(new RegExp(`^foot${side}$`)).getCenter(new THREE.Vector3());
        expect(Math.abs(foot.x), `${clip} ${f}: ${side} foot out beside the cask`).toBeGreaterThan(0.25);
        const hand = of(new RegExp(`^hand${side}$`)).getCenter(new THREE.Vector3());
        expect(Math.abs(hand.y - 0.2), `${clip} ${f}: ${side} hand at the top of the cask`).toBeLessThan(0.15);
        expect(hand.z, `${clip} ${f}: ${side} hand in front of him`).toBeGreaterThan(0.1);
      }
    }
  });

  // A rider's keyframe is the barrel's top less his seat: where he sits is the staging's `sitY`.
  it('sits on a dwarf\'s barrel, whoever the dwarf is', () => {
    for (const scale of [1.24, 1.3, 1.32]) {
      const top = SADDLE * FIGURE_HEIGHT * scale;
      const y = sitY(top, 'hobbit', 1);
      expect(y).toBeGreaterThan(0.15);
      expect(y).toBeLessThan(0.25);
    }
  });
});

describe('the cocoon', () => {
  it('is a small download with its slow sway', async () => {
    expect((await cocoon).clips.map((c) => c.name)).toEqual(['idle']);
    expect(size('props/cocoon/cocoon.glb')).toBeLessThanOrEqual(MODEL_BUDGETS.props);
    expect(await clipLength(cocoon, 'idle')).toBeGreaterThan(4);
  });

  it('is a bundle about as long as a dwarf is tall and a third as wide, with nothing of him showing', async () => {
    const box = posedBy(await cocoon).of(/./).getSize(new THREE.Vector3());
    expect(box.y).toBeCloseTo(1, 1);
    expect(box.x).toBeGreaterThan(0.3);
    expect(box.x).toBeLessThan(0.55);
    // grey silk: nearly every colour is a grey; the boot toe at the foot is the one thing of him (ch. 8)
    const vs = posedBy(await cocoon).all;
    const coloured = vs.filter((v) => v.color.getHSL({ h: 0, s: 0, l: 0 }).s > 0.2);
    expect(coloured.length).toBeGreaterThan(0);
    expect(coloured.length / vs.length).toBeLessThan(0.05);
    for (const v of coloured) expect(v.p.y, 'at the foot').toBeLessThan(0.15);
  });

  // It hangs from its knot (#292 hangs a row of them from a bough): the knot stays where the bough
  // holds it, and the foot, a metre below, swings widest.
  it('hangs from its knot: the knot holds still and the foot swings', async () => {
    await expectLoops(cocoon, 'idle');
    const at = async (f: number, band: (y: number) => boolean) => {
      const pts = posedBy(await cocoon, 'idle', f).all.filter((v) => band(v.p.y)).map((v) => v.p);
      return new THREE.Box3().setFromPoints(pts).getCenter(new THREE.Vector3());
    };
    const swing = async (band: (y: number) => boolean) => {
      const cs = await Promise.all(moments.map((f) => at(f, band)));
      const box = new THREE.Box3().setFromPoints(cs);
      return box.getSize(new THREE.Vector3()).length();
    };
    const [knot, foot] = [await swing((y) => y > 0.96), await swing((y) => y < 0.2)];
    expect(knot, 'the knot').toBeLessThan(0.004);
    expect(foot, 'the foot').toBeGreaterThan(0.02);
    expect(foot).toBeLessThan(0.12);
    for (const f of moments) expect(posedBy(await cocoon, 'idle', f).of(/./).min.y, 'never through the ground').toBeGreaterThan(-0.03);
  });
});
