// "Inside Information" (#297), read as the site reads it: who is where at each passage (the scene's
// order, docs/ART.md "Lessons from the Unexpected Party"), that Bilbo slips on his ring and stays
// unseen, comes down the tunnel alone, stops and goes on, sees Smaug asleep, takes the great cup and
// carries it up, that Smaug wakes, breathes fire and flies out and comes back, that he only feigns
// sleep and speaks, turns to show the bare patch, and sends flame up the tunnel after Bilbo; that
// nothing passes through anything, that each thing is seen on a monitor and on a phone, that the
// figures are never too dark and that each thing comes on its words. Pure samplers on the real
// staging, the packed kit and the models.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { EventDetail, Track } from '../src/data/types.ts';
import { framingAt, framingWidth, HEADROOM, onScreen, PHONE_ASPECT, zoomForShot } from '../src/scene/framing.ts';
import { GRADES, graded } from '../src/scene/grade.ts';
import { heightField } from '../src/scene/ground.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { clipLayers, GAIT_PACE } from '../src/scene/modelClips.ts';
import { lightAt, LIGHTS } from '../src/scene/lighting.ts';
import { instantiate, parseModel, type Model, type ModelInstance } from '../src/scene/models.ts';
import { FIGURE_HEIGHT } from '../src/scene/seats.ts';
import { lyingMix } from '../src/scene/sleep.ts';
import { glintAt, headingAt, modelAt, onTile, poseHeight, samplePose, strideSeconds, unseenAt } from '../src/timeline.ts';
import { faces, loadCharacter, posedBy, vertices } from './helpers/model.ts';
import { clipAt, everyClock, expectInFrame, expectNoCrowding, expectOnPhone, expectReadable } from './helpers/scene.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'bilbo-meets-smaug') as EventDetail;
const scaleOf = (id: string) => built.index.characters.find((c) => c.id === id)!.scale ?? 1;

// The tile's own numbers (scripts/models/blender/erebor_hall.py, docs/MODELS.md).
const NEST = { x: -1.6, z: 0.2 };
const MOUTH = { x: 3.6, z: -3.6 };
const CUP = { x: 1.3, z: -1.7 };
const TUNNEL: [number, number][] = [[3.0, -3.0], [7.6, -7.6]];

const CUP_MODEL = 'data/models/characters/bilbo/bilbo-cup.glb';
const SAMPLES = Array.from({ length: 2001 }, (_, i) => i / 2000);
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const track = (id: string) => scene.tracks.find((t) => t.characterId === id) as Track;
const at = (id: string, t: number) => samplePose(track(id), t);
const action = (id: string, t: number) => at(id, t).action;
const wears = (id: string, t: number) => modelAt(track(id), t) ?? track(id).model;
const heading = (id: string, t: number) => headingAt(track(id), t, scene.durationSeconds);
const offLook = (id: string, t: number, x: number, z: number) => {
  const p = at(id, t);
  const d = Math.atan2(x - p.x, z - p.z) - heading(id, t);
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 180 / Math.PI;
};
const near = (p: { x: number; z: number }, x: number, z: number) => Math.hypot(p.x - x, p.z - z);
const inTunnel = (p: { x: number; z: number }) => {
  const [[ax, az], [bx, bz]] = TUNNEL;
  const k = Math.max(0, Math.min(1, ((p.x - ax) * (bx - ax) + (p.z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
  return k > 0.1 && Math.hypot(p.x - ax - k * (bx - ax), p.z - az - k * (bz - az)) < 1.3;
};
const during = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t < to);
const first = (pred: (t: number) => boolean) => SAMPLES.find(pred)!;
const sunk = (part: string, t: number) => kitAt(scene.kit, t).get(part) ?? 0;
const seconds = (s: number) => s / scene.durationSeconds;
const end = (id: string) => scene.narration[scene.narration.findIndex((n) => n.id === id) + 1]?.t ?? 1;

let tile: THREE.Group;
let ground: (x: number, z: number) => number;
/** Every face of the kit that stands above what is walked on, as triangles. */
let solids: { box: THREE.Box3; tri: THREE.Triangle; name: string }[];
const models = new Map<string, Model>();
/** The figure's model file at t: its usual model where it has no other. */
const fileOf = (id: string, t: number) => path.basename(wears(id, t) ?? `${id}.glb`, '.glb');

beforeAll(async () => {
  const bytes = fs.readFileSync(path.join(root, 'assets/kits/erebor/treasure-hall.glb'));
  tile = (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene as THREE.Group;
  tile.updateMatrixWorld(true);
  const g = heightField(tile.getObjectByName('terrain')!, tile.getObjectByName('walk')!);
  ground = (x, z) => g(x, z) ?? 0;
  solids = [];
  tile.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    for (let p: THREE.Object3D | null = o; p; p = p.parent) if (/^(terrain|walk|plinth|cover-|sink-|burn-)/.test(p.name)) return;
    const pos = o.geometry.getAttribute('position'), index = o.geometry.index!;
    for (let i = 0; i < index.count; i += 3) {
      const v = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, index.getX(i + k)).applyMatrix4(o.matrixWorld));
      solids.push({ tri: new THREE.Triangle(v[0], v[1], v[2]), box: new THREE.Box3().setFromPoints(v), name: o.name || o.parent!.name });
    }
  });
  for (const t of SAMPLES) {
    for (const id of ['bilbo', 'smaug']) {
      const file = fileOf(id, t);
      if (!models.has(file)) models.set(file, await loadCharacter(id, file));
    }
  }
});

// --- the meshes, as the site draws them -------------------------------------------------------------

interface Body { v: THREE.Vector3[]; bone: string[]; colour: string[]; f: [number, number, number][]; box: THREE.Box3 }
const poses = new Map<string, { p: THREE.Vector3; bone: string; colour: string }[]>();
const faceLists = new Map<string, [number, number, number][]>();
/** A figure's mesh at t on the tile, at phase `f` of its clip (the clip its action plays). */
function body(id: string, t: number, f: number, clip = action(id, t)): Body {
  const p = at(id, t), h = heading(id, t), drawn = FIGURE_HEIGHT * scaleOf(id);
  const feet = poseHeight(p, ground), file = fileOf(id, t);
  const has = models.get(file)!.clips.map((c) => c.name);
  const name = has.includes(clip) ? clip : 'idle';
  const key = `${file} ${name} ${f}`;
  if (!poses.has(key)) poses.set(key, posedBy(models.get(file)!, name, f).all.map((v) => ({ p: v.p.clone(), bone: v.bone, colour: `#${v.color.getHexString()}` })));
  if (!faceLists.has(file)) faceLists.set(file, faces(models.get(file)!));
  const c = Math.cos(h), s = Math.sin(h);
  const cached = poses.get(key)!;
  const v = cached.map(({ p: q }) => new THREE.Vector3(p.x + drawn * (q.x * c + q.z * s), feet + drawn * q.y, p.z + drawn * (q.z * c - q.x * s)));
  return { v, bone: cached.map((q) => q.bone), colour: cached.map((q) => q.colour), f: faceLists.get(file)!,
    box: new THREE.Box3().setFromPoints(v.filter((_, i) => !cached[i]!.bone.startsWith('flame'))) };
}

type Solid = { box: THREE.Box3; tri: THREE.Triangle };
/** The figure's triangles in `region`, its fire (which is no body) left out. */
const trisIn = (b: Body, region: THREE.Box3): Solid[] => b.f.flatMap(([i, j, k]) => {
  if (b.bone[i]!.startsWith('flame')) return [];
  const box = new THREE.Box3().setFromPoints([b.v[i], b.v[j], b.v[k]]);
  return box.intersectsBox(region) ? [{ box, tri: new THREE.Triangle(b.v[i], b.v[j], b.v[k]) }] : [];
});
const ray = new THREE.Ray(), hit = new THREE.Vector3();
const pierces = (edges: Solid[], into: Solid[]) => edges.some(({ box, tri }) => into.some((s) => box.intersectsBox(s.box) && [[tri.a, tri.b], [tri.b, tri.c], [tri.c, tri.a]].some(([a, b]) => {
  const length = a.distanceTo(b);
  ray.set(a, b.clone().sub(a).normalize());
  return ray.intersectTriangle(s.tri.a, s.tri.b, s.tri.c, false, hit) !== null && hit.distanceTo(a) <= length;
})));
const cross = (a: Solid[], b: Solid[]) => pierces(a, b) || pierces(b, a);

// The diorama looks from the south-east, about 35 degrees down (dioramaStage.ts).
const EL = (35 * Math.PI) / 180;
const TO_CAMERA = new THREE.Vector3(Math.cos(EL) / Math.SQRT2, Math.sin(EL), Math.cos(EL) / Math.SQRT2);

// --- the scene ----------------------------------------------------------------------------------------

describe('the cast', () => {
  it('is Bilbo and Smaug, the thrush and the dwarves off the tile', () => {
    expect(scene.tracks.map((t) => t.characterId).sort()).toEqual(['bilbo', 'smaug']);
  });
});

describe('the ring', () => {
  it('is slipped on as the words say, with its glint, and never comes off again', () => {
    expect(unseenAt(track('bilbo'), 0, scene.durationSeconds)).toBe(0);
    const on = first((t) => unseenAt(track('bilbo'), t, scene.durationSeconds) > 0.99);
    expect(on * scene.durationSeconds).toBeLessThan(5);
    expect(SAMPLES.some((t) => t < on && glintAt(track('bilbo'), t, scene.durationSeconds) > 0.5)).toBe(true);
    for (const t of during(on, 1)) expect(unseenAt(track('bilbo'), t, scene.durationSeconds), `at ${t}`).toBe(1);
  });
});

describe('down the tunnel', () => {
  it('has Smaug asleep from the start, facing the camera, until he wakes', () => {
    for (const t of during(0, passage('rage'))) {
      expect(action('smaug', t), `at ${t}`).toBe('sleep');
      expect(near(at('smaug', t), NEST.x, NEST.z), `at ${t}`).toBeLessThan(0.01);
    }
  });

  // Nobody turns over in their sleep (#463, review of PR 466): he lies with his head to the camera,
  // which looks from (+x, +z), and keeps it there until he wakes.
  it('does not turn while he sleeps', () => {
    for (const t of during(0, passage('rage'))) expect(Math.cos(heading('smaug', t) - Math.PI / 4), `at ${t}`).toBeGreaterThan(0.9);
    const lying = during(0, passage('rage')).map((t) => heading('smaug', t));
    expect(Math.max(...lying) - Math.min(...lying)).toBeLessThan(1e-6);
  });

  it('brings Bilbo alone down the tunnel toward the glow, stops him shaking, and sends him on', () => {
    for (const t of during(0, passage('courage'))) expect(inTunnel(at('bilbo', t)) || near(at('bilbo', t), MOUTH.x, MOUTH.z) < 0.8, `at ${t}`).toBe(true);
    const stopped = during(passage('courage'), passage('hoard')).filter((t) => !at('bilbo', t).moving);
    expect(stopped.length / 2000 * scene.durationSeconds, 'seconds he stands shaking').toBeGreaterThan(2);
    expect(during(passage('courage'), passage('hoard')).some((t) => at('bilbo', t).moving && action('bilbo', t) === 'walk'), 'and walks on').toBe(true);
    for (const t of during(0, passage('hoard') - 0.001).slice(1)) {
      // always nearer the hall, never back
      expect(near(at('bilbo', t), NEST.x, NEST.z), `at ${t}`).toBeLessThanOrEqual(near(at('bilbo', t - 0.0005), NEST.x, NEST.z) + 1e-6);
    }
  });
});

describe('the great cup', () => {
  const taken = () => first((t) => wears('bilbo', t) === CUP_MODEL);
  /** The cup between his hands, where it is on the tile. */
  const held = (t: number) => {
    const p = at('bilbo', t), turn = new THREE.Matrix4().makeRotationY(heading('bilbo', t));
    const to = new THREE.Vector3(p.x, poseHeight(p, ground), p.z);
    return vertices(drawnAt('bilbo', t).object).filter((v) => v.bone === 'prop').map((v) => v.p.applyMatrix4(turn).add(to));
  };
  const lying = () => {
    const out: THREE.Vector3[] = [];
    tile.getObjectByName('sink-cup')!.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const p = o.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
    });
    return out;
  };
  const size = (pts: THREE.Vector3[]) => new THREE.Box3().setFromPoints(pts).getSize(new THREE.Vector3());
  const middle = (pts: THREE.Vector3[]) => new THREE.Box3().setFromPoints(pts).getCenter(new THREE.Vector3());

  it('is taken in the hoard passage: he stoops to it, and it leaves the heap as it comes into his hands', () => {
    const t = taken();
    expect(t).toBeGreaterThan(passage('hoard'));
    expect(t).toBeLessThan(passage('rage'));
    expect(action('bilbo', t - 0.004), 'stooping').toBe('hide');
    expect(near(at('bilbo', t), CUP.x, CUP.z)).toBeLessThan(0.75);
    expect(offLook('bilbo', t, CUP.x, CUP.z)).toBeLessThan(25);
    for (const u of during(0, t - 0.001)) expect(sunk('sink-cup', u), `at ${u}`).toBe(0);
    for (const u of during(t + 0.001, 1)) expect(sunk('sink-cup', u), `at ${u}`).toBe(1);
  });

  it('is the same cup: about as big in his hands as it was on the gold, and where it lay', () => {
    const ratio = size(held(taken() + seconds(2))).y / size(lying()).y;
    expect(ratio).toBeGreaterThan(0.8);
    expect(ratio).toBeLessThan(1.2);
    expect(middle(held(taken())).distanceTo(middle(lying()))).toBeLessThan(0.3);
  });

  it('is held in both hands, his arms reaching its two handles', () => {
    const t = taken() + seconds(2);
    const inst = drawnAt('bilbo', t);
    const hand = (n: string) => inst.object.getObjectByName(n)!.getWorldPosition(new THREE.Vector3());
    const cup = vertices(inst.object).filter((v) => v.bone === 'prop').map((v) => v.p);
    for (const n of ['handL', 'handR']) expect(Math.min(...cup.map((p) => p.distanceTo(hand(n)))), n).toBeLessThan(0.1);
  });

  it('is carried up the tunnel, held until the dragon is up', () => {
    const t = passage('rage') + 0.02;
    expect(wears('bilbo', t)).toBe(CUP_MODEL);
    expect(inTunnel(at('bilbo', t))).toBe(true);
    for (const u of during(taken(), passage('rage') + 0.02)) expect(wears('bilbo', u), `at ${u}`).toBe(CUP_MODEL);
  });

  it('is gone when he comes down again, and changed for it where no one can see', () => {
    for (const t of during(passage('talk'), 1)) expect(wears('bilbo', t), `at ${t}`).not.toBe(CUP_MODEL);
    const left = first((t) => t > taken() && wears('bilbo', t) !== CUP_MODEL);
    // on neither a monitor (16:10) nor a phone
    for (const aspect of [1.6, PHONE_ASPECT]) {
      const shot = framingAt(scene.camera, left)!;
      expect(onScreen(shot, at('bilbo', left).x, at('bilbo', left).z, aspect, -0.5), `on a ${aspect} screen`).toBe(false);
    }
  });
});

// --- the models as the stage plays them ---------------------------------------------------------------

const instances = new Map<string, ModelInstance>();
const layers = (id: string, t: number) => {
  const height = FIGURE_HEIGHT * scaleOf(id);
  const strides = strideSeconds(track(id), t, scene.durationSeconds, (a) => (GAIT_PACE[a] ?? 0) * height);
  return clipLayers(lyingMix(track(id), t, scene.durationSeconds), scene.durationSeconds, t, strides);
};
/** The figure as it is drawn at t, at its own origin: the model it wears, its clips cross-faded. */
function drawnAt(id: string, t: number) {
  const file = fileOf(id, t);
  const key = `${id} ${file}`;
  if (!instances.has(key)) instances.set(key, instantiate(models.get(file)!, FIGURE_HEIGHT * scaleOf(id)));
  const inst = instances.get(key)!;
  inst.play(layers(id, t));
  inst.object.updateMatrixWorld(true);
  return inst;
}

describe('a model changes without a jump', () => {
  const swaps = () => scene.tracks.flatMap((k) => [k.becomes ?? []].flat().map((b) => [k.characterId, b.t] as const));

  it('has, in the model changed to, the clip of every action it is asked to play', () => {
    const missing = new Set<string>();
    for (const [id, swap] of swaps()) {
      for (let frame = 0; frame <= 10; frame++) {
        const t = swap + seconds(frame / 30);
        const has = models.get(fileOf(id, t))!.clips.map((c) => c.name);
        for (const l of layers(id, t)) if (l.w > 0 && !has.includes(l.action)) missing.add(`${fileOf(id, t)}: ${l.action}`);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it('moves no head or hips further in one frame than a cross-fade would', () => {
    const jumps: string[] = [];
    for (const [id, swap] of swaps()) {
      let before: THREE.Vector3[] | undefined;
      for (let frame = -10; frame <= 20; frame++) {
        const t = swap + seconds(frame / 30);
        const inst = drawnAt(id, t);
        const now = ['head', 'hips'].map((n) => inst.object.getObjectByName(n)!.getWorldPosition(new THREE.Vector3()));
        const far = before && Math.max(...now.map((p, i) => p.distanceTo(before![i]))) / (FIGURE_HEIGHT * scaleOf(id));
        if (far !== undefined && far > 0.12) jumps.push(`${id} at ${t.toFixed(4)}: ${far.toFixed(2)} of their height`);
        before = now;
      }
    }
    expect(jumps).toEqual([]);
  });
});

// --- the dragon -----------------------------------------------------------------------------------------

describe('Smaug wakes, storms out and comes back', () => {
  const wakes = () => first((t) => action('smaug', t) !== 'sleep');
  const takesOff = () => first((t) => action('smaug', t) === 'fly');
  const landed = () => first((t) => t > takesOff() + 0.05 && action('smaug', t) !== 'fly');

  it('wakes on his words, and looks at the place the cup was', () => {
    const t = wakes();
    expect(Math.abs(t - passage('rage'))).toBeLessThan(0.01);
    const looking = during(t, takesOff()).filter((u) => offLook('smaug', u, CUP.x, CUP.z) < 20);
    expect(looking.length / 2000 * scene.durationSeconds).toBeGreaterThan(1.5);
  });

  it('breathes fire, then spreads his wings and flies up and away from the tunnel', () => {
    expect(during(wakes(), takesOff()).some((t) => action('smaug', t) === 'fight')).toBe(true);
    const high = Math.max(...during(takesOff(), passage('talk')).map((t) => poseHeight(at('smaug', t), ground)));
    expect(high).toBeGreaterThan(3.5); // a keyframe's y goes to 4
    for (const t of during(takesOff(), passage('talk'))) expect(at('smaug', t).x, `at ${t}`).toBeLessThan(2);
  });

  it('leaves the tile only above the top of the screen, and comes back the same way', () => {
    const off = during(takesOff(), passage('talk')).filter((t) => !onTile(at('smaug', t)));
    expect(off.length, 'gone for a while').toBeGreaterThan(0);
    for (const t of during(takesOff(), passage('talk'))) {
      const next = t + 0.0005;
      if (onTile(at('smaug', t)) === onTile(at('smaug', next))) continue;
      const seen = onTile(at('smaug', t)) ? t : next;
      for (const aspect of [1.6, PHONE_ASPECT]) expect(topOfScreen(seen, aspect), `at ${seen} on ${aspect}`).toBe(true);
    }
  });

  it('is back on his gold, feigning sleep, as the talk begins, and speaks after', () => {
    expect(landed()).toBeLessThanOrEqual(passage('talk'));
    expect(action('smaug', passage('talk') + 0.005)).toBe('sleep');
    expect(near(at('smaug', passage('talk')), NEST.x, NEST.z)).toBeLessThan(0.01);
    expect(during(passage('talk'), passage('patch')).some((t) => action('smaug', t) === 'talk')).toBe(true);
    // from when the turn he speaks with is done: a figure takes 0.35 s to come round
    const speaks = first((t) => t > passage('talk') && action('smaug', t) === 'talk');
    for (const t of during(speaks + seconds(0.4), passage('patch'))) {
      const b = at('bilbo', t);
      if (action('smaug', t) === 'talk') expect(offLook('smaug', t, b.x, b.z), `facing Bilbo at ${t}`).toBeLessThan(35);
    }
  });
});

/** Everything of Smaug but his fire is above the top of the screen at t, on a window of `aspect`. */
function topOfScreen(t: number, aspect: number): boolean {
  const shot = framingAt(scene.camera, t)!;
  const halfUp = 9 / zoomForShot(shot, aspect);
  const b = body('smaug', t, 0, 'fly');
  return b.v.filter((_, i) => !b.bone[i]!.startsWith('flame'))
    .every((p) => (-(p.x - shot.x + (p.z - shot.z)) / Math.sqrt(6) + p.y * Math.sqrt(2 / 3)) > halfUp);
}

describe('the bare patch', () => {
  const BARE = '#7d5a50';
  /** The share of the bare patch's faces that the camera sees, past Smaug himself and the kit. */
  function shown(t: number, f: number): number {
    const b = body('smaug', t, f);
    const tris = b.f.map(([i, j, k]) => new THREE.Triangle(b.v[i], b.v[j], b.v[k]));
    const bare = b.f.map((face, i) => [face, i] as const).filter(([face]) => b.colour[face[0]] === BARE);
    expect(bare.length).toBeGreaterThan(0);
    const kit = new THREE.Raycaster();
    let seen = 0;
    for (const [, i] of bare) {
      const c = tris[i]!.getMidpoint(new THREE.Vector3());
      if (tris[i]!.getNormal(new THREE.Vector3()).dot(TO_CAMERA) <= 0) continue;
      ray.set(c.clone().addScaledVector(TO_CAMERA, 0.02), TO_CAMERA);
      if (tris.some((o, j) => j !== i && ray.intersectTriangle(o.a, o.b, o.c, false, hit))) continue;
      kit.set(ray.origin, TO_CAMERA);
      if (solids.some((s) => ray.intersectTriangle(s.tri.a, s.tri.b, s.tri.c, false, hit))) continue;
      seen++;
    }
    return seen / bare.length;
  }
  const t = () => passage('patch') + (end('patch') - passage('patch')) * 0.7;

  it('is turned to the camera and seen, in his talking pose, while Bilbo sees it', () => {
    expect(action('smaug', t())).toBe('talk');
    for (const f of [0, 0.25, 0.5, 0.75]) expect(shown(t(), f), `phase ${f}`).toBeGreaterThan(0.85);
  });

  it('is shown by a turn: he was not showing it as he talked before', () => {
    expect(shown(passage('patch') - 0.005, 0.25)).toBeLessThan(0.5);
  });

  it('has Bilbo standing, looking at it', () => {
    const b = at('bilbo', t());
    expect(b.moving).toBe(false);
    const p = body('smaug', t(), 0.25);
    const bare = p.v.filter((_, i) => p.colour[i] === BARE);
    const c = bare.reduce((s, v) => s.add(v), new THREE.Vector3()).divideScalar(bare.length);
    expect(offLook('bilbo', t(), c.x, c.z)).toBeLessThan(30);
  });

  it('is in the middle of a close shot, on a monitor and on a phone', () => {
    const shot = framingAt(scene.camera, t())!;
    const p = body('smaug', t(), 0.25);
    const bare = p.v.filter((_, i) => p.colour[i] === BARE);
    const c = bare.reduce((s, v) => s.add(v), new THREE.Vector3()).divideScalar(bare.length);
    for (const aspect of [1.6, PHONE_ASPECT]) {
      const zoom = zoomForShot(shot, aspect);
      const u = (c.x - shot.x - (c.z - shot.z)) / Math.SQRT2, v = -(c.x - shot.x + c.z - shot.z) / Math.sqrt(6) + c.y * Math.sqrt(2 / 3);
      expect(Math.abs(u), `across on ${aspect}`).toBeLessThan((9 * aspect) / zoom * 0.7);
      expect(v / (9 / zoom), `up on ${aspect}`).toBeGreaterThan(-0.45);
      expect(v / (9 / zoom), `up on ${aspect}`).toBeLessThan(0.7);
    }
    expect(framingWidth(shot, PHONE_ASPECT)).toBeLessThanOrEqual(4.5);
  });
});

describe('the flight up the tunnel', () => {
  const thrush = () => passage('thrush');

  it('has Bilbo run off up the tunnel on his words', () => {
    const t0 = first((t) => t >= thrush() - 0.02 && action('bilbo', t) === 'run');
    expect(t0).toBeLessThan(thrush() + 0.02);
    const away = first((t) => t > t0 && inTunnel(at('bilbo', t)));
    expect(away).toBeLessThan(thrush() + 0.06);
    expect(near(at('bilbo', 1), MOUTH.x, MOUTH.z)).toBeGreaterThan(3);
    expect(inTunnel(at('bilbo', 1))).toBe(true);
  });

  /** The flames' points on the tile at t, on a clock of `seconds`. */
  const flames = (t: number, seconds = scene.durationSeconds) => {
    const clip = models.get(fileOf('smaug', t))!.clips.find((c) => c.name === 'fight')!;
    const b = body('smaug', t, clipAt(track('smaug'), t, seconds, clip.duration)!.phase, 'fight');
    return b.v.filter((_, i) => b.bone[i]!.startsWith('flame'));
  };

  it('has Smaug send flame after him: toward the tunnel, licking at his heels, never over him', () => {
    const fire = during(thrush(), 1).filter((t) => action('smaug', t) === 'fight');
    expect(fire.length).toBeGreaterThan(0);
    let licked = 0;
    for (const t of fire) {
      const s = at('smaug', t), b = at('bilbo', t);
      expect(offLook('smaug', t, b.x, b.z), `facing him at ${t}`).toBeLessThan(30);
      const f = flames(t);
      const reach = Math.max(0, ...f.map((p) => Math.hypot(p.x - s.x, p.z - s.z)));
      const gap = Math.min(...f.map((p) => Math.hypot(p.x - b.x, p.z - b.z)));
      expect(reach, `short of him at ${t}`).toBeLessThan(Math.hypot(b.x - s.x, b.z - s.z));
      if (gap < 1.3) licked++;
    }
    expect(licked / 2000 * scene.durationSeconds, 'seconds at his heels').toBeGreaterThan(0.8);
  });

  // A burst is tuned to the words and its whoosh, so it is done `once` (#458) and falls at the same `t`
  // on every clock, not where a loop on the recording's length happens to be.
  it('breathes each burst at the same moment on every clock the scene can have', () => {
    const size = (t: number, seconds: number) => {
      const box = new THREE.Box3().setFromPoints(flames(t, seconds));
      return box.getSize(new THREE.Vector3()).length();
    };
    const full = Math.max(...everyClock(scene).map(([, s]) => size(0.452, s)), size(0.885, scene.durationSeconds));
    // Every burst is heard as it comes out: one in the hall, two up the tunnel.
    const whooshes = scene.sound!.filter((c) => c.cue === 'whoosh').map((c) => c.t);
    expect(whooshes.filter((t) => t < thrush()).length, 'in the hall').toBe(1);
    expect(whooshes.filter((t) => t > thrush()).length, 'after Bilbo').toBe(2);
    for (const [name, seconds] of everyClock(scene)) {
      // out in full: in the hall as he rages, and twice up the tunnel after Bilbo
      for (const t of [0.451, 0.455, 0.885, 0.916]) expect(size(t, seconds), `${name}: fire at ${t}`).toBeGreaterThan(0.85 * full);
      // and not before each burst, nor between the two
      for (const t of [0.4435, 0.8705, 0.901]) expect(size(t, seconds), `${name}: no fire at ${t}`).toBeLessThan(0.1 * full);
      for (const t of whooshes) {
        expect(action('smaug', t), `${name}: Smaug is breathing at the whoosh ${t}`).toBe('fight');
        const out = size(t, seconds);
        expect(out, `${name}: the fire is coming out at the whoosh ${t}`).toBeGreaterThan(0.02 * full);
        expect(out, `${name}: not yet full at ${t}`).toBeLessThan(0.6 * full);
      }
    }
  });
});

describe('nothing passes through anything', () => {
  it('has Bilbo’s mesh never through Smaug’s', async () => {
    const hits: string[] = [];
    for (let n = 0; n <= 1000 && hits.length < 8; n++) {
      if (n % 20 === 0) await new Promise((r) => setImmediate(r));
      const t = n / 1000;
      const a = at('bilbo', t), s = at('smaug', t);
      if (near(a, s.x, s.z) > 6 || !onTile(s)) continue;
      const touching = [0, 0.25, 0.5, 0.75].some((f) => {
        const x = body('bilbo', t, f), y = body('smaug', t, f);
        const region = x.box.clone().intersect(y.box);
        return !region.isEmpty() && cross(trisIn(x, region), trisIn(y, region));
      });
      if (touching) hits.push(`at ${t} (${near(a, s.x, s.z).toFixed(2)} apart)`);
    }
    expect(hits).toEqual([]);
  }, 240_000);

  it('keeps Smaug’s body out of the walls, the pillars and the arms of the kit', async () => {
    const hits = new Map<string, number>();
    for (let n = 0; n <= 500; n++) {
      if (n % 20 === 0) await new Promise((r) => setImmediate(r));
      const t = n / 500;
      if (!onTile(at('smaug', t))) continue;
      const b = body('smaug', t, (n % 4) / 4);
      const tris = trisIn(b, b.box);
      for (const s of solids) {
        if (!b.box.intersectsBox(s.box)) continue;
        // coins, cups and jewels underfoot: he lies on the hoard
        if (s.box.max.y < ground(s.box.getCenter(hit).x, s.box.getCenter(hit).z) + 0.4) continue;
        if (cross(tris, [s])) { const where = `${s.name} at ${s.box.getCenter(new THREE.Vector3()).toArray().map((v) => v.toFixed(1))}`; if (!hits.has(where)) hits.set(where, t); }
      }
    }
    expect([...hits].map(([where, t]) => `${where} from ${t}`)).toEqual([]);
  }, 240_000);

  it('keeps his body out of the rock and the gold', async () => {
    const sunken: string[] = [];
    for (let n = 0; n <= 500; n++) {
      const t = n / 500;
      if (!onTile(at('smaug', t))) continue;
      const b = body('smaug', t, (n % 4) / 4);
      const deep = b.v.filter((p, i) => !b.bone[i]!.startsWith('flame') && Math.abs(p.x) < 7 && Math.abs(p.z) < 7 && ground(p.x, p.z) - p.y > 0.3);
      if (deep.length) sunken.push(`${t}: ${deep.length} points, e.g. ${deep[0]!.toArray().map((v) => v.toFixed(1))}`);
    }
    expect(sunken.slice(0, 8)).toEqual([]);
  });

  const column = (id: string, t: number) => {
    const p = at(id, t), h = FIGURE_HEIGHT * scaleOf(id), feet = poseHeight(p, ground), r = 0.13;
    return new THREE.Box3(new THREE.Vector3(p.x - r, feet + 0.22 * h, p.z - r), new THREE.Vector3(p.x + r, feet + 0.9 * h, p.z + r));
  };

  it('keeps Bilbo clear of the kit, on the tile and out of the rock', () => {
    const hits = new Map<string, number>();
    for (const t of SAMPLES) {
      const p = at('bilbo', t);
      expect(onTile(p) && Math.abs(p.x) <= 6.95 && Math.abs(p.z) <= 6.95, `at ${t}`).toBe(true);
      expect(ground(p.x, p.z), `at ${t}`).toBeLessThan(2);
      const box = column('bilbo', t);
      for (const s of solids) if (box.intersectsBox(s.box) && box.intersectsTriangle(s.tri)) { const where = `${s.name} (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`; if (!hits.has(where)) hits.set(where, t); break; }
    }
    expect([...hits].map(([where, t]) => `${where} from ${t}`)).toEqual([]);
  });

  it('and nobody through another, at twice the build’s count of moments', () => expectNoCrowding(scene, 8000, ground));
});

describe('the camera', () => {
  const shots: [string, number, string[]][] = [
    ['the opening', 0, ['bilbo', 'smaug']],
    ['the tunnel', 0.07, ['bilbo']],
    ['his knees shake', passage('courage') + 0.03, ['bilbo']],
    ['the sight of him', passage('hoard') + 0.03, ['bilbo', 'smaug']],
    ['the cup', passage('hoard') + 0.08, ['bilbo']],
    ['the dragon wakes', passage('rage') + 0.01, ['smaug']],
    ['the talk', passage('talk') + 0.1, ['bilbo', 'smaug']],
    ['the patch', passage('patch') + 0.09, ['bilbo']],
    ['flame at his heels', passage('thrush') + 0.025, ['bilbo']],
    ['the end', 1, ['bilbo']],
  ];

  it.each(shots)('%s: in frame and whole on a phone', (_, t, ids) => {
    expectInFrame(scene, t, ids);
    expectOnPhone(scene, t, ids);
  });

  it.each([
    ['tunnel', ['bilbo']],
    ['courage', ['bilbo']],
    ['hoard', ['bilbo', 'smaug']],
    ['rage', ['smaug']],
    ['talk', ['bilbo', 'smaug']],
    ['patch', ['bilbo', 'smaug']],
    ['thrush', ['bilbo', 'smaug']],
  ])('has whoever the %s passage names on screen as it begins', (id, ids) => {
    expectInFrame(scene, passage(id), ids);
    expectOnPhone(scene, passage(id), ids);
  });

  const width = (t: number) => framingWidth(framingAt(scene.camera, t)!, PHONE_ASPECT);
  it.each([
    ['the tunnel', 0.07, 4],
    ['his knees', passage('courage') + 0.03, 3],
    ['the cup', passage('hoard') + 0.08, 3],
    ['the end', 1, 3.5],
  ])('comes close on a phone for %s', (_, t, most) => {
    expect(width(t)).toBeLessThanOrEqual(most);
  });

  it('keeps Smaug’s head on the screen while he speaks', () => {
    for (const t of during(passage('talk') + 0.05, passage('patch'))) {
      if (action('smaug', t) !== 'talk') continue;
      const b = body('smaug', t, 0);
      const head = b.v.filter((_, i) => b.bone[i] === 'head');
      const c = head.reduce((s, v) => s.add(v), new THREE.Vector3()).divideScalar(head.length);
      const shot = framingAt(scene.camera, t)!;
      for (const aspect of [1.6, PHONE_ASPECT]) {
        const zoom = zoomForShot(shot, aspect);
        const u = (c.x - shot.x - (c.z - shot.z)) / Math.SQRT2, v = -(c.x - shot.x + c.z - shot.z) / Math.sqrt(6) + c.y * Math.sqrt(2 / 3);
        expect(Math.abs(u), `across on ${aspect} at ${t}`).toBeLessThan((9 * aspect) / zoom);
        expect(Math.abs(v), `up on ${aspect} at ${t}`).toBeLessThan(9 / zoom - 0.05 * HEADROOM);
      }
    }
  });
});

describe('the dark', () => {
  const rgb = (c: string) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const lin = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const lum = (c: number[]) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const onFigure = (l: typeof LIGHTS.night) => l.hemiIntensity * lum(rgb(l.sky)) + l.fillIntensity * lum(rgb(l.fill)) + 0.5 * l.sunIntensity * lum(rgb(l.sun));

  it('lights an unseen Bilbo and the dragon well enough to see at every moment', () => {
    expect(scene.grade).toBe('cave');
    const dim = SAMPLES.map((t) => onFigure(graded(lightAt(scene.light, t), GRADES.cave)));
    // twice the underground's floor for firelight (#420): he is drawn at a third of his strength
    expect(Math.min(...dim)).toBeGreaterThanOrEqual(1);
  });

  it('stays warm and red, the glow of the dragon', () => {
    for (const t of SAMPLES) {
      const fill = lightAt(scene.light, t).fill;
      expect(parseInt(fill.slice(1, 3), 16), `at ${t}`).toBeGreaterThan(parseInt(fill.slice(5, 7), 16));
    }
  });
});

// What is behind an unseen figure: he is drawn faint (#251), so only dark floor and shadow behind him
// give him away. A ray runs on from each of his points, away from the camera, to the first thing
// drawn there: the kit, or Smaug. Its own colour is what he is seen against (the light falls on both).
describe('against the dark', () => {
  const linear = (hex: string) => new THREE.Color(hex);
  const luminance = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  /** The kit as it is drawn at t: lids lifted off, sunk parts gone, fires apart. */
  function drawnKit(t: number): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    tile.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      for (let p: THREE.Object3D | null = o; p; p = p.parent) {
        if (/^(cover-|burn-)/.test(p.name)) return;
        if (p.name.startsWith('sink-') && sunk(p.name, t) >= 1) return;
      }
      out.push(o);
    });
    return out;
  }
  const caster = new THREE.Raycaster();
  /** The mean brightness of what lies behind `points` at t, and the share of them with bright gold behind. */
  function behind(points: THREE.Vector3[], t: number): { mean: number; bright: number } {
    const meshes = drawnKit(t);
    const s = body('smaug', t, 0);
    const dragon = onTile(at('smaug', t)) ? trisIn(s, s.box) : [];
    const colourOf = new Map(dragon.map((d) => [d.tri, luminance(linear(s.colour[s.v.indexOf(d.tri.a)]!))]));
    const away = TO_CAMERA.clone().negate();
    let sum = 0, bright = 0;
    for (const p of points) {
      caster.set(p.clone().addScaledVector(away, 0.02), away);
      const wall = caster.intersectObjects(meshes, false)[0];
      let lum = 0.01, far = wall?.distance ?? Infinity;
      if (wall) {
        const mesh = wall.object as THREE.Mesh, m = mesh.material as THREE.MeshStandardMaterial;
        const c = m.color.clone(), corner = mesh.geometry.getAttribute('color');
        if (corner) c.multiply(new THREE.Color(corner.getX(wall.face!.a), corner.getY(wall.face!.a), corner.getZ(wall.face!.a)));
        lum = luminance(c);
      }
      for (const d of dragon) {
        if (!caster.ray.intersectTriangle(d.tri.a, d.tri.b, d.tri.c, false, hit)) continue;
        const distance = hit.distanceTo(caster.ray.origin);
        if (distance < far) { far = distance; lum = colourOf.get(d.tri)!; }
      }
      sum += lum;
      if (lum > 0.2) bright++;
    }
    return { mean: sum / points.length, bright: bright / points.length };
  }
  const every = (from: number, to: number, step: number) => Array.from({ length: Math.ceil((to - from) / step) }, (_, i) => from + i * step);
  /** The moments at which what is behind those points of him is too bright to make him out. */
  async function dim(points: (b: Body) => THREE.Vector3[], moments: number[]): Promise<string[]> {
    const seen = new Map<string, ReturnType<typeof behind>>();
    const out: string[] = [];
    for (const t of moments) {
      // a figure that stands still has the same thing behind it: look again only when something moved
      const key = JSON.stringify([...['bilbo', 'smaug'].map((id) => [fileOf(id, t), action(id, t), at(id, t).x, at(id, t).z, heading(id, t)]), ['sink-cup', 'sink-smoke'].map((p) => sunk(p, t))]);
      if (!seen.has(key)) {
        await new Promise((r) => setImmediate(r));
        seen.set(key, behind(points(body('bilbo', t, 0)), t));
      }
      const { mean, bright } = seen.get(key)!;
      if (mean > 0.14 || bright > 0.2) out.push(`${t.toFixed(3)}: ${mean.toFixed(3)} behind, ${(bright * 100).toFixed(0)}% bright`);
    }
    return out;
  }
  const whole = (b: Body) => b.v.filter((_, i) => i % 9 === 0);
  const cup = (b: Body) => b.v.filter((_, i) => b.bone[i] === 'prop');
  // he may rise from the heap with it; a second later he is off the gold
  const cupBeat = () => every(first((t) => wears('bilbo', t) === CUP_MODEL) + seconds(1), passage('rage'), 0.004);

  it('has dark floor behind the cup in his hands, from a moment after he takes it', async () => {
    expect(await dim(cup, cupBeat())).toEqual([]);
  }, 120_000);

  it('and behind him as he holds it', async () => {
    expect(await dim(whole, cupBeat())).toEqual([]);
  }, 120_000);

  it('and behind him all through the bare patch, on his way to it and as he looks', async () => {
    expect(await dim(whole, every(passage('patch'), passage('thrush'), 0.004))).toEqual([]);
  }, 120_000);
});

// Where in the scene a phrase is said: its place in the passage's words, over the passage's span.
describe('each thing happens as its words are said', () => {
  const said = (id: string, phrase: string) => {
    const n = scene.narration.find((p) => p.id === id)!;
    const atChar = n.text.en.indexOf(phrase);
    expect(atChar, `"${phrase}" is in the ${id} passage`).toBeGreaterThan(-1);
    return n.t + (atChar / n.text.en.length) * (end(id) - n.t);
  };

  it.each([
    ['the ring', 'tunnel', 'slipped on his ring', () => first((t) => unseenAt(track('bilbo'), t, scene.durationSeconds) > 0)],
    ['the stopping', 'courage', 'nearly turned back', () => first((t) => t >= passage('courage') && !at('bilbo', t).moving)],
    ['the walking on', 'courage', 'made himself keep walking', () => first((t) => t > passage('courage') + 0.02 && at('bilbo', t).moving)],
    ['the cup', 'hoard', 'took one great cup', () => first((t) => wears('bilbo', t) === CUP_MODEL)],
    ['creeping back', 'hoard', 'crept back', () => first((t) => t > passage('hoard') && wears('bilbo', t) === CUP_MODEL && action('bilbo', t) === 'walk' && near(at('bilbo', t), MOUTH.x, MOUTH.z) < 1)],
    ['the waking', 'rage', 'Smaug woke', () => first((t) => action('smaug', t) !== 'sleep')],
    ['the bursting out', 'rage', 'burst out', () => first((t) => action('smaug', t) === 'fly')],
    ['going down again', 'talk', 'went down again', () => first((t) => t > passage('talk') && action('bilbo', t) === 'walk')],
    ['the voice', 'talk', 'spoke to him', () => first((t) => t > passage('talk') && action('smaug', t) === 'talk')],
    ['the riddles', 'talk', 'riddles and flattery', () => first((t) => t > passage('talk') && action('bilbo', t) === 'talk')],
    ['the turning', 'patch', 'rolled over', () => first((t) => t > passage('patch') && offLook('smaug', t, -1.0, 3.6) < 60)],
    ['the running', 'thrush', 'fled', () => first((t) => t >= passage('thrush') - 0.03 && action('bilbo', t) === 'run')],
    ['the flames', 'thrush', 'flames licking', () => first((t) => t >= passage('thrush') && action('smaug', t) === 'fight')],
  ])('%s: not ahead of its words, nor far behind', (_, id, phrase, seen) => {
    const late = seen() - said(id, phrase);
    expect(late).toBeGreaterThanOrEqual(-0.03);
    expect(late).toBeLessThanOrEqual(0.05);
  });
});

describe('read muted', () => {
  it('gives every passage time', () => expectReadable(scene));
});
