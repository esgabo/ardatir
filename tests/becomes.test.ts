// A track's `becomes` list (#256): which model stands for the figure at t, on the track alone and
// on the real diorama stage, with the loader stood in for.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Character, EventDetail, Track } from '../src/data/types';
import { createDioramaStage } from '../src/scene/dioramaStage';
import { QUALITY } from '../src/scene/quality';
import { modelAt } from '../src/timeline';

const broken = new Set<string>();
vi.mock('../src/scene/models', () => ({
  loadModel: (url: string) => {
    const name = url.split('/').pop()!;
    return broken.has(name) ? Promise.reject(new Error('404')) : Promise.resolve(name);
  },
  instantiate: (name: string) => {
    const object = new THREE.Group();
    object.name = name;
    return { object, clips: new Set<string>(), play: () => undefined, dispose() {} };
  },
}));

const keyframes = [{ t: 0, x: 0, z: 0 }];
const track: Track = {
  characterId: 'bombur', keyframes,
  becomes: [{ t: 0.2, model: 'cocoon.glb' }, { t: 0.4 }, { t: 0.6, model: 'barrel.glb' }, { t: 0.8 }],
};
const MOMENTS: [number, string][] = [[0, 'usual.glb'], [0.19, 'usual.glb'], [0.2, 'cocoon.glb'], [0.39, 'cocoon.glb'], [0.4, 'usual.glb'], [0.7, 'barrel.glb'], [0.8, 'usual.glb'], [1, 'usual.glb']];

describe('modelAt', () => {
  it('is the entry in force at t: before, between, after and back to the usual one', () => {
    for (const [t, name] of MOMENTS) expect(modelAt(track, t) ?? 'usual.glb', `t = ${t}`).toBe(name);
  });
  it('is always the usual one on a track that never changes', () => {
    expect(modelAt({ characterId: 'a', keyframes }, 0.5)).toBeUndefined();
  });
});

describe('the diorama stage', () => {
  const staged = async (model: string | undefined, tr: Track = track) => {
    const characters = new Map([['bombur', { id: 'bombur', color: '#888', model }]] as [string, Character][]);
    const stage = createDioramaStage({ id: 'x', place: 'trollshaws', tracks: [tr] } as unknown as EventDetail, characters, 'en', new Map(), { ...QUALITY.low, contactShadows: false });
    await stage.ready;
    const shown = (t: number) => {
      stage.update(t, 0, 20);
      const names: string[] = [];
      stage.scene.getObjectByName('bombur')!.children.forEach((o) => { if (o.visible && o.name !== 'selection') names.push(o.name); });
      return names;
    };
    return shown;
  };

  it('shows the one model the moment calls for, scrubbed forwards and back', async () => {
    const shown = await staged('usual.glb');
    for (const [t, name] of [...MOMENTS, ...[...MOMENTS].reverse()]) expect(shown(t), `t = ${t}`).toEqual([name]);
  });
  it('keeps the usual model where a variant did not load', async () => {
    broken.add('cocoon.glb');
    const shown = await staged('usual.glb');
    expect(shown(0.3)).toEqual(['usual.glb']);
    expect(shown(0.7)).toEqual(['barrel.glb']);
    broken.clear();
  });
  it('shows the placeholder outside the variants of a figure with no usual model', async () => {
    const shown = await staged(undefined);
    for (const [t, name] of MOMENTS) expect(shown(t), `t = ${t}`).toEqual([name === 'usual.glb' ? 'placeholder' : name]);
  });
});
