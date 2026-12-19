// Beasts (#283): ponies that stand, walk and carry riders. What a rider and a beast are at t
// (pure), who is crowding whom, and what the diorama stage draws, with the loader stood in for.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Beast, Character, EventDetail, Track } from '../src/data/types';
import { createDioramaStage } from '../src/scene/dioramaStage';
import { QUALITY } from '../src/scene/quality';
import { actionMix, crowding, headingAt, poseHeight, samplePose } from '../src/timeline';

const played = new Map<THREE.Object3D, string>();
vi.mock('../src/scene/models', () => ({
  loadModel: (url: string) => Promise.resolve(url.split('/').pop()!),
  instantiate: (name: string) => {
    const object = new THREE.Group();
    object.name = name;
    return { object, clips: new Set(['idle', 'walk']), play: (layers: { action: string }[]) => { played.set(object, layers.at(-1)!.action); return layers.at(-1)!.action; }, dispose() {} };
  },
}));

/** Stands beside the pony, is on it from t = 0.4, and rides east on it from t = 0.6. */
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
  it('is on its back in one instant: beside it until then, with no glide up through its flank', () => {
    for (const t of [0.3, 0.399]) {
      const p = samplePose(rider, t);
      expect(p, `t=${t}`).toMatchObject({ x: -1, y: 0, action: 'idle', moving: false });
      expect(p.mounted).toBeFalsy();
    }
    expect(samplePose(rider, 0.4)).toMatchObject({ x: 0, y: 0.4, action: 'sit', mounted: true });
  });

  it('faces as the pony does from that instant, and sits at once', () => {
    const up: Track = {
      characterId: 'balin',
      keyframes: [
        { t: 0, x: -1, z: 0, look: { x: -1, z: 1 } },
        { t: 0.5, x: 0, z: 0, y: 0.4, action: 'sit', mounted: true, look: { x: 1, z: 0 } },
      ],
    };
    // Standing, they never set off toward the pony: no step of theirs turns them.
    expect(headingAt(up, 0.499, 10)).toBeCloseTo(0);
    expect(headingAt(up, 0.5, 10)).toBeCloseTo(Math.PI / 2);
    expect(actionMix(up, 0.501, 10)).toEqual({ action: 'sit', w: 1 });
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

// An eagle with a dwarf on its back, over a bump (the rescue, #290): the same straight line for both.
describe('a rider on a beast that flies', () => {
  const bump = (x: number) => (Math.abs(x) < 1 ? 0.5 : 0);
  const eagle: Track = { characterId: 'eagle', keyframes: [{ t: 0, x: -3, z: 0, y: 2, action: 'fly' }, { t: 0.5, x: -3, z: 0, y: 2, action: 'fly' }, { t: 1, x: 3, z: 0, y: 2, action: 'fly' }] };
  const dori: Track = {
    characterId: 'dori',
    keyframes: [{ t: 0, x: -3, z: 0, y: 3.1, action: 'sit', mounted: true }, { t: 0.5, x: -3, z: 0, y: 3.1, action: 'sit', mounted: true }, { t: 1, x: 3, z: 0, y: 3.1, action: 'sit', mounted: true, flown: true }],
  };

  it('flies in a straight line over the bump, and its rider goes with it, neither dipping nor rising with the ground', () => {
    const half = (track: Track) => poseHeight(samplePose(track, 0.75), bump);
    expect(half(eagle)).toBeCloseTo(2);
    expect(half(dori)).toBeCloseTo(3.1);
    expect(samplePose(eagle, 0.75)).toMatchObject({ action: 'fly', moving: true, aloft: true });
    expect(samplePose(dori, 0.75)).toMatchObject({ action: 'sit', moving: true, mounted: true, aloft: true });
  });

  it('keeps their height difference the same all the way, which a rider following the ground would not', () => {
    for (const t of [0.55, 0.6, 0.7, 0.75, 0.8, 0.9]) {
      expect(poseHeight(samplePose(dori, t), bump) - poseHeight(samplePose(eagle, t), bump), `t=${t}`).toBeCloseTo(1.1);
    }
  });

  it('is on a pony\'s ground when the move is not a flight', () => {
    const rides: Track = { characterId: 'bilbo', keyframes: [{ t: 0, x: -3, z: 0, y: 0.4, action: 'sit', mounted: true }, { t: 1, x: 3, z: 0, y: 0.4, action: 'sit', mounted: true }] };
    expect(poseHeight(samplePose(rides, 0.5), bump)).toBeCloseTo(0.9);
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

  it('draws the model a beast has at t: the same pony, a sack on its back from then on (#307)', async () => {
    const characters = new Map([['bilbo', { id: 'bilbo', color: '#888' }]] as [string, Character][]);
    const loaded: Beast[] = [{ ...beasts[0]!, becomes: [{ t: 0.6, model: 'data/models/props/pony/pony-sack.glb' }] }];
    const stage = createDioramaStage({ id: 'x', place: 'green-dragon', durationSeconds: 20, tracks: [rider], beasts: loaded } as unknown as EventDetail, characters, 'en', new Map(), { ...QUALITY.low, contactShadows: false });
    await stage.ready;
    expect([...stage.loads!.keys()]).toContain('data/models/props/pony/pony-sack.glb');
    const pony = stage.scene.getObjectByName('beast-bilbos-pony')!;
    const shown = () => pony.children.filter((o) => o.visible).map((o) => o.name);
    stage.update(0.55, 0, 20);
    expect(shown()).toEqual(['pony.glb']);
    stage.update(0.6, 0, 20);
    expect(shown()).toEqual(['pony-sack.glb']);
    expect(played.get(pony.getObjectByName('pony-sack.glb')!)).toBe('idle');
    stage.update(0.2, 0, 20);                                             // a scrub back
    expect(shown()).toEqual(['pony.glb']);
  });

  it('frees the stand-in it drew while the pony was coming', async () => {
    const freed: string[] = [];
    const characters = new Map([['bilbo', { id: 'bilbo', color: '#888' }]] as [string, Character][]);
    const stage = createDioramaStage({ id: 'x', place: 'green-dragon', durationSeconds: 20, tracks: [rider], beasts } as unknown as EventDetail, characters, 'en', new Map(), { ...QUALITY.low, contactShadows: false });
    const block = stage.scene.getObjectByName('beast-bilbos-pony')!.getObjectByName('placeholder') as THREE.Mesh;
    block.geometry.addEventListener('dispose', () => freed.push('geometry'));
    (block.material as THREE.Material).addEventListener('dispose', () => freed.push('material'));
    await stage.ready;
    expect(freed.sort()).toEqual(['geometry', 'material']);
  });

  it('is not whole until the pony has come, and names its file for the loading card', async () => {
    const stage = await staged();
    expect([...stage.loads!.keys()]).toContain('data/models/props/pony/pony.glb');
  });
});
