// The model loader end to end with the test model (meshopt-compressed by gltfpack, as real
// exports are): it decodes, stands at a character's height, and its clips are a pure function of t.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { clipFor, clipLayers, clipTime, lowered, wrapClip } from '../src/scene/modelClips.ts';
import { instantiate, parseModel, type Model } from '../src/scene/models.ts';

const file = path.join(import.meta.dirname, 'fixtures/valid/assets/characters/test-figure/test-figure.glb');
const load = (): Promise<Model> => {
  const b = fs.readFileSync(file);
  return parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
};

describe('clips', () => {
  const all = new Set(['idle', 'walk', 'run', 'talk', 'hide', 'fight']);
  it('plays the action\'s own clip, else a fallback, else none', () => {
    expect(clipFor('run', all)).toBe('run');
    expect(clipFor('run', new Set(['idle', 'walk']))).toBe('walk');
    expect(clipFor('hide', new Set(['idle', 'walk']))).toBe('idle');
    expect(clipFor('fly', new Set(['idle', 'fly']))).toBe('fly');
    expect(clipFor('fly', new Set(['idle', 'walk']))).toBe('idle'); // never legs walking in the air
    expect(clipFor('talk', new Set(['walk']))).toBeUndefined();
    expect(clipFor('idle', new Set())).toBeUndefined();
  });

  it('plays sit for play, and idle for sit, when a model has no clip of its own', () => {
    expect(clipFor('play', new Set(['sit', 'idle']))).toBe('sit');
    expect(clipFor('play', new Set(['play', 'sit', 'idle']))).toBe('play');
    expect(clipFor('play', new Set(['idle']))).toBe('idle');
    expect(clipFor('sit', new Set(['idle']))).toBe('idle');
  });

  it('lowers a figure that hides, sits or plays and has no clip that gets it down', () => {
    for (const a of ['hide', 'sit', 'play'] as const) {
      expect(lowered(a, undefined)).toBe(true); // the placeholder
      expect(lowered(a, new Set(['idle']))).toBe(true);
    }
    expect(lowered('hide', new Set(['idle', 'hide']))).toBe(false);
    expect(lowered('sit', new Set(['idle', 'sit']))).toBe(false);
    expect(lowered('play', new Set(['idle', 'sit']))).toBe(false);
    expect(lowered('play', new Set(['idle', 'play']))).toBe(false);
    expect(lowered('idle', undefined)).toBe(false);
    expect(lowered('walk', new Set(['idle']))).toBe(false);
  });

  it('places a clip by the event\'s seconds at t, wrapped to the clip', () => {
    expect(clipTime(0, 30, 1)).toBe(0);
    expect(clipTime(0.5, 30, 2)).toBeCloseTo(1);
    expect(clipTime(0.51, 30, 2)).toBeCloseTo(1.3);
    expect(clipTime(1, 30, 0.7)).toBeCloseTo(30 % 0.7);
    expect(clipTime(0.3, 30, 0)).toBe(0);
  });
});

describe('clip layers', () => {
  it('is the action alone, away from a change', () => {
    expect(clipLayers({ action: 'talk', w: 1 }, 10, 0.5, 99)).toEqual([{ action: 'talk', seconds: 5, w: 1 }]);
  });
  it('cross-fades from the previous action, heaviest first; gaits run on strides, the rest on seconds', () => {
    const l = clipLayers({ action: 'idle', previous: 'walk', w: 0.3 }, 10, 0.5, 7.5);
    expect(l).toEqual([{ action: 'walk', seconds: 7.5, w: 0.7 }, { action: 'idle', seconds: 5, w: 0.3 }]);
  });
  it('wraps a cycle into its clip', () => {
    expect(wrapClip(7.5, 2)).toBeCloseTo(1.5);
    expect(wrapClip(-0.5, 2)).toBeCloseTo(1.5);
    expect(wrapClip(3, 0)).toBe(0);
  });
});

describe('the test model', () => {
  it('decodes with its clips', async () => {
    const m = await load();
    expect(m.clips.map((c) => c.name).sort()).toEqual(['idle', 'talk', 'walk']);
    let meshes = 0;
    m.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes++; });
    expect(meshes).toBe(5);
  });

  it('stands at the height it is given, feet on the ground', async () => {
    const inst = instantiate(await load(), 1.23);
    inst.object.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(inst.object);
    expect(box.max.y - box.min.y).toBeCloseTo(1.23, 2);
    expect(box.min.y).toBeCloseTo(0, 2);
  });

  it('poses from t alone: scrubbing back lands on the same frame', async () => {
    const inst = instantiate(await load(), 1);
    const arm = inst.object.getObjectByName('arm-left')!;
    const at = (action: 'walk' | 'run' | 'hide', t: number) => { inst.pose(action, t, 12); return arm.quaternion.clone(); };
    const first = at('walk', 0.37);
    at('walk', 0.9); at('hide', 0.1); at('walk', 0.02);
    // Compared by components: quantized rotations aren't exactly unit length, so angleTo isn't 0.
    expect(at('walk', 0.37).toArray()).toEqual(first.toArray());
    expect(Math.abs(at('walk', 0.37).x - at('walk', 0.4).x)).toBeGreaterThan(0.01); // and it does move
    expect(inst.pose('run', 0.5, 12)).toBe('walk');
    expect(inst.pose('hide', 0.5, 12)).toBe('idle');
    expect(inst.pose('talk', 0.5, 12)).toBe('talk');
  });

  it('blends two clips by weight, the same frame for the same layers', async () => {
    const inst = instantiate(await load(), 1);
    const arm = inst.object.getObjectByName('arm-left')!;
    const at = (w: number) => {
      inst.play(clipLayers({ action: 'talk', previous: 'walk', w }, 12, 0.4, 3.1));
      return arm.quaternion.clone();
    };
    const walk = at(0), talk = at(1), half = at(0.5);
    expect(half.angleTo(walk)).toBeGreaterThan(1e-3);
    expect(half.angleTo(talk)).toBeGreaterThan(1e-3);
    at(0.9); at(0.1);
    expect(at(0.5).toArray()).toEqual(half.toArray());
    // Two layers that fall back to the same clip add up: hide and talk-less idle both play idle.
    expect(inst.play([{ action: 'hide', seconds: 1, w: 0.6 }, { action: 'idle', seconds: 1, w: 0.4 }])).toBe('idle');
  });

  it('plays nothing without clips, so the placeholder motion stays', async () => {
    const m = await load();
    expect(instantiate({ ...m, clips: [] }, 1).pose('walk', 0.5, 12)).toBeUndefined();
  });
});
