// The Ring's faded figure and its glint are compiled behind the loading card (#251), so nothing
// compiles on the first fade, which a phone would show as a hitch. Run on the real diorama stage
// and the Bilbo the site ships; the compiler takes materials as three.js's does: every mesh and
// sprite in the scene, shown or not.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Character, EventDetail, Keyframe } from '../src/data/types';
import { createDioramaStage } from '../src/scene/dioramaStage';
import { QUALITY } from '../src/scene/quality';
import { Warmer } from '../src/scene/warmUp';

vi.mock('../src/scene/models', async (original) => {
  const real = await original<typeof import('../src/scene/models')>();
  const bytes = () => {
    const b = fs.readFileSync(path.join(import.meta.dirname, '../assets/characters/bilbo/bilbo.glb'));
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
  };
  return { ...real, loadModel: () => real.parseModel(bytes()) };
});

const characters = new Map([['bilbo', { id: 'bilbo', color: '#888', scale: 1, model: 'bilbo.glb' }]] as [string, Character][]);
const event = (keyframes: Keyframe[]) =>
  ({ id: 'x', place: 'trollshaws', durationSeconds: 20, tracks: [{ characterId: 'bilbo', keyframes }] }) as unknown as EventDetail;
const WEARS = [{ t: 0, x: 0, z: 0 }, { t: 0.5, x: 0, z: 0, unseen: true }, { t: 0.8, x: 0, z: 0, unseen: false }];
const NEVER = [{ t: 0, x: 0, z: 0 }, { t: 1, x: 1, z: 0 }];

const drawn = (o: THREE.Object3D): THREE.Material | undefined =>
  (o as THREE.Mesh).isMesh || (o as THREE.Sprite).isSprite ? (o as THREE.Mesh).material as THREE.Material : undefined;

async function warmedStage(keyframes: Keyframe[]) {
  // No canvas in node: enough of one for the glint's texture.
  const ctx = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
  const stage = createDioramaStage(event(keyframes), characters, 'en', new Map(), { ...QUALITY.high, contactShadows: false });
  await stage.ready;
  const compiled = new Set<THREE.Material>();
  const compileAsync = vi.fn((scene: THREE.Object3D) => {
    scene.traverse((o) => { const m = drawn(o); if (m) compiled.add(m); });
    return Promise.resolve();
  });
  await new Warmer({ compileAsync }).warm(stage, { width: 390, height: 844, t: 0, eventSeconds: 20 });
  return { stage, compiled, compileAsync };
}

/** Whatever is on screen at any moment of the event and was not compiled. */
function playedUncompiled(stage: ReturnType<typeof createDioramaStage>, compiled: Set<THREE.Material>): string[] {
  const missed = new Set<string>();
  for (let i = 0; i <= 2000; i++) {
    stage.update(i / 2000, 0, 20);
    stage.scene.traverseVisible((o) => { const m = drawn(o); if (m && !compiled.has(m)) missed.add(o.name || o.type); });
  }
  return [...missed];
}

afterEach(() => { vi.unstubAllGlobals(); });

describe('warming an event where the Ring is worn', () => {
  it('has the faded figure and the glint compiled before playback', async () => {
    const { stage, compiled } = await warmedStage(WEARS);
    expect(playedUncompiled(stage, compiled)).toEqual([]);
    expect([...compiled].some((m) => m.transparent && m.opacity <= 0.35)).toBe(true);
  });

  it('leaves the figure as the opening moment has it', async () => {
    const { stage } = await warmedStage(WEARS);
    const model = stage.scene.getObjectByName('model')!;
    model.traverse((o) => {
      const m = o.name === 'veil-depth' ? undefined : drawn(o);
      if (o.name === 'veil-depth') expect(o.visible).toBe(false);
      if (m) expect([m.transparent, o.castShadow, o.renderOrder]).toEqual([false, true, 0]);
    });
  });

  it('keeps it faded where the event opens unseen', async () => {
    const { stage } = await warmedStage([{ t: 0, x: 0, z: 0, unseen: true }, { t: 1, x: 0, z: 0 }]);
    stage.scene.getObjectByName('model')!.traverse((o) => {
      const m = drawn(o);
      if (m) expect(m.transparent).toBe(true);
    });
  });

  it('changes nothing for an event without it: one compile, no glint', async () => {
    const { stage, compiled, compileAsync } = await warmedStage(NEVER);
    expect(compileAsync).toHaveBeenCalledTimes(1);
    expect(stage.scene.getObjectByName('glint')).toBeUndefined();
    expect([...compiled].some((m) => m.opacity < 0.9 && m.type === 'MeshStandardMaterial')).toBe(false);
    expect(playedUncompiled(stage, compiled)).toEqual([]);
  });
});
