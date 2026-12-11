// Beasts (#283): ponies that stand, walk and carry riders. What a rider and a beast are at t
// (pure), who is crowding whom, and what the diorama stage draws, with the loader stood in for.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Beast, Character, EventDetail, Track } from '../src/data/types';
import { createDioramaStage } from '../src/scene/dioramaStage';
import { QUALITY } from '../src/scene/quality';
import { crowding, poseHeight, samplePose } from '../src/timeline';

const played = new Map<THREE.Object3D, string>();
vi.mock('../src/scene/models', () => ({
  loadModel: (url: string) => Promise.resolve(url.split('/').pop()!),
  instantiate: (name: string) => {
    const object = new THREE.Group();
    object.name = name;
    return { object, clips: new Set(['idle', 'walk']), play: (layers: { action: string }[]) => { played.set(object, layers.at(-1)!.action); return layers.at(-1)!.action; }, dispose() {} };
  },
}));

/** Walks up to the pony, is on it from t = 0.4, and rides east on it from t = 0.6. */
const rider: Track = {
  characterId: 'bilbo',
  keyframes: [
    { t: 0.2, x: -1, z: 0 },
    { t: 0.4, x: 0, z: 0, y: 0.4, action: 'sit', mounted: true },
    { t: 0.6, x: 0, z: 0, y: 0.4, action: 'sit', mounted: true },
    { t: 0.8, x: 4, z: 0, y: 0.4, action: 'sit', mounted: true },
  ],
};
const bumpy = (x: number) => (x > 1 && x < 3 ? 0.3 : 0);

describe('a rider on a beast', () => {
  it('clambers up on the move to the first mounted keyframe', () => {
    const p = samplePose(rider, 0.3);
    expect(p).toMatchObject({ action: 'walk', moving: true });
    expect(p.y).toBeCloseTo(0.2);
    expect(p.mounted).toBeFalsy();
  });

  it('sits while the beast walks, as high above the ground under it as its back', () => {
    const p = samplePose(rider, 0.7);
    expect(p).toMatchObject({ action: 'sit', moving: true, mounted: true, aloft: true });
    expect(p.x).toBeCloseTo(2);
    expect(p.flight).toBeUndefined();
    expect(poseHeight(p, bumpy)).toBeCloseTo(0.7); // over the bump with its pony, not straight through it
  });

  it('casts no shadow of their own while it stands, either', () => {
    expect(samplePose(rider, 0.5)).toMatchObject({ action: 'sit', moving: false, mounted: true, aloft: true });
    expect(samplePose(rider, 1)).toMatchObject({ mounted: true, aloft: true });
  });
});

describe('crowding with beasts', () => {
  const beast = (id: string, x: number, z: number, rider?: string): Beast => ({ id, model: 'p.glb', keyframes: [{ t: 0, x, z }], ...rider ? { rider } : {} });
  const stand = (characterId: string, x: number, z: number): Track => ({ characterId, keyframes: [{ t: 0, x, z }] });
  const pairs = (tracks: Track[], beasts: Beast[]) => crowding(tracks, () => 1, 4, false, () => 0, beasts).map((c) => [c.a, c.b].sort().join('+'));

  it('finds a walker standing in a pony, along the whole of its length', () => {
    expect(pairs([stand('balin', 0, 0.4)], [beast('pony', 0, 0)])).toEqual(['balin+pony']);
    expect(pairs([stand('balin', 0.45, 0)], [beast('pony', 0, 0)]), 'a pony is longer than it is wide').toEqual([]);
  });

  it('finds two ponies in each other', () => {
    expect(pairs([], [beast('a', 0, 0), beast('b', 0.2, 0)])).toEqual(['a+b']);
    expect(pairs([], [beast('a', 0, 0), beast('b', 0.7, 0)])).toEqual([]);
  });

  it('leaves a rider and their own pony alone, and speaks for mounted riders through their ponies', () => {
    const mounted = (characterId: string, x: number): Track => ({ characterId, keyframes: [{ t: 0, x, z: 0, y: 0.4, action: 'sit', mounted: true }] });
    expect(pairs([mounted('bilbo', 0), mounted('ori', 0.1)], [beast('a', 0, 0, 'bilbo'), beast('b', 0.9, 0, 'ori')])).toEqual([]);
    // ...nor while getting on
    expect(pairs([stand('bilbo', 0.1, 0)], [beast('a', 0, 0, 'bilbo')])).toEqual([]);
  });
});

describe('the diorama stage', () => {
  const beasts: Beast[] = [{ id: 'bilbos-pony', model: 'data/models/props/pony/pony.glb', rider: 'bilbo', keyframes: [{ t: 0, x: 0, z: -9 }, { t: 0.5, x: 0, z: 0 }, { t: 1, x: 0, z: 0 }] }];
  const staged = async () => {
    const characters = new Map([['bilbo', { id: 'bilbo', color: '#888', model: 'bilbo.glb' }]] as [string, Character][]);
    const stage = createDioramaStage({ id: 'x', place: 'green-dragon', durationSeconds: 20, tracks: [rider], beasts } as unknown as EventDetail, characters, 'en', new Map(), { ...QUALITY.low, contactShadows: false });
    await stage.ready;
    return stage;
  };

  it('draws each beast where it is, off the tile not at all, walking while it moves', async () => {
    const stage = await staged();
    const pony = () => stage.scene.getObjectByName('beast-bilbos-pony')!;
    const model = () => pony().getObjectByName('pony.glb')!;
    stage.update(0, 0, 20);
    expect(pony().visible).toBe(false);
    stage.update(0.4, 0, 20);
    expect(pony().visible).toBe(true);
    expect(pony().position.z).toBeCloseTo(-1.8);
    expect(played.get(model())).toBe('walk');
    stage.update(0.9, 0, 20);
    expect(played.get(model())).toBe('idle');
  });

  it('is not whole until the pony has come, and names its file for the loading card', async () => {
    const stage = await staged();
    expect([...stage.loads!.keys()]).toContain('data/models/props/pony/pony.glb');
  });
});
