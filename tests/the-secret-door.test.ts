// "The Secret Door on Durin's Day" (#296), read as the site reads it: who is where at each passage (the
// scene's order, docs/ART.md "Lessons from the Unexpected Party"), that the company comes up the path
// into the hidden bay, tries the wall with picks and gives up, that Bilbo keeps watch from the step, that
// the thrush lands on the grey stone and cracks its snail there, that the last ray shows the keyhole
// before anybody moves to it, that Thorin runs with the key only once Bilbo calls, and that the door
// swings with the company at it; that the picks, the key and the snail meet what they are used on, that
// nobody walks through the rock, that the shot holds each passage on a monitor and on a phone and that the
// dusk is never too dark to see by. Pure samplers on the real staging, the packed kit and the models.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { EventDetail, Track } from '../src/data/types.ts';
import { framingAt, framingWidth, PHONE_ASPECT } from '../src/scene/framing.ts';
import { gradeFor, graded } from '../src/scene/grade.ts';
import { heightField } from '../src/scene/ground.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { lightAt, LIGHTS } from '../src/scene/lighting.ts';
import { parseModel, type Model } from '../src/scene/models.ts';
import { FIGURE_HEIGHT, sitY } from '../src/scene/seats.ts';
import { headingAt, modelAt, onTile, poseHeight, samplePose } from '../src/timeline.ts';
import { faces, loadCharacter, posedBy } from './helpers/model.ts';
import { clipAt, everyClock, expectInFrame, expectNoCrowding, expectOnPhone, expectReadable, expectSeated } from './helpers/scene.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'the-secret-door') as EventDetail;
const scaleOf = (id: string) => built.index.characters.find((c) => c.id === id)!.scale ?? 1;

// The tile's own numbers (scripts/models/blender/erebor_door.py, docs/MODELS.md).
const WALL_Z = -4.8;
const KEYHOLE = new THREE.Vector3(0.23, 0.72, WALL_Z);
const STONE = { x: -1.1, z: -2.9, top: 0.32 };
const STEP = { x: -3.7, z: 0.9, top: 0.2 };
const PATH: [number, number][] = [[5.3, 7.0], [5.0, 5.7], [4.2, 4.4], [3.0, 3.2]];

const DWARVES = ['thorin', 'balin', 'dwalin', 'fili', 'kili', 'dori', 'nori', 'ori', 'oin', 'gloin', 'bifur'];
const PICKERS = ['thorin', 'dwalin', 'gloin'];
const pickModel = (id: string) => `data/models/characters/${id}/${id}-pick.glb`;
const KEY_MODEL = 'data/models/characters/thorin/thorin-key.glb';
const PUSH_MODEL = 'data/models/characters/thorin/thorin-push.glb';
const SNAIL_MODEL = 'data/models/characters/thrush/thrush-snail.glb';

const SAMPLES = Array.from({ length: 2001 }, (_, i) => i / 2000);
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const track = (id: string) => scene.tracks.find((t) => t.characterId === id) as Track;
const at = (id: string, t: number) => samplePose(track(id), t);
const action = (id: string, t: number) => at(id, t).action;
/** The model a figure wears at t: what it `becomes`, else the track's own. */
const wears = (id: string, t: number) => modelAt(track(id), t) ?? track(id).model;
const heading = (id: string, t: number) => headingAt(track(id), t, scene.durationSeconds);
/** How far the figure's facing is off the way to (x, z), in degrees. */
const offLook = (id: string, t: number, x: number, z: number) => {
  const p = at(id, t);
  const d = Math.atan2(x - p.x, z - p.z) - heading(id, t);
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 180 / Math.PI;
};
const near = (p: { x: number; z: number }, x: number, z: number) => Math.hypot(p.x - x, p.z - z);
// The path, and on into the hollow the way the file goes.
const ENTRY: [number, number][] = [...PATH, [2.2, 2.2], [1.4, 1.2], [0.4, 0.35]];
const onEntry = (p: { x: number; z: number }) => Math.min(...ENTRY.slice(1).map(([bx, bz], i) => {
  const [ax, az] = ENTRY[i];
  const k = Math.max(0, Math.min(1, ((p.x - ax) * (bx - ax) + (p.z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
  return Math.hypot(p.x - ax - k * (bx - ax), p.z - az - k * (bz - az));
}));
/** The `t` at which a kit part first reaches `amount`. */
const when = (part: string, amount: number) => SAMPLES.find((t) => (kitAt(scene.kit, t).get(part) ?? 0) === amount && t > 0)!;
const during = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t < to);
const cues = (cue: string) => (scene.sound ?? []).filter((s) => s.cue === cue).map((s) => s.t);

let tile: THREE.Group;
let ground: (x: number, z: number) => number;
/** Every face of the kit that stands above what is walked on, as triangles. */
let solids: { box: THREE.Box3; tri: THREE.Triangle }[];
const models = new Map<string, Model>();
/** The kit's tools that are part of the ground itself (wood and iron), each leaf of the door, and each striker's pick. */
const tools: { box: THREE.Box3; tri: THREE.Triangle }[] = [];
const leaves = new Map<string, THREE.Triangle[]>();
const pickParts = new Map<string, { box: THREE.Box3; tri: THREE.Triangle }[]>();

beforeAll(async () => {
  const bytes = fs.readFileSync(path.join(root, 'assets/kits/erebor/secret-door.glb'));
  tile = (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene as THREE.Group;
  tile.updateMatrixWorld(true);
  const g = heightField(tile.getObjectByName('terrain')!, tile.getObjectByName('walk')!);
  ground = (x, z) => g(x, z) ?? 0;
  solids = [];
  const trisOf = (o: THREE.Mesh) => {
    const pos = o.geometry.getAttribute('position'), index = o.geometry.index!;
    return [...Array(index.count / 3)].map((_, i) => {
      const v = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, index.getX(i * 3 + k)).applyMatrix4(o.matrixWorld));
      return { tri: new THREE.Triangle(v[0], v[1], v[2]), box: new THREE.Box3().setFromPoints(v) };
    });
  };
  tile.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const names: string[] = [];
    for (let p: THREE.Object3D | null = o; p; p = p.parent) names.push(p.name);
    const leaf = names.find((n) => n.startsWith('sink-door-'));
    if (leaf) leaves.set(leaf.slice(10), [...(leaves.get(leaf.slice(10)) ?? []), ...trisOf(o).map((s) => s.tri)]);
    const pick = names.find((n) => n.startsWith('sink-pick-'));
    if (pick) pickParts.set(pick.slice(10), [...(pickParts.get(pick.slice(10)) ?? []), ...trisOf(o)]);
    const material = (o.material as THREE.Material).name;
    if (!leaf && !pick && /^(wood_dark|iron)/.test(material)) tools.push(...trisOf(o));
  });
  tile.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    for (let p: THREE.Object3D | null = o; p; p = p.parent) if (/^(terrain|walk|plinth|sink-|burn-)/.test(p.name)) return;
    const pos = o.geometry.getAttribute('position'), index = o.geometry.index!;
    for (let i = 0; i < index.count; i += 3) {
      const v = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, index.getX(i + k)).applyMatrix4(o.matrixWorld));
      solids.push({ tri: new THREE.Triangle(v[0], v[1], v[2]), box: new THREE.Box3().setFromPoints(v) });
    }
  });
  for (const t of SAMPLES) {
    for (const id of ['bilbo', ...DWARVES, 'thrush']) {
      const file = fileOf(id, t);
      if (!models.has(file)) models.set(file, await loadCharacter(id, file));
    }
  }
});

/** Which .glb a figure wears at t: its usual model where it has no other. */
const fileOf = (id: string, t: number) => path.basename(wears(id, t) ?? `${id}.glb`, '.glb');

/** A model's vertices where the figure is drawn at `t`, posed by `clip` at `f` of its length. */
function placed(id: string, file: string, t: number, clip: string, f: number) {
  const p = at(id, t), h = heading(id, t), drawn = FIGURE_HEIGHT * scaleOf(id);
  const feet = poseHeight(p, ground);
  return posedBy(models.get(file)!, clip, f).all.map((v) => ({
    bone: v.bone,
    p: new THREE.Vector3(p.x + drawn * (v.p.x * Math.cos(h) + v.p.z * Math.sin(h)), feet + drawn * v.p.y,
      p.z + drawn * (v.p.z * Math.cos(h) - v.p.x * Math.sin(h))),
  }));
}
const PHASES = Array.from({ length: 24 }, (_, i) => i / 24);

/** A figure's mesh as the site draws it at `t`, at `f` of the clip it plays. */
interface Body { v: THREE.Vector3[]; bone: string[]; f: [number, number, number][]; box: THREE.Box3 }
const poses = new Map<string, { p: THREE.Vector3; bone: string }[]>();
const faceLists = new Map<string, [number, number, number][]>();
function body(id: string, t: number, f: number): Body {
  const p = at(id, t), h = heading(id, t), drawn = FIGURE_HEIGHT * scaleOf(id);
  const feet = poseHeight(p, ground), file = fileOf(id, t), clip = p.action ?? 'idle';
  const key = `${file} ${clip} ${f}`;
  if (!poses.has(key)) poses.set(key, posedBy(models.get(file)!, clip, f).all.map((v) => ({ p: v.p.clone(), bone: v.bone })));
  if (!faceLists.has(file)) faceLists.set(file, faces(models.get(file)!));
  const c = Math.cos(h), s = Math.sin(h);
  const v = poses.get(key)!.map(({ p: q }) => new THREE.Vector3(p.x + drawn * (q.x * c + q.z * s), feet + drawn * q.y, p.z + drawn * (q.z * c - q.x * s)));
  return { v, bone: poses.get(key)!.map((q) => q.bone), f: faceLists.get(file)!, box: new THREE.Box3().setFromPoints(v) };
}

type Solid = { box: THREE.Box3; tri: THREE.Triangle };
const trisIn = (b: Body, region: THREE.Box3): Solid[] => b.f.flatMap(([i, j, k]) => {
  const box = new THREE.Box3().setFromPoints([b.v[i], b.v[j], b.v[k]]);
  return box.intersectsBox(region) ? [{ box, tri: new THREE.Triangle(b.v[i], b.v[j], b.v[k]) }] : [];
});
const ray = new THREE.Ray(), hit = new THREE.Vector3();
/** Whether an edge of one of `edges` passes through a face of `into`. */
const pierces = (edges: Solid[], into: Solid[]) => edges.some(({ box, tri }) => into.some((s) => box.intersectsBox(s.box) && [[tri.a, tri.b], [tri.b, tri.c], [tri.c, tri.a]].some(([a, b]) => {
  const length = a.distanceTo(b);
  ray.set(a, b.clone().sub(a).normalize());
  return ray.intersectTriangle(s.tri.a, s.tri.b, s.tri.c, false, hit) !== null && hit.distanceTo(a) <= length;
})));
const cross = (a: Solid[], b: Solid[]) => pierces(a, b) || pierces(b, a);

describe('the cast', () => {
  it('is Bilbo, the eleven dwarves on the Mountain and the thrush; Bofur and Bombur stay at the camp below', () => {
    expect(scene.tracks.map((t) => t.characterId).sort()).toEqual(['bilbo', ...DWARVES, 'thrush'].sort());
  });
});

describe('the company comes up the path into the bay', () => {
  const walkers = ['bilbo', ...DWARVES];
  it('is walking in along the path as the words begin, a file behind its head', () => {
    for (const id of walkers) {
      expect(action(id, 0.02), id).toBe('walk');
      expect(onTile(at(id, 0.004)), id).toBe(true);
    }
    for (const id of walkers) expect(onEntry(at(id, 0.004)), `${id} on the way in`).toBeLessThan(0.35);
    expect(walkers.filter((id) => at(id, 0.004).z > 3.2).length, 'still on the path').toBeGreaterThanOrEqual(3);
  });

  it('is up on the floor of the hollow as they find it, spread to the wall and the stone', () => {
    const t = passage('bay') + 0.1;
    for (const id of walkers) expect(ground(at(id, t).x, at(id, t).z), id).toBeGreaterThan(-0.15);
    expect(near(at('bilbo', t), STONE.x, STONE.z), 'Bilbo by the grey stone').toBeLessThan(1.6);
    expect(walkers.filter((id) => at(id, t).z < -3).length, 'dwarves up at the wall').toBeGreaterThanOrEqual(3);
  });
});

describe('the rock will not open', () => {
  const beat = () => during(passage('waiting'), passage('thrush'));

  it.each(PICKERS)('%s takes up a pick in this passage only and strikes the wall with it, then stops', (id) => {
    for (const t of SAMPLES) {
      if (wears(id, t) === pickModel(id)) {
        expect(t).toBeGreaterThanOrEqual(passage('waiting'));
        expect(t).toBeLessThan(passage('thrush'));
      }
    }
    const striking = beat().filter((t) => action(id, t) === 'fight');
    expect((striking.length / 2000) * scene.durationSeconds, 'seconds of striking').toBeGreaterThan(3);
    for (const t of striking) {
      expect(wears(id, t), `${id} at ${t}`).toBe(pickModel(id));
      expect(offLook(id, t, at(id, t).x, WALL_Z), `${id} at ${t} faces the wall`).toBeLessThan(25);
      expect(at(id, t).z, `${id} at ${t} is at the wall`).toBeGreaterThan(-4.55);
      expect(at(id, t).z).toBeLessThan(-3.8);
    }
    expect(action(id, passage('thrush') - 0.002), 'has given up').not.toBe('fight');
  });

  it('keeps Bilbo on the step, looking west, while they try', () => {
    const t = passage('waiting') + 0.1;
    expect(near(at('bilbo', t), STEP.x, STEP.z)).toBeLessThan(0.05);
    expect(action('bilbo', t)).toBe('sit');
    expectSeated(scene, ['bilbo'], passage('waiting') + 0.08, passage('thrush'), { body: 'hobbit', height: STEP.top });
    const sat = track('bilbo').keyframes.find((k) => k.action === 'sit')!;
    expect(sat.look!.x).toBeLessThan(-6);
    expect(sat.y).toBeCloseTo(sitY(STEP.top, 'hobbit', 1), 2);
  });

  it('has the others sit down out of spirits once the picks have failed', () => {
    const t = passage('thrush') - 0.005;
    expect(DWARVES.filter((id) => action(id, t) === 'sit').length).toBeGreaterThanOrEqual(8);
  });
});

describe('the thrush', () => {
  const thrush = () => at('thrush', passage('thrush') + 0.06);

  it('is away until its passage and on the grey stone soon after it begins', () => {
    for (const t of during(0, passage('thrush') - 0.01)) expect(onTile(at('thrush', t)), `at ${t}`).toBe(false);
    expect(near(thrush(), STONE.x, STONE.z)).toBeLessThan(0.1);
    expect(thrush().y ?? 0).toBeCloseTo(STONE.top, 2);
  });

  it('carries a snail and knocks it on the stone', () => {
    const knocking = during(passage('thrush'), when('burn-ray', 1)).filter((t) => action('thrush', t) === 'fight');
    expect((knocking.length / 2000) * scene.durationSeconds, 'seconds of knocking').toBeGreaterThan(5);
    for (const t of knocking) {
      expect(wears('thrush', t)).toBe(SNAIL_MODEL);
      expect(near(at('thrush', t), STONE.x, STONE.z)).toBeLessThan(0.1);
    }
    expect(cues('knock').length, 'the snail is heard on the stone').toBeGreaterThanOrEqual(3);
    for (const t of cues('knock')) expect(action('thrush', t), `knock at ${t}`).toBe('fight');
  });

  it('brings the snail down on the stone’s top, and never into it', () => {
    const t = SAMPLES.find((u) => action('thrush', u) === 'fight')!;
    const lows = PHASES.map((f) => Math.min(...placed('thrush', 'thrush-snail', t, 'fight', f).filter((v) => v.bone === 'snail').map((v) => v.p.y)));
    expect(Math.min(...lows), 'the snail strikes').toBeLessThan(STONE.top + 0.035);
    expect(Math.min(...lows)).toBeGreaterThan(STONE.top - 0.03);
    expect(Math.max(...lows), 'and lifts again').toBeGreaterThan(STONE.top + 0.08);
  });

  it('has Bilbo watch it from beside the stone', () => {
    const t = passage('keyhole') - 0.01;
    expect(near(at('bilbo', t), STONE.x, STONE.z)).toBeLessThan(1.6);
    expect(offLook('bilbo', t, STONE.x, STONE.z)).toBeLessThan(30);
  });
});

describe('the keyhole', () => {
  it('shows with nobody yet at it: the last ray and the flake are the story’s own', () => {
    for (const t of during(passage('keyhole'), passage('door'))) {
      for (const id of DWARVES) expect(near(at(id, t), KEYHOLE.x, KEYHOLE.z), `${id} at ${t}`).toBeGreaterThan(1);
      expect(DWARVES.every((id) => action(id, t) !== 'run'), `at ${t}`).toBe(true);
    }
  });

  it('is seen by Bilbo, who looks to it', () => {
    const t = passage('keyhole') + 0.08;
    expect(offLook('bilbo', t, KEYHOLE.x, KEYHOLE.z)).toBeLessThan(30);
    const thought = track('bilbo').keyframes.find((k) => k.thought?.en.includes('keyhole'))!;
    expect(thought.t).toBeGreaterThanOrEqual(when('sink-flake', 1));
  });
});

describe('the door', () => {
  const shut = () => when('sink-door-shut', 1);
  const turning = () => during(passage('door'), 1).filter((t) => action('thorin', t) === 'fight' && wears('thorin', t) !== PUSH_MODEL);

  it('starts with Bilbo calling, then Thorin running with the key', () => {
    expect(action('bilbo', passage('door') + 0.003)).toBe('talk');
    const run = SAMPLES.find((t) => action('thorin', t) === 'run')!;
    expect(run).toBeGreaterThan(passage('door') + 0.008);
    expect(run).toBeLessThan(passage('door') + 0.05);
    for (const t of during(run, shut())) if (action('thorin', t) === 'run') expect(wears('thorin', t)).toBe(KEY_MODEL);
  });

  it('turns the key in the keyhole before the leaf moves', () => {
    expect((turning().length / 2000) * scene.durationSeconds, 'seconds at the lock').toBeGreaterThan(2);
    expect(turning()[0]).toBeLessThan(shut() - 0.02);
    for (const t of turning()) expect(wears('thorin', t)).toBe(KEY_MODEL);
    const t = turning()[0] + 0.005;
    for (const f of PHASES) {
      const prop = placed('thorin', 'thorin-key', t, 'fight', f).filter((v) => v.bone === 'prop');
      expect(prop.length).toBeGreaterThan(0);
      expect(Math.min(...prop.map((v) => v.p.distanceTo(KEYHOLE))), `key at phase ${f}`).toBeLessThan(0.1);
      expect(Math.min(...placed('thorin', 'thorin-key', t, 'fight', f).map((v) => v.p.z)), `through the wall at ${f}`)
        .toBeGreaterThan(WALL_Z - 0.04);
    }
  });

  it('swings with the company at it, pushing', () => {
    const t = when('sink-door-open', 0) + 0.008;
    expect(DWARVES.filter((id) => near(at(id, t), 0.42, WALL_Z) < 1.6).length).toBeGreaterThanOrEqual(5);
    for (const id of DWARVES) expect(at(id, t).z, id).toBeGreaterThan(WALL_Z + 0.25);
    expect(kitAt(scene.kit, 1).get('sink-door-open') ?? 0).toBe(0);
    expect(cues('door').some((c) => Math.abs(c - shut()) < 0.01), 'the hinges are heard').toBe(true);
  });
});

/** The dwarves with a hand on the leaf that stands at `t`. */
function handsOnDoor(t: number): string[] {
  const shown = ['shut', 'a1', 'a2', 'open'].find((a) => (kitAt(scene.kit, t).get(`sink-door-${a}`) ?? 0) === 0)!;
  const leaf = leaves.get(shown)!;
  return DWARVES.filter((id) => {
    if (near(at(id, t), 0.42, WALL_Z) > 1.3) return false;
    const b = body(id, t, 0);
    const on = new THREE.Vector3();
    return b.v.some((v, i) => /^hand/.test(b.bone[i]) && leaf.some((tri) => tri.closestPointToPoint(v, on).distanceTo(v) < 0.07));
  });
}

describe('the dwarves push the door', () => {
  const opening = () => when('sink-door-shut', 1);
  it('has two or more with their hands on the leaf before it moves, and as it starts to', () => {
    for (const t of during(opening() - 0.02, opening())) expect(handsOnDoor(t).length, `at ${t}`).toBeGreaterThanOrEqual(2);
    const giving = (opening() + when('sink-door-a2', 0)) / 2;   // while the leaf stands at its first angle
    expect(handsOnDoor(giving).length, `at ${giving}`).toBeGreaterThanOrEqual(2);
  });

  const eye = new THREE.Vector3(1, 1, 1).normalize();
  const points = [...Array(8)].flatMap((_, i) => [...Array(10)].map((__, j) =>
    new THREE.Vector3(0.09 + i * 0.096, 0.08 + j * 0.115, WALL_Z)));
  /** The share of the doorway that somebody stands in front of, as the camera sees it. */
  const hidden = (t: number) => {
    const bodies = ['bilbo', ...DWARVES].map((id) => body(id, t, 0));
    const triangles = bodies.flatMap((b) => b.f.map(([i, j, k]) => [b.v[i], b.v[j], b.v[k]]));
    return points.filter((from) => {
      ray.set(from, eye);
      return triangles.some(([a, b, c]) => ray.intersectTriangle(a, b, c, false, hit) !== null);
    }).length / points.length;
  };
  const gives = () => when('sink-door-a2', 0);

  it('is not hidden by those pushing: their arms cross its edges, no more', () => {
    for (const t of during(opening() - 0.02, gives()).filter((_, i) => i % 6 === 0)) {
      expect(hidden(t), `share of the doorway hidden at ${t}`).toBeLessThanOrEqual(0.2);
    }
  });

  it('is in sight as it swings open and after: nobody stands in front of the dark', () => {
    for (const t of during(gives() + 0.004, 1).filter((_, i) => i % 6 === 0).concat(1)) {
      expect(hidden(t), `share of the doorway hidden at ${t}`).toBeLessThanOrEqual(0.1);
    }
  });
});

describe('nobody passes through anybody or anything lying about', () => {
  const figures = ['bilbo', ...DWARVES];
  it('has no figure’s mesh through another’s at any of 1001 moments', () => {
    const hits: string[] = [];
    for (let n = 0; n <= 1000 && hits.length < 8; n++) {
      const t = n / 1000;
      const here = figures.filter((id) => onTile(at(id, t)));
      const made = new Map<string, Body>();
      const of = (id: string, f: number) => made.get(id + f) ?? made.set(id + f, body(id, t, f)).get(id + f)!;
      for (let i = 0; i < here.length; i++) {
        for (let j = i + 1; j < here.length; j++) {
          const a = at(here[i], t), b = at(here[j], t);
          if (near(a, b.x, b.z) > 0.6) continue;
          const touching = [0, 0.25, 0.5, 0.75].some((f) => {
            const x = of(here[i], f), y = of(here[j], f);
            const region = x.box.clone().intersect(y.box);
            return !region.isEmpty() && cross(trisIn(x, region), trisIn(y, region));
          });
          if (touching) hits.push(`${here[i]} and ${here[j]} at ${t} (${near(a, b.x, b.z).toFixed(2)} apart)`);
        }
      }
    }
    expect(hits).toEqual([]);
  }, 120_000);

  it('has no figure’s mesh through a pick lying in the grass', () => {
    const hits = new Set<string>();
    for (let n = 0; n <= 1000; n++) {
      const t = n / 1000;
      const lying = [...tools, ...PICKERS.flatMap((id) => (kitAt(scene.kit, t).get(`sink-pick-${id}`) ?? 0) === 0 ? pickParts.get(id) ?? [] : [])];
      for (const id of figures) {
        if (!onTile(at(id, t))) continue;
        if (!lying.some((s) => Math.hypot(s.tri.a.x - at(id, t).x, s.tri.a.z - at(id, t).z) < 0.9)) continue;
        const b = body(id, t, 0);
        const region = lying.filter((s) => s.box.intersectsBox(b.box));
        if (region.length && cross(region, trisIn(b, b.box))) hits.add(`${id} at ${t}`);
      }
    }
    expect([...hits].slice(0, 8)).toEqual([]);
  }, 120_000);
});

describe('the picks', () => {
  it.each(PICKERS)('%s’s pick is in the hand or lying in the grass, one or the other at every moment', (id) => {
    expect(pickParts.get(id)?.length, 'a pick of the kit for each').toBeGreaterThan(0);
    for (const t of SAMPLES) {
      const inHand = wears(id, t) === pickModel(id);
      const lies = (kitAt(scene.kit, t).get(`sink-pick-${id}`) ?? 0) === 0;
      expect(lies, `at ${t}, in hand ${inHand}`).toBe(!inHand);
    }
  });

  it('reach the wall with their points and no further, and nobody stands in the swing', () => {
    for (const id of PICKERS) {
      const t = SAMPLES.find((u) => u >= passage('waiting') && action(id, u) === 'fight')!;
      const reach = PHASES.map((f) => placed(id, `${id}-pick`, t, 'fight', f));
      const deepest = reach.map((verts) => Math.min(...verts.map((v) => v.p.z)));
      expect(Math.min(...deepest), `${id} strikes the wall`).toBeLessThan(WALL_Z + 0.12);
      expect(Math.min(...deepest), `${id} goes no further`).toBeGreaterThan(WALL_Z - 0.08);
      const others = ['bilbo', ...DWARVES].filter((o) => o !== id);
      for (const verts of reach) {
        for (const o of others) {
          const p = at(o, t);
          const hit = verts.some((v) => v.bone === 'prop' && v.p.y < FIGURE_HEIGHT * scaleOf(o) && near(v.p, p.x, p.z) < 0.18);
          expect(hit, `${id}'s pick in ${o} at ${t}`).toBe(false);
        }
      }
    }
  });

  it('are heard where they strike', () => {
    expect(cues('crack').filter((t) => t < passage('thrush')).length).toBeGreaterThanOrEqual(3);
    for (const t of cues('crack')) {
      if (t < passage('thrush')) expect(PICKERS.some((id) => action(id, t) === 'fight'), `crack at ${t}`).toBe(true);
    }
  });
});

// A moment inside a clip falls at the same `t` whatever the clock's length only when the stroke is done
// `once`, a keyframe a stroke (#458): these ask it of the clip as drawn, on every clock the scene can have.
describe('each stroke lands on its sound, on every clock', () => {
  const clipSeconds = (file: string) => models.get(file)!.clips.find((c) => c.name === 'fight')!.duration;
  const cracks = () => cues('crack').filter((t) => t < passage('thrush'));
  const knocks = () => cues('knock');
  const strokes = (id: string) => track(id).keyframes.flatMap((k, i, ks) => k.action === 'fight' && k.once ? [[k.t, ks[i + 1]!.t] as const] : []);
  /** The phase of `id`'s stroke drawn at the sound's `t` on a clock of `seconds`, faded in and weighing all. */
  const drawn = (id: string, file: string, t: number, seconds: number) => {
    const clip = clipAt(track(id), t, seconds, clipSeconds(file))!;
    expect(clip.w, `${id} at ${t} on ${seconds} s`).toBe(1);
    return clip.phase;
  };

  it.each(PICKERS)('%s’s pick meets the rock as the crack is heard, not while it is raised', (id) => {
    const file = `${id}-pick`;
    /** How far in toward the wall the pick's iron comes at `phase` of its stroke: the least z. */
    const reach = (t: number, phase: number) => Math.min(...placed(id, file, t, 'fight', phase).filter((v) => v.bone === 'prop').map((v) => v.p.z));
    for (const c of cracks()) {
      const deepest = Math.min(...PHASES.map((f) => reach(c, f)));
      for (const [name, seconds] of everyClock(scene)) {
        const phase = drawn(id, file, c, seconds);
        expect(reach(c, phase), `${name}: on the rock at the crack ${c}`).toBeLessThan(deepest + 0.03);
        expect(reach(c, phase - 0.1), `${name}: still on its way just before ${c}`).toBeGreaterThan(deepest + 0.05);
      }
    }
  });

  it('has the thrush’s snail meet the stone as each knock is heard', () => {
    const low = (t: number, phase: number) => Math.min(...placed('thrush', 'thrush-snail', t, 'fight', phase).filter((v) => v.bone === 'snail').map((v) => v.p.y));
    for (const c of knocks()) {
      for (const [name, seconds] of everyClock(scene)) {
        const phase = drawn('thrush', 'thrush-snail', c, seconds);
        expect(low(c, phase), `${name}: on the stone at the knock ${c}`).toBeLessThan(STONE.top + 0.035);
        expect(low(c, phase - 0.12), `${name}: still coming down just before ${c}`).toBeGreaterThan(STONE.top + 0.05);
      }
    }
  });

  it('is heard once for every stroke, each at about the pace the clip was made for', () => {
    for (const [ids, file, heard] of [[PICKERS, undefined, cracks()], [['thrush'], 'thrush-snail', knocks()]] as const) {
      for (const id of ids) {
        const made = clipSeconds(file ?? `${id}-pick`);
        expect(strokes(id).length, `${id}'s strokes`).toBe(heard.length);
        strokes(id).forEach(([from, to], i) => {
          expect(heard[i], `${id}'s stroke from ${from}`).toBeGreaterThan(from);
          expect(heard[i]!).toBeLessThan(to);
          for (const [name, seconds] of everyClock(scene)) {
            expect(made / ((to - from) * seconds), `${id} ${name}: times the made pace`).toBeGreaterThan(0.7);
            expect(made / ((to - from) * seconds)).toBeLessThan(1.5);
          }
        });
      }
    }
  });
});

describe('nobody walks through the rock', () => {
  // A column of the figure above what a low kerb or a tuft would reach; seats and perches apart.
  const column = (id: string, t: number) => {
    const p = at(id, t), h = FIGURE_HEIGHT * scaleOf(id), feet = poseHeight(p, ground), r = 0.13;
    return new THREE.Box3(new THREE.Vector3(p.x - r, feet + 0.22 * h, p.z - r), new THREE.Vector3(p.x + r, feet + 0.9 * h, p.z + r));
  };

  it('keeps every figure’s middle clear of the kit at every moment', () => {
    const hits = new Set<string>();
    for (const id of ['bilbo', ...DWARVES]) {
      for (const t of SAMPLES) {
        const p = at(id, t);
        if (!onTile(p) || p.action === 'sit') continue;
        if (id === 'bilbo' && near(p, STEP.x, STEP.z) < 0.75) continue;   // stepping up onto his own seat
        const box = column(id, t);
        for (const s of solids) if (box.intersectsBox(s.box) && box.intersectsTriangle(s.tri)) { hits.add(`${id} at ${t} (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`); break; }
      }
    }
    expect([...hits].slice(0, 12)).toEqual([]);
  });

  it('nor the thrush through it, flying in', () => {
    const hits = new Set<string>();
    let flown = 0;
    for (const t of SAMPLES) {
      const p = at('thrush', t);
      if (!onTile(p) || p.action !== 'fly') continue;
      flown += 1;
      const y = poseHeight(p, ground);
      const box = new THREE.Box3(new THREE.Vector3(p.x - 0.12, y + 0.02, p.z - 0.12), new THREE.Vector3(p.x + 0.12, y + 0.2, p.z + 0.12));
      for (const s of solids) if (box.intersectsBox(s.box) && box.intersectsTriangle(s.tri)) { hits.add(`at ${t} (${p.x.toFixed(2)}, ${y.toFixed(2)}, ${p.z.toFixed(2)})`); break; }
    }
    expect(flown, 'it was seen flying').toBeGreaterThan(10);
    expect([...hits].slice(0, 8)).toEqual([]);
  });

  it('and nobody through another, at twice the build’s count of moments', () => expectNoCrowding(scene, 8000, ground));
});

describe('the camera', () => {
  const shots: [string, number, string[]][] = [
    ['the file on the path', 0.02, ['thorin', 'bilbo']],
    ['the hollow found', passage('bay') + 0.1, ['bilbo', 'thorin', 'dwalin', 'gloin']],
    ['the strikers', passage('waiting') + 0.05, ['thorin', 'dwalin', 'gloin']],
    ['Bilbo on the step', passage('waiting') + 0.12, ['bilbo']],
    ['the thrush lands', passage('thrush') + 0.065, ['thrush']],
    ['the thrush at work', passage('thrush') + 0.11, ['thrush']],
    ['the keyhole', passage('keyhole') + 0.13, ['bilbo']],
    ['Bilbo calls', passage('door') + 0.003, ['bilbo']],
    ['the key turns', passage('door') + 0.075, ['thorin']],
    ['the door swings', 0.962, ['thorin', 'gloin', 'balin', 'oin', 'dori']],
    ['the door is open', 1, ['thorin', 'gloin', 'balin', 'oin', 'dori']],
  ];

  it.each(shots)('%s: in frame and whole on a phone', (_, t, ids) => {
    expectInFrame(scene, t, ids);
    expectOnPhone(scene, t, ids);
  });

  const width = (t: number) => framingWidth(framingAt(scene.camera, t)!, PHONE_ASPECT);
  it.each([
    ['the hollow', passage('bay') + 0.09, 5.6],
    ['the picks', passage('waiting') + 0.04, 4.6],
    ['Bilbo on the step', passage('waiting') + 0.12, 3],
    ['the thrush', passage('thrush') + 0.05, 2.4],
    ['the keyhole', passage('keyhole') + 0.04, 2.8],
    ['the key', passage('door') + 0.075, 3.6],
    ['the open door', 1, 3.6],
  ])('comes close on a phone for %s', (_, t, most) => {
    expect(width(t)).toBeLessThanOrEqual(most);
  });

  it('keeps the keyhole near the middle of a phone when it shows', () => {
    for (const t of [passage('keyhole') + 0.07, passage('keyhole') + 0.11]) {
      const shot = framingAt(scene.camera, t)!;
      // across the staged view, screen-right is (+x, -z) over the square root of two
      const across = (KEYHOLE.x - shot.x - (KEYHOLE.z - shot.z)) / Math.SQRT2;
      expect(Math.abs(across), `t ${t}`).toBeLessThanOrEqual(framingWidth(shot, PHONE_ASPECT) * 0.35);
    }
  });
});

describe('the dusk', () => {
  const rgb = (c: string) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const lin = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const lum = (c: number[]) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const onFigure = (l: typeof LIGHTS.night) => l.hemiIntensity * lum(rgb(l.sky)) + l.fillIntensity * lum(rgb(l.fill)) + 0.5 * l.sunIntensity * lum(rgb(l.sun));

  it('lights a figure enough to see at every moment', () => {
    const grade = gradeFor(scene.place);
    expect(grade, 'the mountain grade, not none').toEqual(gradeFor('erebor'));
    const dim = SAMPLES.map((t) => onFigure(graded(lightAt(scene.light, t), grade)));
    expect(Math.min(...dim)).toBeGreaterThanOrEqual(0.69);
  });
});

// Where in the scene a phrase is said: its place in the passage's words, over the passage's span.
// The recordings and the muted clock both stretch a passage's `t` over its words, so this holds on each.
describe('each thing happens as its words are said', () => {
  const said = (id: string, phrase: string) => {
    const i = scene.narration.findIndex((n) => n.id === id);
    const n = scene.narration[i]!, end = scene.narration[i + 1]?.t ?? 1;
    const at = n.text.en.indexOf(phrase);
    expect(at, `"${phrase}" is in the ${id} passage`).toBeGreaterThan(-1);
    return n.t + (at / n.text.en.length) * (end - n.t);
  };
  const thorin = (act: string) => () => during(passage('door'), 1).find((t) => action('thorin', t) === act)!;
  const onStone = (t: number) => near(at('thrush', t), STONE.x, STONE.z) < 0.1;

  it.each([
    ['the thrush landing', 'thrush', 'landed', () => SAMPLES.find((t) => onStone(t) && action('thrush', t) !== 'fly')!],
    ['the knocking', 'thrush', 'began knocking', () => SAMPLES.find((t) => action('thrush', t) === 'fight')!],
    ['the knocking heard', 'thrush', 'began knocking', () => cues('knock')[0]],
    ['the ray', 'keyhole', 'A single ray', () => when('burn-ray', 1)],
    ['the flake', 'keyhole', 'a flake of stone', () => when('sink-flake', 1)],
    ['Thorin running', 'door', 'who ran', thorin('run')],
    ['the key in the lock', 'door', 'It fitted', thorin('fight')],
    ['the push', 'door', 'pushed together', () => during(passage('door'), 1).find((t) => handsOnDoor(t).length >= 2)!],
    ['the door', 'door', 'a door swung', () => when('sink-door-shut', 1)],
  ])('%s: not ahead of its words, nor far behind', (_, id, phrase, seen) => {
    const late = seen() - said(id, phrase);
    expect(late).toBeGreaterThanOrEqual(-0.02);
    expect(late).toBeLessThanOrEqual(0.05);
  });
});

describe('read muted', () => {
  it('gives every passage time', () => expectReadable(scene));
});
