// The barrel, Bilbo on his barrel and the silk cocoon (#268; The Hobbit ch. 8 and 9): how the packed
// models are built and move. Their draw calls are in drawCalls.test.ts. They are moving props, so
// each is a model of the figure who has it (`becomes`, #256), drawn as tall at rest as that figure.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { parseModel, type Model } from '../src/scene/models.ts';
import { loadCharacter, posedBy } from './helpers/model.ts';

const root = path.resolve(import.meta.dirname, '..');
const load = (file: string): Promise<Model> => {
  const b = fs.readFileSync(path.join(root, 'assets', file));
  return parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
};
const size = (file: string) => fs.statSync(path.join(root, 'assets', file)).size;

const barrel = load('props/barrel/barrel.glb');
const cocoon = load('props/cocoon/cocoon.glb');
const clinging = loadCharacter('bilbo', 'bilbo-barrel');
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
    expect((await barrel).clips.map((c) => c.name).sort()).toEqual(['idle', 'walk']);
    expect(size('props/barrel/barrel.glb')).toBeLessThanOrEqual(MODEL_BUDGETS.props);
  });

  // A wine butt: a fat, upright cask, not a drum and not a tub, and closed (the dwarf is inside).
  it('is a closed cask, taller than it is wide', async () => {
    const m = await barrel;
    const box = posedBy(m).of(/./);
    const [w, h, d] = [box.getSize(new THREE.Vector3()).x, box.getSize(new THREE.Vector3()).y, box.getSize(new THREE.Vector3()).z];
    expect(h).toBeCloseTo(1, 1);
    for (const girth of [w, d]) {
      expect(girth).toBeGreaterThan(0.65);
      expect(girth).toBeLessThan(0.85);
    }
    // a lid: material faces up there, at the top
    const top = posedBy(m).all.filter((v) => v.p.y > 0.97);
    expect(top.length).toBeGreaterThan(10);
  });

  it.each(['idle', 'walk'])('%s loops, bobs and stays put', async (clip) => {
    await expectLoops(barrel, clip);
    const rest = posedBy(await barrel).of(/./).getCenter(new THREE.Vector3());
    let low = Infinity;
    for (const f of moments) {
      const { of } = posedBy(await barrel, clip, f);
      const box = of(/./);
      low = Math.min(low, box.min.y);
      // it rocks and turns about its own middle: it never wanders off
      expect(box.getCenter(new THREE.Vector3()).distanceTo(rest), `${clip} ${f}`).toBeLessThan(0.06);
    }
    expect(low, 'bobs, never sinks').toBeGreaterThan(-0.1);
  });

  it('the current moves it more than the swell does', async () => {
    const spread = async (clip: string) => {
      const ys = (await Promise.all(moments.map(async (f) => posedBy(await barrel, clip, f).of(/./).max.y)));
      return Math.max(...ys) - Math.min(...ys);
    };
    expect(await spread('walk')).toBeGreaterThan(await spread('idle'));
  });
});

describe('Bilbo on his barrel', () => {
  it('is a character-sized download with the two clips', async () => {
    expect((await clinging).clips.map((c) => c.name).sort()).toEqual(['idle', 'walk']);
    expect(size('characters/bilbo/bilbo-barrel.glb')).toBeLessThanOrEqual(MODEL_BUDGETS.characters);
  });

  // The site scales every model of a character to the character's height, so Bilbo's own height at
  // rest is what makes his barrel the size it is next to the dwarves' (which are as tall as a dwarf).
  it('stands as tall as Bilbo at rest, with the cask under that', async () => {
    const m = await clinging;
    const rest = posedBy(m);
    const cask = rest.of(/^float$/);
    expect(cask.max.y).toBeLessThan(0.85);
    expect(cask.max.y).toBeGreaterThan(0.6);
    expect(m.box.max.y - m.box.min.y).toBeCloseTo(1.02, 0);
  });

  // Clinging: his hands are over the lid whatever the cask is doing, because the arms are put on it
  // frame by frame; and his head is over it too, never hidden inside.
  it.each(['idle', 'walk'])('%s keeps both hands on the lid and loops', async (clip) => {
    await expectLoops(clinging, clip);
    for (const f of moments) {
      const { of } = posedBy(await clinging, clip, f);
      const cask = of(/^float$/);
      const lid = cask.max.y;
      for (const hand of [/^handL$/, /^handR$/]) {
        const h = of(hand).getCenter(new THREE.Vector3());
        expect(h.x, `${clip} ${f}`).toBeGreaterThan(cask.min.x - 0.05);
        expect(h.x, `${clip} ${f}`).toBeLessThan(cask.max.x + 0.05);
        expect(h.z, `${clip} ${f}`).toBeGreaterThan(cask.min.z - 0.05);
        expect(h.z, `${clip} ${f}`).toBeLessThan(cask.max.z + 0.05);
        expect(Math.abs(h.y - lid), `${clip} ${f}: hand to the lid`).toBeLessThan(0.18);
      }
      const head = of(/^head$/);
      expect(head.min.y, `${clip} ${f}: his head is up out of the cask`).toBeGreaterThan(lid - 0.08);
    }
  });

  it('is a hobbit under his cloak, still (the cloak, the shirt, the brass)', async () => {
    const colours = new Set(posedBy(await clinging).all.map((v) => v.color.getHexString()));
    expect(colours.size).toBeGreaterThan(8);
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
    // grey silk: every colour is nearly a grey (no skin, no hood)
    for (const v of posedBy(await cocoon).all) {
      const hsl = v.color.getHSL({ h: 0, s: 0, l: 0 });
      expect(hsl.s).toBeLessThan(0.2);
    }
  });

  it('sways and loops, and never goes through the ground', async () => {
    await expectLoops(cocoon, 'idle');
    const rest = posedBy(await cocoon).of(/./);
    let farthest = 0;
    for (const f of moments) {
      const { of } = posedBy(await cocoon, 'idle', f);
      farthest = Math.max(farthest, of(/./).max.x - rest.max.x, of(/./).max.z - rest.max.z);
      expect(of(/./).min.y, 'never through the ground').toBeGreaterThan(-0.02);
    }
    expect(farthest).toBeLessThan(0.12);
  });
});
