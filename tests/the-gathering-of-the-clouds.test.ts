// "The Gathering of the Clouds" (#301), read as the site reads it: who is where at each passage (the
// scene's order, docs/ART.md "Lessons from the Unexpected Party"). The thrush chatters at the company
// up on Ravenhill and flies off, comes back with Roäc who lights on the stone, the company comes down
// and the wall rises under them, Bard walks up and asks with the hosts behind him, and a herald's
// trumpet is answered with an arrow. Also that whoever is on the wall stands on it as it rises, that
// the arrow leaves the bow as it turns up in the shield, and that the shot holds each passage on a
// monitor and on a phone. Pure samplers on the real staging, the packed kit and the models.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { EventDetail, Track } from '../src/data/types.ts';
import { heightField } from '../src/scene/ground.ts';
import { kitAt, sinkMatrix } from '../src/scene/kitState.ts';
import { lightAt, LIGHTS } from '../src/scene/lighting.ts';
import { parseModel } from '../src/scene/models.ts';
import { FIGURE_HEIGHT } from '../src/scene/seats.ts';
import { headingAt, modelAt, onTile, poseHeight, samplePose } from '../src/timeline.ts';
import { loadCharacter } from './helpers/model.ts';
import { expectInFrame, expectNoCrowding, expectOnPhone, expectReadable } from './helpers/scene.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'the-gathering-of-the-clouds') as EventDetail;

// The tile's own numbers (scripts/models/blender/erebor_gate.py, docs/MODELS.md).
const CROWN = 1.35;
const WALL = { x0: 1.0, x1: 5.6, z0: -4.95, z1: -4.1 };
const STONE = { x: -4.2, z: 1.0, top: 1.8 };
const WALL_PARTS = ['sink-wall-lower', 'sink-wall-crown', 'sink-breach-low', 'sink-breach-up'];

const COMPANY = ['thorin', 'bilbo', 'balin', 'dwalin', 'fili', 'kili', 'dori', 'nori', 'ori', 'oin', 'gloin', 'bifur', 'bofur', 'bombur'];
const BOW = 'data/models/characters/thorin/thorin-bow.glb';
const SHOT_SHIELD = 'data/models/characters/herald-of-lake-town/herald-of-lake-town-arrow.glb';
/** Where the arrow leaves the string in the bow's `fight` clip, as a part of its length (carried.py). */
const LOOSE = 0.78;

const SAMPLES = Array.from({ length: 2001 }, (_, i) => i / 2000);
const during = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t <= to);
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const scaleOf = (id: string) => built.index.characters.find((c) => c.id === id)!.scale ?? 1;
const track = (id: string) => scene.tracks.find((t) => t.characterId === id) as Track;
const at = (id: string, t: number) => samplePose(track(id), t);
const action = (id: string, t: number) => at(id, t).action;
const wears = (id: string, t: number) => modelAt(track(id), t) ?? track(id).model;
/** How far a figure's facing is off the way to (x, z), in degrees. */
const offLook = (id: string, t: number, x: number, z: number) => {
  const p = at(id, t);
  const d = Math.atan2(x - p.x, z - p.z) - headingAt(track(id), t, scene.durationSeconds);
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 180 / Math.PI;
};

let ground: (x: number, z: number) => number;
/** Each part of the wall, as built: its triangles, and the foot and height it sinks by. */
const parts = new Map<string, { foot: THREE.Vector3; height: number; triangles: THREE.Triangle[] }>();
const feet = (id: string, t: number) => poseHeight(at(id, t), ground);

/** The top of the wall under (x, z) at t, over a figure's footing; -Infinity where there is none. */
function wallTop(x: number, z: number, t: number): number {
  let top = -Infinity;
  const amounts = kitAt(scene.kit, t);
  for (const [name, part] of parts) {
    const amount = amounts.get(name) ?? 0;
    if (amount >= 0.99) continue;
    const move = sinkMatrix(name, part.foot, part.height, amount);
    const moved = part.triangles.map((tri) => new THREE.Triangle(...[tri.a, tri.b, tri.c].map((v) => v.clone().applyMatrix4(move)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]));
    for (const [dx, dz] of [[0, 0], [0.08, 0], [-0.08, 0], [0, 0.08], [0, -0.08]]) {
      const ray = new THREE.Ray(new THREE.Vector3(x + dx, 4, z + dz), new THREE.Vector3(0, -1, 0));
      for (const tri of moved) {
        const hit = ray.intersectTriangle(tri.a, tri.b, tri.c, false, new THREE.Vector3());
        if (hit && hit.y > top) top = hit.y;
      }
    }
  }
  return top;
}

beforeAll(async () => {
  const bytes = fs.readFileSync(path.join(root, 'assets/kits/erebor/front-gate.glb'));
  const tile = (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene;
  tile.updateMatrixWorld(true);
  const grounds: THREE.Object3D[] = [];
  tile.traverse((o) => { if (o.name === 'terrain' || o.name === 'walk') grounds.push(o); });
  const g = heightField(...grounds);
  ground = (x, z) => g(x, z) ?? 0;
  for (const name of WALL_PARTS) {
    const object = tile.getObjectByName(name)!;
    const box = new THREE.Box3().setFromObject(object);
    const triangles: THREE.Triangle[] = [];
    object.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const pos = mesh.geometry.getAttribute('position'), index = mesh.geometry.index!;
      for (let i = 0; i < index.count; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, index.getX(i + k)).applyMatrix4(mesh.matrixWorld));
        triangles.push(new THREE.Triangle(a, b, c));
      }
    });
    parts.set(name, { foot: box.getCenter(new THREE.Vector3()).setY(box.min.y), height: box.max.y - box.min.y, triangles });
  }
});

describe('the gathering of the clouds, passage by passage', () => {
  it('has the thrush chattering at the company up on Ravenhill, and none of them at the Gate', () => {
    for (const t of during(0.01, 0.07)) {
      expect(Math.hypot(at('thrush', t).x - STONE.x, at('thrush', t).z - STONE.z), `thrush at ${t}`).toBeLessThan(0.3);
      expect(feet('thrush', t), `thrush at ${t}`).toBeCloseTo(STONE.top, 1);
    }
    expect(during(0.01, 0.07).some((t) => action('thrush', t) === 'talk')).toBe(true);
    for (const id of ['thorin', 'bilbo', 'balin']) expect(feet(id, 0.05), `${id} up on the spur`).toBeGreaterThan(0.5);
    for (const id of COMPANY) {
      expect(feet(id, 0.05), `${id} on the spur or its ramp`).toBeGreaterThan(0.2);
      expect(offLook(id, 0.05, STONE.x, STONE.z), `${id} faces the stone`).toBeLessThan(40);
    }
    for (const id of ['bard', 'herald-of-lake-town']) expect(onTile(at(id, 0.05)), `${id} not come yet`).toBe(false);
  });

  it('has the thrush fly off and come back with Roäc, who lights on the stone', () => {
    expect(during(0.07, passage('roac')).some((t) => !onTile(at('thrush', t)))).toBe(true);
    expect(onTile(at('roac', 0.05))).toBe(false);
    for (const t of during(passage('roac') + 0.005, passage('warning') + 0.08)) {
      expect(Math.hypot(at('roac', t).x - STONE.x, at('roac', t).z - STONE.z), `Roäc at ${t}`).toBeLessThan(0.05);
      expect(feet('roac', t), `Roäc on the stone at ${t}`).toBeCloseTo(STONE.top, 1);
      expect(action('roac', t), `Roäc gives his news at ${t}`).toBe('talk');
      expect(onTile(at('thrush', t)), `the thrush stays by at ${t}`).toBe(true);
    }
  });

  it('has Roäc gone off east, and the company gone down, by the time the wall is up', () => {
    expect(at('roac', passage('wall') + 0.03).x).toBeGreaterThan(1);
    expect(onTile(at('roac', passage('parley')))).toBe(false);
    for (const id of COMPANY) {
      const p = at(id, 0.556);
      expect(p.x, `${id} at the Gate`).toBeGreaterThan(WALL.x0);
      expect(p.z, `${id} at the Gate`).toBeGreaterThan(WALL.z0);
      expect(p.z, `${id} at the Gate`).toBeLessThan(WALL.z1);
      expect(p.moving).toBe(false);
    }
  });

  it('raises the wall under the company, who stand on it as it comes up and stay on it', () => {
    for (const t of during(0.556, 1)) {
      for (const id of COMPANY) {
        const p = at(id, t);
        const top = Math.max(ground(p.x, p.z), wallTop(p.x, p.z, t));
        expect(feet(id, t) - top, `${id} on the wall at ${t}`).toBeGreaterThan(-0.09);
        expect(feet(id, t) - top, `${id} on the wall at ${t}`).toBeLessThan(0.12);
      }
    }
    for (const id of COMPANY) for (const t of during(passage('parley'), 1)) expect(feet(id, t), `${id} on the crown at ${t}`).toBeGreaterThan(CROWN - 0.12);
    // the builders lay stone as it rises
    expect(COMPANY.filter((id) => during(0.556, passage('parley')).some((t) => action(id, t) === 'fight')).length).toBeGreaterThanOrEqual(6);
  });

  it('has Bard walk up to the wall with the hosts behind, ask, and be refused', () => {
    const ask = passage('parley') + 0.02;
    expect(Math.hypot(at('bard', ask).x - 0.85, at('bard', ask).z + 2.9)).toBeLessThan(0.2);
    expect(action('bard', ask)).toBe('talk');
    expect(offLook('bard', ask, at('thorin', ask).x, at('thorin', ask).z)).toBeLessThan(20);
    expect([...new Set(scene.armies!.map((a) => a.faction))].sort()).toEqual(['elves-of-mirkwood', 'men-of-lake-town']);
    for (const a of scene.armies!) {
      expect(onTile(samplePose({ characterId: 'host', keyframes: a.keyframes.map(({ t, x, z }) => ({ t, x, z })) }, 0.4)), `${a.faction} not yet come`).toBe(false);
      expect(onTile(samplePose({ characterId: 'host', keyframes: a.keyframes.map(({ t, x, z }) => ({ t, x, z })) }, ask)), `${a.faction} on the field`).toBe(true);
    }
    const refusal = during(ask, passage('arrow')).find((t) => action('thorin', t) === 'talk')!;
    expect(refusal, 'Thorin answers').toBeGreaterThan(ask);
    expect(offLook('thorin', refusal + 0.01, at('bard', refusal).x, at('bard', refusal).z)).toBeLessThan(20);
  });

  it('has the herald blow and speak, Thorin shoot him in the shield, and Bilbo watch from the wall', async () => {
    const herald = 'herald-of-lake-town';
    const arrival = during(passage('arrow'), 1).find((t) => !at(herald, t).moving)!;
    expect(Math.hypot(at(herald, arrival).x - 0.8, at(herald, arrival).z + 2.85)).toBeLessThan(0.25);
    const blows = during(arrival, 1).filter((t) => action(herald, t) === 'play');
    expect(blows.length).toBeGreaterThan(0);
    const speaks = during(blows.at(-1)!, 1).find((t) => action(herald, t) === 'talk')!;
    const draws = during(passage('arrow'), 1).find((t) => wears('thorin', t) === BOW && action('thorin', t) === 'fight')!;
    expect(speaks).toBeLessThan(draws);
    expect(offLook('thorin', draws, at(herald, draws).x, at(herald, draws).z)).toBeLessThan(10);
    // the draw starts with the clip, so the arrow leaves the string where the clip looses it
    const clip = (await loadCharacter('thorin', 'thorin-bow')).clips.find((c) => c.name === 'fight')!.duration;
    const seconds = draws * scene.durationSeconds;
    expect((seconds + 0.05) % clip, 'the draw starts at the top of the clip').toBeLessThan(0.1);
    const loose = (Math.round(seconds / clip) + LOOSE) * clip / scene.durationSeconds;
    const struck = SAMPLES.find((t) => wears(herald, t) === SHOT_SHIELD)!;
    expect(struck).toBeGreaterThanOrEqual(loose);
    expect(struck - loose).toBeLessThan(0.2 / scene.durationSeconds + 1 / 2000);
    expect(action('thorin', struck)).toBe('fight');
    for (const t of during(struck, 1)) expect(wears(herald, t), `the arrow stays at ${t}`).toBe(SHOT_SHIELD);
    expect(scene.sound!.find((s) => s.cue === 'whoosh')!.t).toBeCloseTo(loose, 2);
    expect(during(struck + 0.005, 0.95).some((t) => action(herald, t) === 'talk'), 'he declares the siege').toBe(true);
    expect(during(struck, 1).some((t) => at(herald, t).moving), 'and goes').toBe(true);
    for (const t of during(passage('arrow'), 1)) {
      expect(feet('bilbo', t)).toBeGreaterThan(CROWN - 0.12);
      expect(at('bilbo', t).moving).toBe(false);
    }
    expect(offLook('bilbo', draws, at(herald, draws).x, at(herald, draws).z)).toBeLessThan(30);
  });
});

describe('the gathering of the clouds, seen', () => {
  // What each passage names, at the moments it is told.
  const HELD: [number, string[]][] = [
    [0.01, ['thrush', 'thorin', 'bilbo', 'balin']],
    [0.06, ['thrush', 'thorin', 'bilbo']],
    [0.151, ['roac', 'thorin']],
    [0.25, ['roac', 'thorin', 'thrush']],
    [0.351, ['roac', 'thorin']],
    [0.42, ['roac', 'thorin', 'bilbo']],
    [0.505, ['thorin', 'bilbo']],
    [0.575, COMPANY],
    [0.63, COMPANY],
    [0.642, ['thorin', 'bard', 'bilbo']],
    [0.66, ['thorin', 'bard']],
    [0.73, ['thorin', 'bard']],
    [0.784, ['thorin', 'bilbo', 'herald-of-lake-town']],
    [0.82, ['thorin', 'bilbo', 'herald-of-lake-town']],
    [0.867, ['thorin', 'bilbo', 'herald-of-lake-town']],
    [0.9, ['thorin', 'bilbo', 'herald-of-lake-town']],
    [1, ['thorin', 'bilbo']],
  ];

  it.each(HELD)('holds them at t = %s on a monitor and a phone', (t, ids) => {
    expectInFrame(scene, t, ids);
    expectOnPhone(scene, t, ids);
  });

  it('keys a portrait width on every beat of the birds, who are small on a phone', () => {
    for (const k of scene.camera!.filter((k) => k.t <= passage('warning') + 0.05)) expect(k.portrait, `portrait at ${k.t}`).toBeLessThanOrEqual(3.6);
  });

  it('has nobody standing between the camera and the birds', () => {
    // Up the sight line from each bird towards the camera (35 degrees up, from the south-east).
    const up = (35 * Math.PI) / 180;
    const toCamera = new THREE.Vector3(Math.cos(up) / Math.SQRT2, Math.sin(up), Math.cos(up) / Math.SQRT2);
    for (const [bird, t] of [['thrush', 0.02], ['thrush', 0.06], ['roac', 0.16], ['roac', 0.25], ['roac', 0.37], ['thrush', 0.25], ['thrush', 0.37]] as const) {
      const from = new THREE.Vector3(at(bird, t).x, feet(bird, t) + 0.1, at(bird, t).z);
      for (const id of COMPANY) {
        const p = at(id, t);
        const tall = FIGURE_HEIGHT * scaleOf(id);
        for (let far = 0; far < 4; far += 0.05) {
          const q = from.clone().addScaledVector(toCamera, far);
          if (q.y < feet(id, t) || q.y > feet(id, t) + tall) continue;
          expect(Math.hypot(q.x - p.x, q.z - p.z), `${id} hides the ${bird} at ${t}`).toBeGreaterThan(0.18);
        }
      }
    }
  });

  it('turns from day to evening at the wall and to morning at the parley', () => {
    const sun = (t: number) => lightAt(scene.light, t).sunIntensity;
    expect(sun(0.3)).toBeCloseTo(LIGHTS.day.sunIntensity);
    expect(sun(0.585)).toBeCloseTo(LIGHTS.evening.sunIntensity);
    for (const t of [0.67, passage('arrow'), 1]) expect(sun(t)).toBeCloseTo(LIGHTS.morning.sunIntensity);
  });

  it('can be read muted and has nobody standing in anybody', () => {
    expectReadable(scene);
    expectNoCrowding(scene, undefined, (x, z) => ground(x, z));
  });
});
