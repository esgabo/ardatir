// Gollum and Gollum in his boat (#264; The Hobbit ch. 5): what content links, and how the packed
// models are built and move. His seat is measured with everyone else's (seats.test.ts) and his
// draw calls in drawCalls.test.ts.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { loadCharacter, vertices } from './helpers/model.ts';

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const STANDING = 'data/models/characters/gollum/gollum.glb';
const CLIPS = ['fight', 'hide', 'idle', 'run', 'sit', 'talk', 'walk'];

const gollum = loadCharacter('gollum');
const boat = loadCharacter('gollum', 'gollum-boat');
type Which = typeof gollum;

/**
 * The model posed by `clip` at `f` of its length: each vertex in fractions of its rest height, from
 * the ground, facing +z. `of` boxes the parts whose bone name matches.
 */
async function posed(which: Which, clip?: string, f = 0) {
  const m = await which;
  const mixer = new THREE.AnimationMixer(m.scene);
  mixer.stopAllAction();
  if (clip) {
    const c = m.clips.find((x) => x.name === clip)!;
    mixer.clipAction(c).play();
    mixer.setTime(c.duration * f);
  }
  const height = m.box.max.y - m.box.min.y;
  const all = vertices(m.scene).map((v) => ({ ...v, p: v.p.clone().setY(v.p.y - m.box.min.y).divideScalar(height) }));
  mixer.stopAllAction();
  const of = (bones: RegExp) => new THREE.Box3().setFromPoints(all.filter((v) => bones.test(v.bone)).map((v) => v.p));
  return { all, of };
}

// three.js drops the dot from `hand.L` as it loads a node's name.
const HANDS = ['handL', 'handR'] as const;
const FEET = ['footL', 'footR'] as const;
const MOMENTS = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875];

describe('what content draws him with', () => {
  it('is drawn from his own model, and in the riddles that is what is downloaded', () => {
    expect(built.index.characters.find((c) => c.id === 'gollum')!.model).toBe(STANDING);
    const riddles = built.details.find((x) => x.id === 'riddles-in-the-dark')!;
    expect(riddles.payload.map((p) => p.src)).toContain(STANDING);
  });

  // Four hundred and seventy years before the riddles he is a young hobbit by a river (#39).
  it('is not drawn as the creature while he is still Sméagol', () => {
    const ring = built.details.find((x) => x.id === 'smeagol-takes-the-ring')!;
    expect(ring.tracks.find((t) => t.characterId === 'gollum')!.model).toBe('');
    expect(ring.payload.map((p) => p.src)).not.toContain(STANDING);
  });
});

describe('Gollum', () => {
  it('is a small download with his seven clips', async () => {
    expect((await gollum).clips.map((c) => c.name).sort()).toEqual(CLIPS);
    expect(fs.statSync(path.join(root, 'assets/characters/gollum/gollum.glb')).size).toBeLessThanOrEqual(MODEL_BUDGETS.characters);
  });

  it('is thin, with long hands and big flat feet', async () => {
    const { of } = await posed(gollum);
    const waist = of(/^spine$/).getSize(new THREE.Vector3());
    expect(waist.x, 'a thin waist').toBeLessThan(0.13);
    for (const hand of HANDS) expect(of(new RegExp(`^${hand}$`)).getSize(new THREE.Vector3()).y, hand).toBeGreaterThan(0.11);
    for (const foot of FEET) {
      const size = of(new RegExp(`^${foot}$`)).getSize(new THREE.Vector3());
      expect(size.z, `${foot}: long`).toBeGreaterThan(0.2);
      expect(size.x, `${foot}: broad`).toBeGreaterThan(0.08);
      expect(size.y, `${foot}: flat`).toBeLessThan(0.1);
    }
  });

  // "Two big round pale eyes": they are what a visitor finds him by in the dark, so they shine.
  it('has big pale eyes that shine', async () => {
    const eyes: THREE.Mesh[] = [];
    (await gollum).scene.traverse((o) => {
      const material = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (material && material.emissive.getHex() !== 0) eyes.push(o as THREE.Mesh);
    });
    expect(eyes).toHaveLength(1);
    const lit = new THREE.Box3().setFromPoints(
      (await posed(gollum)).all.filter((v) => v.bone === 'head' && v.p.y > 0.8 && v.p.z > 0.06).map((v) => v.p),
    );
    expect(lit.isEmpty()).toBe(false);
    const box = new THREE.Box3().setFromObject(eyes[0]);
    const height = (await gollum).box.max.y - (await gollum).box.min.y;
    expect((box.max.x - box.min.x) / height, 'two eyes, wide apart for a thin face').toBeGreaterThan(0.1);
    expect((box.max.y - box.min.y) / height, 'big').toBeGreaterThan(0.045);
  });

  it('walks on all fours: low, each hand and foot down in turn, none through the ground', async () => {
    const down = new Map<string, number>();
    for (const f of MOMENTS) {
      const { all, of } = await posed(gollum, 'walk', f);
      expect(of(/^head$/).max.y, `${f}: low`).toBeLessThan(0.75);
      expect(Math.min(...all.map((v) => v.p.y)), `${f}: through the ground`).toBeGreaterThan(-0.02);
      for (const part of [...HANDS, ...FEET]) {
        if (of(new RegExp(`^${part}$`)).min.y < 0.03) down.set(part, (down.get(part) ?? 0) + 1);
      }
    }
    for (const part of [...HANDS, ...FEET]) {
      expect(down.get(part) ?? 0, `${part} on the ground`).toBeGreaterThanOrEqual(3);
      expect(down.get(part) ?? 0, `${part} lifted`).toBeLessThan(MOMENTS.length);
    }
  });

  it('runs low on all fours too', async () => {
    for (const f of MOMENTS) {
      const { all, of } = await posed(gollum, 'run', f);
      expect(of(/^head$/).max.y, `${f}: low`).toBeLessThan(0.8);
      expect(Math.min(...all.map((v) => v.p.y)), `${f}: through the ground`).toBeGreaterThan(-0.02);
    }
  });

  it.each(['idle', 'talk', 'hide', 'fight', 'sit'])('never goes through the ground in %s', async (clip) => {
    for (const f of MOMENTS) {
      const { all } = await posed(gollum, clip, f);
      expect(Math.min(...all.map((v) => v.p.y)), `${f}`).toBeGreaterThan(-0.025);
    }
  });

  it('crouches as he waits, flattens to hide, and rears to grab', async () => {
    const [idle, hide, rest] = await Promise.all([posed(gollum, 'idle'), posed(gollum, 'hide'), posed(gollum)]);
    const top = (p: typeof idle) => p.of(/^head$/).max.y;
    expect(top(idle)).toBeLessThan(0.72);
    expect(top(hide)).toBeLessThan(top(idle) - 0.1);
    let reach = -1;
    for (const f of MOMENTS) reach = Math.max(reach, (await posed(gollum, 'fight', f)).of(/^hand[LR]$/).max.z);
    expect(reach).toBeGreaterThan(rest.of(/^hand[LR]$/).max.z + 0.3);
  });
});

// A moving prop is a model of the figure that has it (#256): the boat is a second Gollum.
describe('Gollum in his boat', () => {
  const HULL = /^boat$/;

  it('is a small download that paddles and waits', async () => {
    expect((await boat).clips.map((c) => c.name).sort()).toEqual(['idle', 'walk']);
    expect(fs.statSync(path.join(root, 'assets/characters/gollum/gollum-boat.glb')).size).toBeLessThanOrEqual(MODEL_BUDGETS.characters);
  });

  // The site makes every model of his as tall at rest as the character, so a taller or shorter rest
  // pose would change his own size as he stepped out of the boat.
  it('draws him the size he is out of it', async () => {
    const [a, b] = await Promise.all([gollum, boat]);
    const height = (m: typeof a) => m.box.max.y - m.box.min.y;
    expect(height(b) / height(a)).toBeGreaterThan(0.99);
    expect(height(b) / height(a)).toBeLessThan(1.01);
  });

  it('is a little boat, pointed at the bow he faces', async () => {
    const { of, all } = await posed(boat, 'idle');
    const size = of(HULL).getSize(new THREE.Vector3());
    expect(size.z).toBeGreaterThan(0.8);
    expect(size.z).toBeLessThan(1.2);
    expect(size.x).toBeLessThan(0.55);
    expect(size.y).toBeLessThan(0.3);
    const hull = of(HULL);
    const bow = all.filter((v) => v.bone === 'boat' && v.p.z > hull.max.z - 0.06);
    expect(Math.max(...bow.map((v) => Math.abs(v.p.x)))).toBeLessThan(0.05);
  });

  it.each(['idle', 'walk'])('has him sitting in it in %s, his feet over the sides', async (clip) => {
    for (const f of MOMENTS) {
      const { all, of } = await posed(boat, clip, f);
      const hull = of(HULL);
      const hips = of(/^hips$/);
      expect(hips.min.y, `${f}: sat down in it`).toBeLessThan(hull.max.y + 0.03);
      expect(of(/^head$/).max.y, `${f}: not standing`).toBeLessThan(0.75);
      for (const [foot, side] of [['footL', 1], ['footR', -1]] as const) {
        const own = all.filter((v) => v.bone === foot).map((v) => v.p);
        const out = new THREE.Box3().setFromPoints(own).getCenter(new THREE.Vector3()).x * side;
        expect(out, `${f} ${foot}: outside the hull`).toBeGreaterThan(hull.max.x);
        expect(Math.min(...own.map((p) => p.y)), `${f} ${foot}: not under the keel`).toBeGreaterThan(-0.02);
      }
    }
  });

  it('paddles with his feet: each dips below the waterline and is carried forward above it', async () => {
    const WATERLINE = 0.07;
    for (const foot of FEET) {
      const lows: number[] = [], mids: number[] = [];
      for (const f of MOMENTS) {
        const box = (await posed(boat, 'walk', f)).of(new RegExp(`^${foot}$`));
        lows.push(box.min.y);
        mids.push(box.getCenter(new THREE.Vector3()).z);
      }
      expect(Math.min(...lows), `${foot}: in the water`).toBeLessThan(WATERLINE);
      expect(Math.max(...lows), `${foot}: out of it`).toBeGreaterThan(WATERLINE);
      expect(Math.max(...mids) - Math.min(...mids), `${foot}: strokes`).toBeGreaterThan(0.12);
    }
  });
});
