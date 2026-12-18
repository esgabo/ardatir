// "Not at Home" (#298), read as the site reads it: who is where at each passage (the scene's order,
// docs/ART.md "Lessons from the Unexpected Party"), that the company crouches shut in the tunnel, that
// Bilbo goes down first into the dark hall, climbs the heap, lifts the Arkenstone and pockets it, that
// the dwarves come down after him with torches, crouch in the gold and arm themselves, that Thorin takes
// the mail off its stake and puts it on Bilbo, and that he leads them up the stair into the daylight;
// that whatever is taken is taken by someone who is there, that nobody walks through anybody, a lamp of
// the hoard or a wall, that each passage's figures are in frame on a monitor and on a phone, that the
// figures are never too dark to see, and that each thing comes on its words. Pure samplers on the real
// staging, the packed kit and the models.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { EventDetail, Track } from '../src/data/types.ts';
import { framingAt, framingWidth, PHONE_ASPECT } from '../src/scene/framing.ts';
import { GRADES, graded } from '../src/scene/grade.ts';
import { heightField } from '../src/scene/ground.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { clipLayers, GAIT_PACE } from '../src/scene/modelClips.ts';
import { lightAt, LIGHTS } from '../src/scene/lighting.ts';
import { instantiate, parseModel, type Model, type ModelInstance } from '../src/scene/models.ts';
import { FIGURE_HEIGHT } from '../src/scene/seats.ts';
import { loadSet } from '../src/scene/sets.ts';
import { lyingMix } from '../src/scene/sleep.ts';
import { headingAt, modelAt, onTile, poseHeight, samplePose, strideSeconds } from '../src/timeline.ts';
import { faces, loadCharacter, posedBy, vertices } from './helpers/model.ts';
import { expectInFrame, expectNoCrowding, expectOnPhone, expectReadable } from './helpers/scene.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));
// The set is loaded from the packed kit on disk, not fetched.
vi.mock('../src/scene/models', async (original) => {
  const real = await original<typeof import('../src/scene/models')>();
  return {
    ...real,
    loadModel: () => {
      const b = fs.readFileSync(path.join(import.meta.dirname, '../assets/kits/erebor/treasure-hall.glb'));
      return real.parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
    },
  };
});

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'not-at-home') as EventDetail;
const scaleOf = (id: string) => built.index.characters.find((c) => c.id === id)!.scale ?? 1;

// The tile's own numbers (scripts/models/blender/erebor_hall.py, docs/MODELS.md).
const STONE = { x: 1.0, z: 3.2, top: 1.0 };
const STAKE = { x: -0.55, z: 2.95 };
const STAIR = { foot: -4.4, head: -6.9, z: 4.6 };
const BRACKETS: [number, number][] = [[-2.3, -5.0], [0.9, -5.0], [-5.2, -2.6], [-5.2, 1.0]];
const TUNNEL: [number, number][] = [[3.0, -3.0], [7.6, -7.6]];
const DWARVES = ['thorin', 'balin', 'dwalin', 'fili', 'kili', 'dori', 'nori', 'ori', 'oin', 'gloin', 'bifur', 'bofur', 'bombur'];
const COMPANY = ['bilbo', ...DWARVES];
const TORCHES = ['balin', 'oin'];
const ARMED = ['dwalin', 'gloin'];

const variant = (id: string, what: string) => `data/models/characters/${id}/${id}-${what}.glb`;
const STONE_MODEL = variant('bilbo', 'stone');
const MITHRIL_MODEL = variant('bilbo', 'mithril');
const MAIL_MODEL = variant('thorin', 'mail');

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
const inTunnel = (p: { x: number; z: number }) => {
  const [[ax, az], [bx, bz]] = TUNNEL;
  const k = Math.max(0, Math.min(1, ((p.x - ax) * (bx - ax) + (p.z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
  return k > 0.1 && Math.hypot(p.x - ax - k * (bx - ax), p.z - az - k * (bz - az)) < 1.3;
};
const during = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t < to);
const sunk = (part: string, t: number) => kitAt(scene.kit, t).get(part) ?? 0;
/** The first sample at which a kit part has reached `amount`. */
const when = (part: string, amount: number) => SAMPLES.find((t) => t > 0 && sunk(part, t) === amount)!;
const first = (pred: (t: number) => boolean) => SAMPLES.find(pred)!;
const cues = (cue: string) => (scene.sound ?? []).filter((s) => s.cue === cue).map((s) => s.t);

let tile: THREE.Group;
let ground: (x: number, z: number) => number;
/** Every face of the kit that stands above what is walked on, as triangles. */
let solids: { box: THREE.Box3; tri: THREE.Triangle; name: string }[];
const models = new Map<string, Model>();

beforeAll(async () => {
  const bytes = fs.readFileSync(path.join(root, 'assets/kits/erebor/treasure-hall.glb'));
  tile = (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene as THREE.Group;
  tile.updateMatrixWorld(true);
  const g = heightField(tile.getObjectByName('terrain')!, tile.getObjectByName('walk')!);
  ground = (x, z) => g(x, z) ?? 0;
  solids = [];
  tile.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    // Not the ground, the lid, the parts that come and go, nor coins and jewels underfoot.
    for (let p: THREE.Object3D | null = o; p; p = p.parent) if (/^(terrain|walk|plinth|cover-|sink-|burn-)/.test(p.name)) return;
    const pos = o.geometry.getAttribute('position'), index = o.geometry.index!;
    for (let i = 0; i < index.count; i += 3) {
      const v = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, index.getX(i + k)).applyMatrix4(o.matrixWorld));
      solids.push({ tri: new THREE.Triangle(v[0], v[1], v[2]), box: new THREE.Box3().setFromPoints(v), name: o.name || o.parent!.name });
    }
  });
  for (const t of SAMPLES) {
    for (const id of COMPANY) {
      const file = fileOf(id, t);
      if (!models.has(file)) models.set(file, await loadCharacter(id, file));
    }
  }
});

/** Which .glb a figure wears at t: its usual model where it has no other. */
const fileOf = (id: string, t: number) => path.basename(wears(id, t) ?? `${id}.glb`, '.glb');

// --- the meshes, as the site draws them -------------------------------------------------------------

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
const pierces = (edges: Solid[], into: Solid[]) => edges.some(({ box, tri }) => into.some((s) => box.intersectsBox(s.box) && [[tri.a, tri.b], [tri.b, tri.c], [tri.c, tri.a]].some(([a, b]) => {
  const length = a.distanceTo(b);
  ray.set(a, b.clone().sub(a).normalize());
  return ray.intersectTriangle(s.tri.a, s.tri.b, s.tri.c, false, hit) !== null && hit.distanceTo(a) <= length;
})));
const cross = (a: Solid[], b: Solid[]) => pierces(a, b) || pierces(b, a);

// --- the scene ----------------------------------------------------------------------------------------

describe('the cast', () => {
  it('is Bilbo and the thirteen dwarves', () => {
    expect(scene.tracks.map((t) => t.characterId).sort()).toEqual([...COMPANY].sort());
  });
});

describe('shut in', () => {
  it('has the whole company crouched in the tunnel, in the dark, until the silence', () => {
    for (const t of during(0, passage('silence'))) {
      for (const id of COMPANY) {
        expect(inTunnel(at(id, t)), `${id} at ${t}`).toBe(true);
        expect(action(id, t), `${id} at ${t}`).toBe('hide');
      }
    }
  });
});

describe('the dragon is not at home', () => {
  const sets_off = () => first((t) => action('bilbo', t) === 'walk');

  it('has Bilbo alone go down first, once the words say there is no way out but down', () => {
    expect(sets_off()).toBeGreaterThan(passage('silence'));
    for (const t of during(passage('silence'), passage('hoard'))) {
      for (const id of DWARVES.filter((d) => at(d, t).moving)) expect(t, `${id} at ${t}`).toBeGreaterThan(when('sink-arkenstone', 1));
    }
  });

  it('keeps the dwarves waiting in the tunnel till he has what is in his pocket', () => {
    for (const t of during(passage('silence'), when('sink-arkenstone', 1))) {
      for (const id of DWARVES) expect(inTunnel(at(id, t)), `${id} at ${t}`).toBe(true);
    }
  });

  it('brings him into the hall before the next passage', () => {
    const p = at('bilbo', passage('stone'));
    expect(inTunnel(p)).toBe(false);
    expect(near(p, STONE.x, STONE.z), 'at the foot of the heap, coming up').toBeLessThan(1.6);
  });
});

describe('the Arkenstone', () => {
  const taken = () => first((t) => wears('bilbo', t) === STONE_MODEL);
  const pocketed = () => first((t) => t > taken() && wears('bilbo', t) !== STONE_MODEL);

  it('has him climb the heap and stand facing the stone before he touches it', () => {
    const t = passage('stone') + 0.03;
    expect(ground(at('bilbo', t).x, at('bilbo', t).z)).toBeGreaterThan(0.75);
    expect(near(at('bilbo', t), STONE.x, STONE.z)).toBeLessThan(0.5);
    expect(offLook('bilbo', t, STONE.x, STONE.z)).toBeLessThan(25);
  });

  it('is taken by him on screen: he stoops to it, and it goes as it comes into his hands', () => {
    const t = taken();
    expect(t).toBeGreaterThan(passage('stone'));
    expect(action('bilbo', t - 0.004), 'stooping').toBe('hide');
    expect(near(at('bilbo', t), STONE.x, STONE.z)).toBeLessThan(0.5);
    expect(when('sink-arkenstone', 1)).toBeCloseTo(t, 2);
    for (const u of during(0, t - 0.001)) expect(sunk('sink-arkenstone', u), `at ${u}`).toBe(0);
  });

  it('is held up to be seen for a couple of seconds, then pocketed within the passage, and never back', () => {
    expect((pocketed() - taken()) * scene.durationSeconds, 'seconds in his hands').toBeGreaterThan(2);
    expect(pocketed()).toBeLessThan(passage('hoard'));
    for (const t of during(pocketed(), 1)) {
      expect(sunk('sink-arkenstone', t)).toBe(1);
      expect(wears('bilbo', t)).not.toBe(STONE_MODEL);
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
/** A time in seconds, as a step of t. */
const seconds = (s: number) => s / scene.durationSeconds;
/** Every moment a figure changes the model it wears. */
const swaps = () => scene.tracks.flatMap((k) => [k.becomes ?? []].flat().map((b) => [k.characterId, b.t] as const));

describe('a model changes without a jump', () => {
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
});

describe('the Arkenstone passes from the heap to his hands', () => {
  const taken = () => first((t) => wears('bilbo', t) === STONE_MODEL);
  const pocketed = () => first((t) => t > taken() && wears('bilbo', t) !== STONE_MODEL);
  /** The stone between his hands, where it is on the tile. */
  const held = (t: number) => {
    const p = at('bilbo', t), turn = new THREE.Matrix4().makeRotationY(heading('bilbo', t));
    const to = new THREE.Vector3(p.x, poseHeight(p, ground), p.z);
    return vertices(drawnAt('bilbo', t).object).filter((v) => v.bone === 'prop').map((v) => v.p.applyMatrix4(turn).add(to));
  };
  const lying = () => {
    const out: THREE.Vector3[] = [];
    tile.getObjectByName('sink-arkenstone')!.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const p = o.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
    });
    return out;
  };
  const across = (pts: THREE.Vector3[]) => Math.max(...pts.flatMap((a) => pts.map((b) => Math.hypot(a.x - b.x, a.z - b.z))));
  const middle = (pts: THREE.Vector3[]) => new THREE.Box3().setFromPoints(pts).getCenter(new THREE.Vector3());

  it('is the same stone: about as wide in his hands as it was on the heap', () => {
    const ratio = across(held(taken() + seconds(1))) / across(lying());
    expect(ratio).toBeGreaterThan(0.8);
    expect(ratio).toBeLessThan(1.2);
  });

  it('is in his hands where it lay, the moment he takes it', () => {
    expect(middle(held(taken())).distanceTo(middle(lying()))).toBeLessThan(0.3);
  });

  it('keeps its light while he holds it, and takes it into his pocket', async () => {
    const set = await loadSet(scene.set!);
    const lamp = () => {
      let light: THREE.PointLight | undefined;
      set.object.getObjectByName('fx-lamp-stone')!.traverse((o) => { if (o instanceof THREE.PointLight) light = o; });
      return light!;
    };
    const run = (t: number) => {
      set.update(graded(lightAt(scene.light, t), GRADES.cave), 0, [], {}, kitAt(scene.kit, t));
      set.object.updateMatrixWorld(true);
      return lamp();
    };
    for (const t of [0.2, taken() - 0.001, taken(), (taken() + pocketed()) / 2, pocketed() - 0.001]) {
      expect(run(t).intensity, `at ${t}`).toBeGreaterThan(0);
      expect(lamp().getWorldPosition(new THREE.Vector3()).distanceTo(middle(lying())), `at ${t}`).toBeLessThan(0.8);
    }
    for (const t of [pocketed(), 0.6, 1]) expect(run(t).intensity, `at ${t}`).toBe(0);
  });
});

describe('the dwarves come down with torches', () => {
  const inHall = (id: string, t: number) => !inTunnel(at(id, t));

  it('has them all in the tunnel as the passage begins, the torches already in two hands', () => {
    const t = passage('hoard') - 0.001;
    for (const id of DWARVES) expect(inTunnel(at(id, t)) || at(id, t).moving, id).toBe(true);
    for (const id of TORCHES) expect(wears(id, passage('hoard')), id).toBe(variant(id, 'torch'));
  });

  it('has every one of them down in the hall just past the middle of the passage', () => {
    const t = passage('hoard') + (passage('mithril') - passage('hoard')) * 0.55;
    for (const id of DWARVES) expect(inHall(id, t), id).toBe(true);
  });

  it('lights the wall torches as a torch-bearer reaches a bracket, within the passage’s first words', () => {
    const lit = when('burn-torches', 1);
    expect(lit).toBeGreaterThan(passage('hoard'));
    expect(lit).toBeLessThan(passage('hoard') + 0.06);
    const bearer = TORCHES.find((id) => BRACKETS.some(([x, z]) => near(at(id, lit), x, z) < 0.9));
    expect(bearer, 'a torch-bearer at a bracket').toBeDefined();
    for (const id of TORCHES) expect(wears(id, lit)).toBe(variant(id, 'torch'));
  });

  it('runs their hands through the gold: most of them stoop on the heaped treasure', () => {
    const t = passage('hoard') + (passage('mithril') - passage('hoard')) * 0.65;
    const stooping = DWARVES.filter((id) => action(id, t) === 'hide' && ground(at(id, t).x, at(id, t).z) > 0.2);
    expect(stooping.length).toBeGreaterThanOrEqual(7);
    expect(cues('clatter').some((c) => Math.abs(c - t) < 0.04), 'the gold is heard').toBe(true);
  });

  it.each(ARMED)('%s takes up an axe from the hoard, and carries it from then on', (id) => {
    const took = first((t) => wears(id, t) === variant(id, 'axe'));
    expect(took).toBeGreaterThan(passage('hoard') + 0.09);
    expect(took).toBeLessThan(passage('mithril'));
    expect(action(id, took - 0.004), 'stooping to it').toBe('hide');
    for (const t of during(took, 1)) expect(wears(id, t), `at ${t}`).toBe(variant(id, 'axe'));
    expect(cues('clang').some((c) => Math.abs(c - took) < 0.01), 'heard').toBe(true);
  });

  it('has Bilbo standing by, saying nothing', () => {
    for (const t of during(passage('hoard'), passage('mithril'))) expect(action('bilbo', t), `at ${t}`).not.toBe('talk');
    const t = passage('mithril') - 0.01;
    expect(at('bilbo', t).moving).toBe(false);
  });
});

describe('the coat of mail', () => {
  const taken = () => first((t) => wears('thorin', t) === MAIL_MODEL);
  const worn = () => first((t) => wears('bilbo', t) === MITHRIL_MODEL);

  it('is taken off its stake by Thorin, who stands at it', () => {
    const t = taken();
    expect(t).toBeGreaterThanOrEqual(passage('mithril'));
    expect(near(at('thorin', t), STAKE.x, STAKE.z)).toBeLessThan(0.75);
    expect(offLook('thorin', t - 0.004, STAKE.x, STAKE.z)).toBeLessThan(35);
    expect(when('sink-mithril', 1)).toBeCloseTo(t, 2);
    for (const u of during(0, t - 0.001)) expect(sunk('sink-mithril', u), `at ${u}`).toBe(0);
  });

  it('is offered to Bilbo, face to face, and then on him: Thorin’s hands are empty again', () => {
    expect((worn() - taken()) * scene.durationSeconds, 'seconds it is offered').toBeGreaterThan(2);
    expect(worn()).toBeLessThan(passage('gate') - 0.05);
    const t = worn() - 0.004;
    const b = at('bilbo', t), th = at('thorin', t);
    expect(Math.hypot(b.x - th.x, b.z - th.z)).toBeLessThan(1);
    expect(offLook('thorin', t, b.x, b.z)).toBeLessThan(25);
    expect(offLook('bilbo', t, th.x, th.z)).toBeLessThan(25);
    for (const u of during(worn(), 1)) {
      expect(wears('bilbo', u), `at ${u}`).toBe(MITHRIL_MODEL);
      expect(wears('thorin', u), `at ${u}`).not.toBe(MAIL_MODEL);
    }
  });
});

describe('out by the Front Gate', () => {
  const west = (p: { x: number }) => -p.x;

  it('has Thorin set off first and stay ahead of everyone', () => {
    const t0 = passage('gate');
    const starts = Object.fromEntries(COMPANY.map((id) => [id, first((t) => t >= t0 && action(id, t) === 'walk')]));
    for (const id of COMPANY.filter((i) => i !== 'thorin')) {
      expect(starts[id], id).toBeGreaterThanOrEqual(starts.thorin);
      for (const t of during(t0, 1).concat(1)) expect(west(at('thorin', t)), `${id} at ${t}`).toBeGreaterThan(west(at(id, t)) - 0.01);
    }
  });

  it('brings Thorin to the arch at the head of the stair, the daylight in it, the company following up', () => {
    const t = 1;
    expect(at('thorin', t).x).toBeLessThan(-6.4);
    expect(Math.abs(at('thorin', t).z - STAIR.z)).toBeLessThan(0.3);
    expect(sunk('sink-daylight', t)).toBe(0);
    const onStair = COMPANY.filter((id) => at(id, t).x < STAIR.foot + 0.1 && Math.abs(at(id, t).z - STAIR.z) < 0.9);
    expect(onStair.length, 'on the stair').toBeGreaterThanOrEqual(5);
    for (const id of COMPANY) expect(west(at(id, t)), `${id} has gone west`).toBeGreaterThan(1.5);
  });

  it('keeps them all climbing: nobody has stopped before the last words but Thorin in the gate', () => {
    for (const id of COMPANY.filter((i) => i !== 'thorin')) expect(action(id, 0.997), id).toBe('walk');
  });
});

describe('nobody passes through anybody or anything', () => {
  it('has no figure’s mesh through another’s at any of 1001 moments', async () => {
    const hits: string[] = [];
    for (let n = 0; n <= 1000 && hits.length < 8; n++) {
      // A turn of the event loop every so often: this runs for a minute on CI, and a worker that
      // never comes up for air loses its link to Vitest.
      if (n % 20 === 0) await new Promise((r) => setImmediate(r));
      const t = n / 1000;
      const made = new Map<string, Body>();
      const of = (id: string, f: number) => made.get(id + f) ?? made.set(id + f, body(id, t, f)).get(id + f)!;
      for (let i = 0; i < COMPANY.length; i++) {
        for (let j = i + 1; j < COMPANY.length; j++) {
          const a = at(COMPANY[i], t), b = at(COMPANY[j], t);
          if (near(a, b.x, b.z) > 0.7) continue;
          const touching = [0, 0.25, 0.5, 0.75].some((f) => {
            const x = of(COMPANY[i], f), y = of(COMPANY[j], f);
            const region = x.box.clone().intersect(y.box);
            return !region.isEmpty() && cross(trisIn(x, region), trisIn(y, region));
          });
          if (touching) hits.push(`${COMPANY[i]} and ${COMPANY[j]} at ${t} (${near(a, b.x, b.z).toFixed(2)} apart)`);
        }
      }
    }
    expect(hits).toEqual([]);
  }, 240_000);

  // A column of the figure above what the coins and jewels underfoot reach.
  const column = (id: string, t: number) => {
    const p = at(id, t), h = FIGURE_HEIGHT * scaleOf(id), feet = poseHeight(p, ground), r = 0.13;
    return new THREE.Box3(new THREE.Vector3(p.x - r, feet + 0.22 * h, p.z - r), new THREE.Vector3(p.x + r, feet + 0.9 * h, p.z + r));
  };

  it('keeps every figure’s middle clear of the walls, the arch, the cups and helms and arms of the kit', () => {
    const hits = new Map<string, number>();
    for (const id of COMPANY) {
      for (const t of SAMPLES) {
        const box = column(id, t);
        for (const s of solids) if (box.intersectsBox(s.box) && box.intersectsTriangle(s.tri)) { const where = `${id} in ${s.name} (${at(id, t).x.toFixed(1)}, ${at(id, t).z.toFixed(1)})`; if (!hits.has(where)) hits.set(where, t); break; }
      }
    }
    expect([...hits].map(([where, t]) => `${where} from ${t}`)).toEqual([]);
  }, 60_000);

  it('keeps every figure out of the rock and on the tile', () => {
    for (const id of COMPANY) {
      for (const t of SAMPLES) {
        const p = at(id, t);
        expect(onTile(p) && Math.abs(p.x) <= 6.95 && Math.abs(p.z) <= 6.95, `${id} at ${t}`).toBe(true);
        expect(ground(p.x, p.z), `${id} at ${t} (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`).toBeLessThan(2);
      }
    }
  });

  it('and nobody through another, at twice the build’s count of moments', () => expectNoCrowding(scene, 8000, ground));
});

describe('the camera', () => {
  const shots: [string, number, string[]][] = [
    ['the company shut in', 0.02, COMPANY],
    ['the silence', passage('silence') + 0.02, COMPANY],
    ['Bilbo going down', passage('silence') + 0.1, ['bilbo']],
    ['the climb', passage('stone') + 0.01, ['bilbo']],
    ['the light', passage('stone') + 0.05, ['bilbo']],
    ['the stone in his hands', passage('stone') + 0.14, ['bilbo']],
    ['the dwarves come down', passage('hoard') + 0.03, ['balin', 'oin']],
    ['the gold', passage('hoard') + 0.13, COMPANY],
    ['the arming', passage('hoard') + 0.18, COMPANY],
    ['the mail', passage('mithril') + 0.04, ['thorin', 'bilbo']],
    ['the mail on him', passage('mithril') + 0.12, ['thorin', 'bilbo']],
    ['Thorin leads', passage('gate') + 0.03, ['thorin', 'bilbo']],
    ['up the stair', 0.999, ['thorin', 'bilbo']],
  ];

  it.each(shots)('%s: in frame and whole on a phone', (_, t, ids) => {
    expectInFrame(scene, t, ids);
    expectOnPhone(scene, t, ids);
  });

  const width = (t: number) => framingWidth(framingAt(scene.camera, t)!, PHONE_ASPECT);
  it.each([
    ['the tunnel', 0.02, 5.4],
    ['Bilbo going down', passage('silence') + 0.1, 3.6],
    ['the stone', passage('stone') + 0.08, 2.4],
    ['the gold', passage('hoard') + 0.13, 5.0],
    ['the mail', passage('mithril') + 0.08, 2.8],
    ['the gate', 0.999, 5.6],
  ])('comes close on a phone for %s', (_, t, most) => {
    expect(width(t)).toBeLessThanOrEqual(most);
  });

  it('has the daylight at the head of the stair in the last shot, on a monitor and on a phone', () => {
    const shot = framingAt(scene.camera, 1)!;
    const across = (-6.93 - shot.x - (STAIR.z - shot.z)) / Math.SQRT2;
    expect(Math.abs(across)).toBeLessThanOrEqual(framingWidth(shot, PHONE_ASPECT) * 0.45);
  });
});

describe('the dark', () => {
  const rgb = (c: string) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const lin = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const lum = (c: number[]) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const onFigure = (l: typeof LIGHTS.night) => l.hemiIntensity * lum(rgb(l.sky)) + l.fillIntensity * lum(rgb(l.fill)) + 0.5 * l.sunIntensity * lum(rgb(l.sun));

  it('lights a figure enough to see at every moment', () => {
    expect(scene.grade).toBe('cave');
    const dim = SAMPLES.map((t) => onFigure(graded(lightAt(scene.light, t), GRADES.cave)));
    expect(Math.min(...dim)).toBeGreaterThanOrEqual(0.69);
  });

  it('is dim until the torches come, and warm after', () => {
    // nothing warms the hall while Bilbo is alone in it: not before the passage that brings the torches
    for (const t of during(0, passage('hoard'))) expect(lightAt(scene.light, t), `at ${t}`).toEqual(lightAt(scene.light, 0));
    const before = lightAt(scene.light, 0), after = lightAt(scene.light, passage('hoard') + 0.08);
    expect(onFigure(graded(after, GRADES.cave))).toBeGreaterThanOrEqual(1);
    expect(parseInt(after.fill.slice(1, 3), 16), 'warm').toBeGreaterThan(parseInt(after.fill.slice(5, 7), 16));
    expect(parseInt(before.fill.slice(5, 7), 16), 'cold in the dark').toBeGreaterThan(parseInt(before.fill.slice(1, 3), 16));
  });
});

// Where in the scene a phrase is said: its place in the passage's words, over the passage's span.
describe('each thing happens as its words are said', () => {
  const said = (id: string, phrase: string) => {
    const i = scene.narration.findIndex((n) => n.id === id);
    const n = scene.narration[i]!, end = scene.narration[i + 1]?.t ?? 1;
    const atChar = n.text.en.indexOf(phrase);
    expect(atChar, `"${phrase}" is in the ${id} passage`).toBeGreaterThan(-1);
    return n.t + (atChar / n.text.en.length) * (end - n.t);
  };

  it.each([
    ['Bilbo going down', 'silence', 'Bilbo went first', () => first((t) => action('bilbo', t) === 'walk')],
    ['the light seen', 'stone', 'he saw a white light', () => first((t) => t > passage('stone') && action('bilbo', t) === 'idle')],
    ['the lifting', 'stone', 'lifted it', () => first((t) => wears('bilbo', t) === STONE_MODEL)],
    ['the pocketing', 'stone', 'slipped it into his pocket', () => first((t) => t > passage('stone') + 0.1 && wears('bilbo', t) !== STONE_MODEL && sunk('sink-arkenstone', t) === 1)],
    ['the torches', 'hoard', 'came down with torches', () => when('burn-torches', 1)],
    ['the hands in the gold', 'hoard', 'ran their hands', () => first((t) => t > passage('hoard') && DWARVES.filter((id) => action(id, t) === 'hide').length >= 7)],
    ['the arming', 'hoard', 'armed themselves', () => first((t) => ARMED.some((id) => wears(id, t) === variant(id, 'axe')))],
    ['the mail given', 'mithril', 'gave Bilbo', () => first((t) => wears('thorin', t) === MAIL_MODEL)],
    ['Thorin leading', 'gate', 'led them up', () => first((t) => t >= passage('gate') && action('thorin', t) === 'walk')],
  ])('%s: not ahead of its words, nor far behind', (_, id, phrase, seen) => {
    const late = seen() - said(id, phrase);
    expect(late).toBeGreaterThanOrEqual(-0.03);
    expect(late).toBeLessThanOrEqual(0.05);
  });
});

describe('read muted', () => {
  it('gives every passage time', () => expectReadable(scene));
});
