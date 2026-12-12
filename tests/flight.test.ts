// Fliers and their riders on the diorama (#252): where the stage puts them over bumpy ground,
// and what in the air leaves alone: the dark under the feet, and the doors.

import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Beast, Character, EventDetail, Keyframe, Track } from '../src/data/types';
import { createDioramaStage } from '../src/scene/dioramaStage';
import { QUALITY } from '../src/scene/quality';
import type { Stage } from '../src/scene/stage';

/** The figures the set was last told of: its doors open for these. */
let atDoors: THREE.Vector3[] = [];

/** Level ground at 0 with a bump two units high, a unit wide, at the middle. */
function bumpyGround(): THREE.Mesh {
  const flat = (half: number, y: number) => [-half, y, -half, -half, y, half, half, y, half, -half, y, -half, half, y, half, half, y, -half];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([...flat(7, 0), ...flat(0.5, 2)], 3));
  const mesh = new THREE.Mesh(geometry);
  mesh.name = 'terrain';
  return mesh;
}

vi.mock('../src/scene/sets', () => ({
  loadSet: async () => ({
    object: new THREE.Group().add(bumpyGround()),
    update: (_light: unknown, _ambient: number, figures: readonly THREE.Vector3[]) => { atDoors = figures.map((f) => f.clone()); },
    dispose: () => {},
  }),
}));

// The beasts' models, stood in for: the loader needs a network.
vi.mock('../src/scene/models', () => ({
  loadModel: (url: string) => Promise.resolve(url.split('/').pop()!),
  instantiate: (name: string) => ({ object: new THREE.Group().add(Object.assign(new THREE.Group(), { name })), clips: new Set(['idle', 'walk', 'fly']), play: () => 'idle', dispose() {} }),
}));

const key = (t: number, x: number, y: number, action: Keyframe['action']): Keyframe => ({ t, x, z: 0, y, action });
const track = (characterId: string, ...keyframes: Keyframe[]): Track => ({ characterId, keyframes });
const characters = new Map(['eagle', 'dwarf', 'bilbo'].map((id) => [id, { id, color: '#888' } as Character]));

let stage: Stage;
const figure = (id: string) => stage.scene.children.find((o) => o.userData.characterId === id)!;
/** The dark under figures that is drawn, by where it lies and how wide. */
const shadows = () => stage.scene.getObjectByName('contact-shadows')!.children
  .filter((d) => d.visible).map((d) => ({ x: +d.position.x.toFixed(2), y: +d.position.y.toFixed(2), width: +d.scale.x.toFixed(3) }));

async function stageOf(...tracks: Track[]): Promise<void> {
  return stageWith(tracks, []);
}

async function stageWith(tracks: Track[], beasts: Beast[]): Promise<void> {
  const event = { id: 'x', place: 'trollshaws', set: 'data/models/x.glb', tracks, beasts, audioFiles: {} } as unknown as EventDetail;
  stage = createDioramaStage(event, characters, 'en', new Map(), { ...QUALITY.low, contactShadows: true });
  await stage.ready;
}

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) }); // the shadow disc's canvas
});
afterAll(() => vi.unstubAllGlobals());

// A moment when a walker's placeholder bobs at its highest.
const AMBIENT = 0.2;

describe('flight on the diorama', () => {
  const eagle = track('eagle', key(0, -3, 1.5, 'fly'), key(1, 3, 1.5, 'fly'));
  const dwarf = track('dwarf', key(0, -3, 2, 'sit'), key(1, 3, 2, 'sit'));

  it('flies a figure level over the bump, with its rider on it and neither bobbing', async () => {
    await stageOf(eagle, dwarf);
    for (const t of [0.25, 0.5, 0.75]) {
      stage.update(t, AMBIENT, 20);
      expect(figure('eagle').position.y).toBeCloseTo(1.5, 6);
      expect(figure('dwarf').position.y).toBeCloseTo(2, 6);
    }
  });

  it('draws no dark under a flier high up or under one it carries, and opens no door for them', async () => {
    await stageOf(eagle, dwarf, track('bilbo', key(0, 4, 0, 'idle')));
    stage.update(0.25, AMBIENT, 20);
    expect(shadows().map((s) => s.x)).toEqual([4]);
    expect(atDoors.map((p) => p.x)).toEqual([4]);
  });

  it('keeps a rider without a shadow or a door while its flier hovers, as while it flies', async () => {
    const waits = (id: string, y: number, action: Keyframe['action']) =>
      track(id, key(0, -3, y, action), key(0.5, -3, y, action), key(1, 3, y, action));
    await stageOf(waits('eagle', 3.5, 'fly'), waits('dwarf', 4, 'sit')); // well clear of the bump
    for (const t of [0.25, 0.75]) {
      stage.update(t, AMBIENT, 20);
      expect(shadows(), `t ${t}`).toEqual([]);
      expect(atDoors, `t ${t}`).toEqual([]);
      expect(figure('dwarf').position.y).toBeCloseTo(4, 6);
    }
  });

  it('still bobs a figure without a model as it creeps', async () => {
    await stageOf(track('bilbo', key(0, 3, 0, 'hide'), key(1, 5, 0, 'hide')));
    stage.update(0.5, AMBIENT, 20);
    expect(figure('bilbo').position.y).toBeGreaterThan(0.04);
  });

  it('shrinks the dark under a flier as it leaves the ground, and keeps it on the ground', async () => {
    await stageOf(track('eagle', key(0, 3, 0, 'fly'), key(1, 3, 2, 'fly')));
    stage.update(0, AMBIENT, 20);
    const [down] = shadows();
    stage.update(0.1, AMBIENT, 20); // 0.2 up
    const [rising] = shadows();
    expect(rising.y).toBe(down.y);
    expect(rising.width).toBeGreaterThan(0);
    expect(rising.width).toBeLessThan(down.width);
    stage.update(0.9, AMBIENT, 20);
    expect(shadows()).toEqual([]);
  });

  it('keeps the dark under one standing on something', async () => {
    await stageOf(track('bilbo', key(0, 3, 1, 'idle')));
    stage.update(0.5, AMBIENT, 20);
    expect(shadows()).toEqual([{ x: 3, y: 1.04, width: expect.any(Number) }]);
  });
});

// An eagle that is a beast (#290): in the air like any flier, and its rider with it.
describe('a flying beast on the diorama', () => {
  const eagle: Beast = {
    id: 'eagle', model: 'data/models/characters/lord-of-the-eagles/lord-of-the-eagles.glb', rider: 'dwarf',
    keyframes: [{ t: 0, x: -3, z: 0, y: 1.5, action: 'fly' }, { t: 1, x: 3, z: 0, y: 1.5, action: 'fly' }],
  };
  const dwarf = track('dwarf', { ...key(0, -3, 2.9, 'sit'), mounted: true }, { ...key(1, 3, 2.9, 'sit'), mounted: true, flown: true });
  const beastObject = () => stage.scene.getObjectByName('beast-eagle')!;

  it('flies a level line over the bump, its rider on it, neither dipping', async () => {
    await stageWith([dwarf], [eagle]);
    for (const t of [0.25, 0.5, 0.75]) {
      stage.update(t, AMBIENT, 20);
      expect(beastObject().position.y, `eagle at ${t}`).toBeCloseTo(1.5, 6);
      expect(figure('dwarf').position.y, `dwarf at ${t}`).toBeCloseTo(2.9, 6);
    }
  });

  it('draws no dark under it high up, and opens no door for it', async () => {
    await stageWith([dwarf, track('bilbo', key(0, 4, 0, 'idle'))], [eagle]);
    stage.update(0.25, AMBIENT, 20);
    expect(shadows().map((s) => s.x)).toEqual([4]);
    expect(atDoors.map((p) => p.x)).toEqual([4]);
  });

  it('keeps a beast on the ground the way it was: its dark is under it', async () => {
    await stageWith([], [{ id: 'pony', model: 'data/models/props/pony/pony.glb', keyframes: [{ t: 0, x: 3, z: 0 }, { t: 1, x: 3, z: 1 }] }]);
    stage.update(0.5, AMBIENT, 20);
    expect(shadows().map((s) => s.x)).toEqual([3]);
  });
});
