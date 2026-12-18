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
import { EventClock } from '../src/eventClock.ts';
import { framingAt, HALF_HEIGHT, zoomForShot } from '../src/scene/framing.ts';
import { kitAt, sinkMatrix } from '../src/scene/kitState.ts';
import { clipLayers } from '../src/scene/modelClips.ts';
import { lightAt, LIGHTS } from '../src/scene/lighting.ts';
import { parseModel } from '../src/scene/models.ts';
import { FIGURE_HEIGHT } from '../src/scene/seats.ts';
import { actionMix, headingAt, modelAt, onTile, poseHeight, samplePose } from '../src/timeline.ts';
import { loadCharacter } from './helpers/model.ts';
import { expectInFrame, expectNoCrowding, expectNoMarkingTime, expectOnPhone, expectReadable } from './helpers/scene.ts';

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

/** The top of the wall (or of one part: a part of it, or the heap) under (x, z) at t; -Infinity where there is none. */
function wallTop(x: number, z: number, t: number, only?: string): number {
  let top = -Infinity;
  const amounts = kitAt(scene.kit, t);
  for (const [name, part] of parts) {
    if (only ? name !== only : name === 'sink-rubble') continue;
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
  for (const name of [...WALL_PARTS, 'sink-rubble']) {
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

  it('keeps Thorin and the company with Roäc until his counsel has been read', () => {
    for (const t of during(passage('roac'), passage('wall') - 0.001)) {
      for (const id of COMPANY) expect(at(id, t).moving, `${id} stays to hear it at ${t}`).toBe(false);
    }
    // the counsel is the warning's last sentence: he is still speaking it as the passage ends
    for (const t of during(passage('warning'), passage('wall') - 0.006)) {
      expect(action('roac', t), `Roäc gives his counsel at ${t}`).toBe('talk');
      expect(Math.hypot(at('roac', t).x - STONE.x, at('roac', t).z - STONE.z), `Roäc on his stone at ${t}`).toBeLessThan(0.05);
    }
    expect(at('roac', passage('wall') + 0.04).x, 'and then flies off east').toBeGreaterThan(1);
    expect(onTile(at('roac', passage('parley')))).toBe(false);
  });

  it('has nobody march on the spot: whoever stands still is not on a walk or run key', () => expectNoMarkingTime(scene));

  it('has the company run down to the Gate once Thorin will not hear of it', () => {
    for (const id of COMPANY) {
      const off = during(passage('wall'), 1).find((t) => at(id, t).moving)!;
      expect(off, `${id} sets off at once`).toBeLessThan(passage('wall') + 0.04);
      expect(during(off, off + 0.02).some((t) => action(id, t) === 'run'), `${id} runs`).toBe(true);
    }
  });

  it('takes the company round the heap in the pool, not through it', () => {
    const through = COMPANY.flatMap((id) => {
      // stones over the ankle under either leg, while they are on the move
      const inside = during(passage('wall'), passage('parley')).filter((t) => {
        const p = at(id, t);
        return p.moving && [-0.12, 0, 0.12].some((d) => wallTop(p.x + d, p.z, t, 'sink-rubble') - feet(id, t) > 0.08);
      });
      return inside.length ? [`${id} ${inside[0]}-${inside.at(-1)}`] : [];
    });
    expect(through).toEqual([]);
  });

  // --- the wall is built, course by course, by dwarves at work (the review of PR 457) ------------

  /** How far a wall part has still to come up: 1 not there, 0 built. */
  const sunk = (part: string, t: number) => kitAt(scene.kit, t).get(part) ?? 0;
  /** While the wall is going up: from its first course to its last. */
  const building = () => during(
    SAMPLES.find((t) => t > passage('wall') && WALL_PARTS.some((p) => sunk(p, t) < 1))!,
    SAMPLES.find((t) => t > passage('wall') && WALL_PARTS.every((p) => sunk(p, t) === 0))!,
  );
  /** The model of its own that a dwarf strikes with: every dwarf's blow is one clip, and two of one clip are in step. */
  const blow = (id: string, t: number) => (wears(id, t)?.endsWith('-pick.glb') ? 'pick' : 'fist');
  const atWork = (id: string, t: number) => ['fight', 'hide'].includes(action(id, t));
  const inFront = (id: string, t: number) => !at(id, t).moving && at(id, t).z > WALL.z1 && at(id, t).z < -2.5 && feet(id, t) < 0.3;
  const above = (id: string, t: number) => at(id, t).z > WALL.z0 && at(id, t).z < WALL.z1 && at(id, t).x > WALL.x0 && at(id, t).x < WALL.x1 && feet(id, t) > 0.5;

  it('raises the wall course on course, the flanks ahead of the middle, never leaving it half seen', () => {
    for (const part of WALL_PARTS) {
      const held = new Set(building().filter((t) => sunk(part, t) === sunk(part, t + 0.002)).map((t) => sunk(part, t)));
      expect(held.size, `${part} goes up in steps`).toBeGreaterThanOrEqual(3);
      // a part is see-through above a half: that is only ever passed through
      expect(building().filter((t) => sunk(part, t) > 0.5 && sunk(part, t) < 1).length, `${part} is not left faint`).toBeLessThanOrEqual(2);
    }
    const done = (part: string) => SAMPLES.find((t) => t > passage('wall') && sunk(part, t) === 0)!;
    expect(done('sink-wall-lower')).toBeLessThan(done('sink-breach-low'));
    expect(done('sink-breach-low')).toBeLessThan(done('sink-wall-crown'));
    expect(done('sink-wall-crown')).toBeLessThan(done('sink-breach-up'));
    expect(done('sink-breach-up'), 'built as the hosts arrive').toBeLessThan(passage('parley') + 0.005);
    // the stones come out of the heap at the foot of the breach
    expect(sunk('sink-rubble', building()[0])).toBe(0);
    expect(sunk('sink-rubble', building().at(-1)!)).toBe(1);
  });

  it('never carries anybody up on a course: nobody stands on a part while it rises', () => {
    for (const t of building()) {
      for (const name of WALL_PARTS) {
        if (Math.abs(sunk(name, t + 0.0005) - sunk(name, t - 0.0005)) < 1e-6) continue;
        for (const id of COMPANY) {
          const p = at(id, t);
          // the part's own stone under the feet: the flanks are one part, with the breach between them
          const on = Math.abs(feet(id, t) - wallTop(p.x, p.z, t, name)) < 0.1;
          expect(on, `${id} rides ${name} at ${t}`).toBe(false);
        }
      }
    }
  });

  it('has them build it: some at its foot and some on it, at work and facing it', () => {
    const times = building();
    const working = (t: number) => COMPANY.filter((id) => !at(id, t).moving && atWork(id, t));
    expect(times.filter((t) => working(t).length >= 3).length / times.length, 'three at work').toBeGreaterThan(0.8);
    expect(times.filter((t) => COMPANY.filter((id) => inFront(id, t) && atWork(id, t)).length >= 2).length / times.length, 'at the foot').toBeGreaterThan(0.6);
    expect(times.filter((t) => COMPANY.filter((id) => above(id, t) && atWork(id, t)).length >= 1).length / times.length, 'on the courses').toBeGreaterThan(0.3);
    for (const t of times) {
      for (const id of working(t).filter((id) => !above(id, t))) {
        const p = at(id, t);
        expect(offLook(id, t, p.x, (WALL.z0 + WALL.z1) / 2), `${id} faces the work at ${t}`).toBeLessThan(60);
      }
    }
    // with tools: the picks in the company strike at the face
    const picks = COMPANY.filter((id) => times.some((t) => blow(id, t) === 'pick' && action(id, t) === 'fight'));
    expect(picks.length, `picks: ${picks.join(' ')}`).toBeGreaterThanOrEqual(2);
  });

  it('has no two dwarves strike in step, and no rank of them move as one', () => {
    for (const t of during(passage('wall'), passage('arrow'))) {
      for (const kind of ['pick', 'fist'] as const) {
        const striking = COMPANY.filter((id) => action(id, t) === 'fight' && blow(id, t) === kind);
        expect(striking.length, `${striking.join(' and ')} strike as one at ${t}`).toBeLessThanOrEqual(1);
      }
    }
    // they come onto the wall one after another, not all at once
    const up = COMPANY.map((id) => [id, SAMPLES.find((t) => t > passage('wall') && above(id, t) && feet(id, t) > CROWN - 0.12)] as const);
    const climbs = up.map(([, t]) => t).filter((t): t is number => t !== undefined).sort((a, b) => a - b);
    expect(climbs.length).toBeGreaterThanOrEqual(10);
    climbs.slice(1).forEach((t, i) => expect(t - climbs[i], `one after another: ${up.filter(([, u]) => u === t || u === climbs[i]).map(([id]) => id)} at ${t}`).toBeGreaterThanOrEqual(0.001));
  });

  it('keeps everybody on their feet: on the ground, or on stone that is there', () => {
    for (const t of during(passage('wall') + 0.05, 1)) {
      for (const id of COMPANY) {
        const p = at(id, t);
        const top = Math.max(ground(p.x, p.z), wallTop(p.x, p.z, t));
        expect(feet(id, t) - top, `${id} sunk into it at ${t}`).toBeGreaterThan(-0.09);
        // off the stone only while climbing, which nobody does for long
        if (feet(id, t) - top > 0.12) expect(feet(id, t + 0.012) - Math.max(ground(at(id, t + 0.012).x, at(id, t + 0.012).z), wallTop(at(id, t + 0.012).x, at(id, t + 0.012).z, t + 0.012)), `${id} hangs in the air at ${t}`).toBeLessThan(0.12);
      }
    }
    // all but Bombur, too stout for the climb, who stays in the porch
    for (const id of COMPANY.filter((id) => id !== 'bombur')) for (const t of during(passage('parley') + 0.035, 1)) expect(feet(id, t), `${id} on the crown at ${t}`).toBeGreaterThan(CROWN - 0.12);
    for (const id of ['thorin', 'bilbo']) for (const t of during(passage('parley') + 0.016, 1)) expect(feet(id, t), `${id} there to meet Bard at ${t}`).toBeGreaterThan(CROWN - 0.12);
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
    // the draw is one pass of the clip from its keyframe to the next, on any clock
    const keys = track('thorin').keyframes;
    const k = keys.findIndex((f) => f.action === 'fight' && f.t > passage('arrow'));
    const loose = keys[k].t + LOOSE * (keys[k + 1].t - keys[k].t);
    const struck = SAMPLES.find((t) => wears(herald, t) === SHOT_SHIELD)!;
    expect(struck).toBeGreaterThanOrEqual(loose);
    expect(struck - loose).toBeLessThan(0.2 / scene.durationSeconds + 1 / 1000);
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

describe('the gathering of the clouds, on every clock it can be told on', () => {
  // The site runs a clip on the recording's length, not the staging's: what a clip does at a moment must not move with it.
  const clocks = [['muted', null], ['en', 'en'], ['es', 'es']] as const;
  const takes = { en: 78.9, es: 84.8 };

  it.each(clocks)('looses the arrow once, as it turns up in the shield (%s)', async (_name, lang) => {
    const seconds = lang ? takes[lang] : new EventClock(scene, null).duration;
    const clip = (await loadCharacter('thorin', 'thorin-bow')).clips.find((c) => c.name === 'fight')!.duration;
    const phase = (t: number) => {
      const [layer] = clipLayers(actionMix(track('thorin'), t, seconds), seconds, t, 0).filter((l) => l.action === 'fight');
      return layer === undefined ? undefined : (layer as { through?: number }).through ?? ((layer.seconds % clip) + clip) % clip / clip;
    };
    const drawn = SAMPLES.filter((t) => wears('thorin', t) === BOW && action('thorin', t) === 'fight');
    const loosed = drawn.filter((t, i) => i > 0 && phase(drawn[i - 1])! < LOOSE && phase(t)! >= LOOSE);
    expect(loosed.length, 'loosed once').toBe(1);
    expect(drawn.filter((t, i) => i > 0 && phase(t)! < phase(drawn[i - 1])! - 0.5), 'never a second arrow nocked').toEqual([]);
    const struck = SAMPLES.find((t) => wears('herald-of-lake-town', t) === SHOT_SHIELD)!;
    expect(Math.abs(struck - loosed[0]) * seconds, 'strikes as it leaves').toBeLessThan(0.3);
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
    [0.505, ['roac', 'thorin', 'bilbo']],
    [0.56, ['dwalin', 'bofur']],
    [0.6, ['dwalin', 'gloin', 'fili', 'kili', 'thorin']],
    [0.625, ['fili', 'kili', 'thorin']],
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

  it('holds Roäc, Thorin, Bilbo and Balin through the whole warning, on a monitor and a phone', () => {
    for (const t of during(passage('warning'), passage('wall'))) {
      expectInFrame(scene, t, ['roac', 'thorin', 'bilbo', 'balin']);
      expectOnPhone(scene, t, ['roac', 'thorin', 'bilbo', 'balin']);
    }
  });

  // The app's own layout at 1280x800 (src/style.css): the stage starts right of the sidebar, the event's card floats over it.
  const desks = [['open', 380], ['closed', 76]] as const;
  it.each(desks)('keeps Thorin and Roäc clear of the event card with the sidebar %s', (_name, sidebar) => {
    const card = { left: sidebar + 20, right: sidebar + 340, top: 68, bottom: 250 };
    for (const t of during(passage('roac'), passage('wall'))) {
      const shot = framingAt(scene.camera, t)!;
      const ppu = (400 * zoomForShot(shot, (1280 - sidebar) / 800)) / HALF_HEIGHT;
      for (const id of ['thorin', 'roac']) {
        const p = at(id, t);
        const x = sidebar + (1280 - sidebar) / 2 + ((p.x - shot.x - (p.z - shot.z)) / Math.SQRT2) * ppu;
        const up = (y: number) => 400 - (-(p.x - shot.x + p.z - shot.z) / Math.sqrt(6) + (y - 0.9) * Math.sqrt(2 / 3)) * ppu;
        const head = up(feet(id, t) + FIGURE_HEIGHT * scaleOf(id)), foot = up(feet(id, t));
        const half = (FIGURE_HEIGHT * scaleOf(id) * 0.25) * ppu;
        const clear = x - half > card.right || x + half < card.left || head > card.bottom || foot < card.top;
        expect(clear, `${id} is behind the card at ${t}: x ${x.toFixed(0)}, y ${head.toFixed(0)} to ${foot.toFixed(0)}`).toBe(true);
        expect(x - half, `${id} is past the sidebar at ${t}`).toBeGreaterThan(sidebar);
      }
    }
  });

  it('does not lay the drawn bow over Bilbo', () => {
    const shot = framingAt(scene.camera, 0.866)!;
    const across = (id: string) => (at(id, 0.866).x - shot.x - (at(id, 0.866).z - shot.z)) / Math.SQRT2;
    expect(across('thorin') - across('bilbo'), 'room for the bow between them on screen').toBeGreaterThan(0.75);
  });

  it('keys a portrait width on every beat of the birds, who are small on a phone', () => {
    for (const k of scene.camera!.filter((k) => k.t <= passage('warning') + 0.05)) expect(k.portrait, `portrait at ${k.t}`).toBeLessThanOrEqual(3.6);
  });

  it('has nobody standing between the camera and the birds', () => {
    // Up the sight line from each bird towards the camera (35 degrees up, from the south-east).
    const up = (35 * Math.PI) / 180;
    const toCamera = new THREE.Vector3(Math.cos(up) / Math.SQRT2, Math.sin(up), Math.cos(up) / Math.SQRT2);
    const moments: (readonly ['thrush' | 'roac', number])[] = [
      ['thrush', 0.02], ['thrush', 0.06], ['roac', 0.16], ['roac', 0.25], ['thrush', 0.25], ['thrush', 0.37],
      // the whole of the warning, every moment of it
      ...during(passage('warning'), passage('wall')).map((t) => ['roac', t] as const),
    ];
    for (const [bird, t] of moments) {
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
