// "The Troll Gold" (#307; The Hobbit ch. 19), read as the site reads it: Bilbo and Gandalf ride in
// along the road, get down, walk up to the three trolls Roast Mutton left there in stone, dig
// up the gold the company buried, share it, load it and ride on. Read from the real staging, the
// packed kit (scripts/models/blender/trollshaws.py) and the packed models.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { LANGS, type Beast, type EventDetail, type Lang, type Track } from '../src/data/types.ts';
import { captionCut, EventClock } from '../src/eventClock.ts';
import { BEAST_HEIGHT } from '../src/scene/beastGait.ts';
import { groundHeight } from '../src/scene/diorama.ts';
import { FIGURE_HEIGHT } from '../src/scene/figure.ts';
import { framingAt, HALF_HEIGHT, onScreen, PHONE_ASPECT, PHONE_CHROME, zoomForShot } from '../src/scene/framing.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { lightAt, LIGHTS } from '../src/scene/lighting.ts';
import { clipLayers, layerTime } from '../src/scene/modelClips.ts';
import { parseModel, type Model } from '../src/scene/models.ts';
import { lyingMix } from '../src/scene/sleep.ts';
import { actionMix, facingAt, headingAt, modelAt, onTile, poseHeight, samplePose, strideSeconds } from '../src/timeline.ts';
import { faces, loadCharacter, posedBy, type Vertex } from './helpers/model.ts';
import { everyClock, expectInFrame, expectNoCrowding, expectOnPhone, expectReadable, oldTakeClock } from './helpers/scene.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'the-troll-gold') as EventDetail;
const mutton = built.details.find((d) => d.id === 'roast-mutton') as EventDetail;

// The hiding place, as the kit is built round it (scripts/models/blender/trollshaws.py: CACHE).
const CACHE = { x: 0.8, z: 3.2 };
const TROLLS = ['william', 'bert', 'tom'] as const;
const PAIR = ['bilbo', 'gandalf'] as const;
const PONIES = ['pony-gandalf', 'pony-bilbo', 'pony-baggage'] as const;
/** The model each carries his sack with, one hand, as he brings it to his pony. */
const SACK: Record<string, string> = { bilbo: 'bilbo-gold', gandalf: 'gandalf-bag' };
const CACHE_PARTS = ['sink-cache-stones', 'sink-cache-pit', 'sink-cache-gold', 'sink-cache-spades'] as const;

const SAMPLES = Array.from({ length: 2001 }, (_, i) => i / 2000);
const during = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t <= to);
const first = (is: (t: number) => boolean, from = 0) => SAMPLES.find((t) => t >= from && is(t)) ?? NaN;
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const scaleOf = (id: string) => built.index.characters.find((c) => c.id === id)!.scale ?? 1;
const track = (id: string) => scene.tracks.find((t) => t.characterId === id) as Track;
const at = (id: string, t: number) => samplePose(track(id), t);
const usual = (id: string) => track(id).model ?? built.index.characters.find((c) => c.id === id)!.model!;
const wears = (id: string, t: number) => modelAt(track(id), t) ?? usual(id);
const named = (id: string, t: number) => path.basename(wears(id, t), '.glb');
const beast = (id: string) => scene.beasts!.find((b) => b.id === id) as Beast;
const beastTrack = (id: string): Track => ({ characterId: id, keyframes: beast(id).keyframes, becomes: beast(id).becomes });
const ponyWears = (id: string, t: number) => modelAt(beastTrack(id), t) ?? beast(id).model;
const pony = (id: string, t: number) => samplePose(beastTrack(id), t);
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const sunk = (part: string, t: number, e = scene) => kitAt(e.kit, t).get(part) ?? 0;
const offLook = (id: string, t: number, to: { x: number; z: number }) => {
  const p = at(id, t);
  const d = Math.atan2(to.x - p.x, to.z - p.z) - facingAt(track(id), t, scene.durationSeconds).heading;
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 180 / Math.PI;
};
const thought = (id: string, words: string) => {
  const k = track(id).keyframes.find((f) => f.thought?.en.includes(words));
  if (!k) throw new Error(`${id} never thinks "${words}"`);
  return k.t;
};
/** The moment a figure first wears `model` (a name), and the moment it first does not again. */
const takes = (id: string, model: string, from = 0) => first((t) => named(id, t) === model, from);
const puts = (id: string, model: string) => first((t) => named(id, t) !== model, takes(id, model));
/** A figure's strokes: each keyframe at which it strikes once. */
const strokes = (id: string) => track(id).keyframes.flatMap((k, i, ks) => (k.once && k.action === 'fight' ? [{ from: k.t, to: ks[i + 1]!.t }] : []));

/** The clocks the scene plays on: muted and each take's (stale ones estimated from what still reads the same). */
const CLOCKS: [string, Lang, () => EventClock][] = [
  ...LANGS.map((l): [string, Lang, () => EventClock] => [`muted ${l}`, l, () => new EventClock(scene, null)]),
  ...LANGS.map((l): [string, Lang, () => EventClock] => [`take ${l}`, l, () => (scene.audioFiles[l] ? new EventClock(scene, l) : oldTakeClock(scene, l))]),
];
/** A voice reading every passage at `rate` words a second. */
const readingAt = (lang: Lang, rate: number) => {
  const starts: number[] = [];
  let duration = 0;
  for (const n of scene.narration) {
    starts.push(duration);
    duration += n.text[lang]!.split(/\s+/).length / rate;
  }
  return new EventClock({ ...scene, audioFiles: { [lang]: { src: '', starts, duration } } }, lang);
};
const ALL_CLOCKS: [string, Lang, () => EventClock][] = [...CLOCKS,
  ...LANGS.flatMap((l) => [1.8, 2.2, 2.6, 3.0].map((r): [string, Lang, () => EventClock] => [`${l} at ${r} words a second`, l, () => readingAt(l, r)]))];

/** The first moment the caption, as the app reveals it, has begun on `words` in passage `id`. */
const told = (clock: EventClock, lang: Lang, id: string, words: string) => {
  const n = scene.narration.find((p) => p.id === id)!;
  const text = n.text[lang]!;
  const from = text.indexOf(words);
  if (from < 0) throw new Error(`passage ${id} (${lang}) never says "${words}"`);
  return first((t) => {
    const seg = clock.segmentAt(clock.secondsAt(t));
    return seg?.segment.id === id && captionCut(text, seg.progress) > from;
  }, n.t);
};

let tile: THREE.Group;
/** The clearing as Roast Mutton has it, the night before this scene's year. */
let then: THREE.Group;
const ground = (x: number, z: number) => groundHeight(tile, x, z);
const under = (o: THREE.Object3D, name: string): boolean => o.name === name || (!!o.parent && under(o.parent, name));
const sinkOf = (o: THREE.Object3D | null): string | undefined => (o && (o.name.startsWith('sink-') ? o.name : sinkOf(o.parent))) ?? undefined;
/** Everything built on the tile that is not walked on. */
let solid: THREE.Mesh[] = [];
const figures = new Map<string, Model>();
const ponyModels = new Map<string, Model>();
const fileOf = (model: string) => /characters\/([^/]+)\/(.+)\.glb$/.exec(model)!;
const bytesOf = (file: string) => {
  const b = fs.readFileSync(path.join(root, file));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};

const loadTile = async (set: string) => {
  const group = new THREE.Group();
  group.add((await parseModel(bytesOf(path.join('assets', set.replace(/^data\/models\//, ''))))).scene);
  group.updateMatrixWorld(true);
  return group;
};

beforeAll(async () => {
  tile = await loadTile(scene.set!);
  then = await loadTile(mutton.set!);
  tile.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !['terrain', 'walk', 'plinth', 'door-cave'].some((n) => under(o, n))) solid.push(mesh);
  });
  for (const k of scene.tracks) {
    const models = [usual(k.characterId), ...(k.becomes ?? []).map((b) => b.model)].filter((m): m is string => !!m);
    for (const m of models) if (!figures.has(m)) figures.set(m, await loadCharacter(fileOf(m)[1]!, fileOf(m)[2]!));
  }
  for (const b of scene.beasts ?? []) {
    for (const src of [b.model, ...(b.becomes ?? []).flatMap((v) => v.model ?? [])]) {
      ponyModels.set(src, await parseModel(bytesOf(path.join('assets', src.replace(/^data\/models\//, '')))));
    }
  }
});

interface Drawn { all: Vertex[]; mesh: THREE.Mesh }
/** The vertices, and the mesh made of them only when a ray asks for it: most tests never do. */
const asDrawn = (all: Vertex[], model: Model): Drawn => {
  let mesh: THREE.Mesh | undefined;
  return { all, get mesh() { return mesh ??= meshOf(all, faces(model).flat()); } };
};
const meshOf = (all: Vertex[], index: number[]): THREE.Mesh => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(all.flatMap((v) => v.p.toArray()), 3));
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.updateMatrixWorld(true);
  return mesh;
};
const placed = (vs: Vertex[], height: number, heading: number, origin: THREE.Vector3) => vs.map((v) => (
  { ...v, p: v.p.clone().multiplyScalar(height).applyAxisAngle(new THREE.Vector3(0, 1, 0), heading).add(origin) }));

const poses = new Map<string, ReturnType<typeof posedBy>>();
const posed = (model: Model, key: string, clip: string | undefined, f: number) => {
  const k = `${key} ${clip} ${f.toFixed(3)}`;
  const had = poses.get(k) ?? posedBy(model, clip, f);
  poses.set(k, had);
  return had;
};
/** A named figure as the site draws it at t on a clock of `seconds`: its heaviest clip, at its own time. */
function drawn(id: string, t: number, seconds = scene.durationSeconds, file = wears(id, t), only?: string): Drawn {
  const pose = at(id, t), model = figures.get(file)!;
  const layers = clipLayers(lyingMix(track(id), t, seconds), seconds, t, strideSeconds(track(id), t, seconds, () => 1));
  const layer = layers.reduce((a, b) => (b.w > a.w ? b : a));
  const clip = model.clips.find((c) => c.name === layer.action) ?? model.clips.find((c) => c.name === 'idle')!;
  const f = ((layerTime(layer, clip.duration) / clip.duration) % 1 + 1) % 1;
  const shape = posed(model, file, clip.name, Math.min(f, 0.999)).all;   // `only`: one bone's, to place no more than is read
  const all = placed(only ? shape.filter((v) => v.bone === only) : shape, FIGURE_HEIGHT * scaleOf(id),
    facingAt(track(id), t, seconds).heading, new THREE.Vector3(pose.x, poseHeight(pose, ground), pose.z));
  return asDrawn(all, model);
}
/** A pony as the site draws it standing at t. */
function drawnPony(id: string, t: number): Drawn {
  const pose = pony(id, t), model = ponyModels.get(ponyWears(id, t))!;
  const all = placed(posed(model, ponyWears(id, t), 'idle', 0).all, BEAST_HEIGHT * (beast(id).scale ?? 1),
    headingAt(beastTrack(id), t, scene.durationSeconds), new THREE.Vector3(pose.x, poseHeight(pose, ground), pose.z));
  return asDrawn(all, model);
}

// The diorama looks from the south-east, about 35 degrees down (dioramaStage.ts).
const EL = (35 * Math.PI) / 180;
const TO_CAMERA = new THREE.Vector3(Math.cos(EL) / Math.SQRT2, Math.sin(EL), Math.cos(EL) / Math.SQRT2);
const hidden = (p: THREE.Vector3, meshes: THREE.Object3D[]) =>
  new THREE.Raycaster(p.clone().addScaledVector(TO_CAMERA, 0.02), TO_CAMERA, 0, 40).intersectObjects(meshes, false).length > 0;
/** How much of a figure's upper half the camera sees past the tile and whoever else is on it, 0 to 1. */
function seen(id: string, t: number): number {
  const me = drawn(id, t);
  const low = Math.min(...me.all.map((v) => v.p.y)), high = Math.max(...me.all.map((v) => v.p.y));
  const upper = me.all.filter((v, i) => v.p.y > (low + high) / 2 && i % 7 === 0);
  const others: THREE.Object3D[] = [
    ...solid.filter((m) => sunk(sinkOf(m) ?? '', t) < 0.5),
    ...scene.tracks.filter((k) => k.characterId !== id && onTile(samplePose(k, t))).map((k) => drawn(k.characterId, t).mesh),
    ...(scene.beasts ?? []).filter((b) => onTile(pony(b.id, t)) && b.rider !== id).map((b) => drawnPony(b.id, t).mesh),
  ];
  return upper.filter((v) => !hidden(v.p, others)).length / upper.length;
}

/** The vertices of what a figure holds: whatever hangs on its `prop` bone (`prop2`: in the other hand). */
const held = (d: Drawn, bone = 'prop') => d.all.filter((v) => v.bone === bone);
/** How far the worst of `a` is from anything in `b`. */
const astray = (a: Vertex[] | THREE.Vector3[], b: Vertex[] | THREE.Vector3[]) => {
  const points = (vs: (Vertex | THREE.Vector3)[]) => vs.map((v) => (v instanceof THREE.Vector3 ? v : v.p));
  const to = points(b);
  expect(a.length, 'something to measure from').toBeGreaterThan(0);
  expect(to.length, 'something to measure to').toBeGreaterThan(0);
  // A point stops looking once it has found something nearer than the worst so far: it cannot be
  // the worst. Same answer, without an array of every distance for every vertex.
  let worst = 0;
  for (const p of points(a)) {
    let near = Infinity;
    for (const q of to) {
      near = Math.min(near, p.distanceToSquared(q));
      if (near <= worst) break;
    }
    worst = Math.max(worst, near);
  }
  return Math.sqrt(worst);
};
/** A kit part's vertices where they are on the tile. */
const partPoints = (name: string) => {
  const part = tile.getObjectByName(name);
  expect(part, name).toBeDefined();
  const out: THREE.Vector3[] = [];
  part!.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const at = mesh.geometry.getAttribute('position');
    for (let i = 0; i < at.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld));
  });
  return out;
};
const gap = (a: Vertex[], b: Vertex[]) => {
  expect(a.length, 'something to measure from').toBeGreaterThan(0);
  expect(b.length, 'something to measure to').toBeGreaterThan(0);
  let least = Infinity;
  for (const v of a) for (const w of b) least = Math.min(least, v.p.distanceToSquared(w.p));
  return Math.sqrt(least);
};

describe('the order of the scene', () => {
  it('the three trolls stand, in stone, exactly where Roast Mutton left them', () => {
    for (const id of TROLLS) {
      const then = mutton.tracks.find((k) => k.characterId === id)!;
      const left = samplePose(then, 1), heading = headingAt(then, 1, mutton.durationSeconds);
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const p = at(id, t);
        expect([p.x, p.z, p.action, p.moving], `${id} at ${t}`).toEqual([left.x, left.z, 'idle', false]);
        const turn = headingAt(track(id), t, scene.durationSeconds) - heading;
        expect(Math.atan2(Math.sin(turn), Math.cos(turn)), `${id} faces as then`).toBeCloseTo(0, 6);
        expect(named(id, t)).toBe(`${id}-stone-birds`);
      }
    }
  });

  it('their old fire is cold: the same clearing with no flame, smoke or supper, and Roast Mutton untouched', () => {
    expect(path.basename(scene.set!)).toBe('trolls-camp-return.glb');
    expect(path.basename(mutton.set!)).toBe('trolls-camp.glb');
    expect(mutton.kit ?? [], 'Roast Mutton keys nothing').toEqual([]);
    const names = (root: THREE.Object3D) => {
      const out: string[] = [];
      root.traverse((o) => { out.push(o.name, ...[(o as THREE.Mesh).material ?? []].flat().map((m) => m.name)); });
      return out;
    };
    const cold = names(tile);
    expect(cold.filter((n) => /^(fx-fire$|fx-smoke|glow-fire)/.test(n))).toEqual([]);
    expect(names(then).filter((n) => n.startsWith('sink-cache')), 'no hiding place the night before').toEqual([]);
    for (const part of CACHE_PARTS) expect(cold, part).toContain(part);
    for (const name of ['terrain', 'walk', 'plinth', 'door-cave', 'crag']) {
      const shape = (root: THREE.Object3D) => {
        const o = root.getObjectByName(name);
        expect(o, name).toBeDefined();
        const box = new THREE.Box3().setFromObject(o!);
        let count = 0;
        o!.traverse((m) => { count += (m as THREE.Mesh).geometry?.getAttribute('position').count ?? 0; });
        return [count, ...box.min.toArray(), ...box.max.toArray()].map((n) => Math.round(n * 1000));
      };
      expect(shape(tile), name).toEqual(shape(then));
    }
  });

  it('a dry May day throughout', () => {
    for (const t of [0, 0.5, 1]) expect(lightAt(scene.light, t)).toEqual(LIGHTS.day);
  });

  it('west: the two ride in along the road from the east, as told, the baggage pony behind', () => {
    expect(scene.beasts!.map((b) => b.id).sort()).toEqual([...PONIES].sort());
    expect(path.basename(beast('pony-baggage').model)).toBe('pony-dun-chests.glb');
    for (const p of PONIES) expect(onTile(pony(p, 0)), `${p} is on the tile from the first frame`).toBe(true);
    for (const t of during(0, 0.12)) {
      for (const id of PAIR) {
        const p = at(id, t), mount = pony(`pony-${id}`, t);
        expect(p.action, `${id} rides astride at ${t}`).toBe('ride');
        expect(apart(p, mount), `${id} is on their pony at ${t}`).toBeLessThan(0.03);
        expect(p.y, `${id} is up on its back at ${t}`).toBeGreaterThan(0.1);
      }
      expect(pony('pony-baggage', t).x, `the baggage pony is behind at ${t}`).toBeGreaterThan(Math.max(at('bilbo', t).x, at('gandalf', t).x) + 0.5);
    }
    expect(at('gandalf', 0.1).x, 'westward').toBeLessThan(at('gandalf', 0).x - 2);
  });

  it('nobody is left sitting on the air once their pony has stopped', () => {
    for (const t of during(0, 0.42)) {
      for (const id of PAIR) {
        const p = at(id, t);
        if ((p.action === 'sit' || p.action === 'ride') && !p.moving) expect(apart(p, pony(`pony-${id}`, t)) < 0.03 && p.y > 0.1, `${id} at ${t}`).toBe(true);
      }
    }
  });

  it('trolls: they come to the place as it is told, stop before the three and look at them', () => {
    const there = (id: string, t: number) => !at(id, t).moving && apart(at(id, t), at(id, passage('trolls') + 0.05)) < 0.01;
    const stops = first((t) => PAIR.every((id) => there(id, t)));
    expect(stops).toBeGreaterThan(passage('trolls') - 0.06);
    expect(stops).toBeLessThan(passage('trolls') + 0.03);
    const t = passage('trolls') + 0.05;
    for (const id of PAIR) {
      expect(at(id, t).moving, id).toBe(false);
      expect(Math.min(...TROLLS.map((tr) => offLook(id, t, at(tr, t)))), `${id} faces a troll`).toBeLessThan(35);
      expect(Math.min(...TROLLS.map((tr) => apart(at(id, t), at(tr, t)))), `${id} is at the place`).toBeLessThan(2.3);
    }
    for (const p of PONIES) expect(pony(p, passage('dig')).z, `${p} waits on the road`).toBeGreaterThan(3.6);
  });

  it('dig: spades from the baggage pony, the stones pulled off, and the gold in the pit', () => {
    expect([sunk('sink-cache-stones', 0), sunk('sink-cache-pit', 0), sunk('sink-cache-gold', 0), sunk('sink-cache-spades', 0)])
      .toEqual([0, 1, 1, 1]);
    for (const id of PAIR) {
      const took = takes(id, `${id}-spade`);
      expect(took, `${id} takes a spade in this passage`).toBeGreaterThan(passage('dig'));
      expect(apart(at(id, took), pony('pony-baggage', took)), `${id} takes it off the baggage pony`).toBeLessThan(1.3);
      expect(strokes(id).length, `${id} strikes`).toBeGreaterThanOrEqual(3);
      for (const s of strokes(id)) {
        expect(s.from).toBeGreaterThan(took);
        expect(s.to).toBeLessThan(passage('share'));
        expect(apart(at(id, s.from), CACHE), `${id} digs at the hiding place`).toBeLessThan(0.95);
        expect(offLook(id, s.from, CACHE), `${id} faces it`).toBeLessThan(25);
      }
    }
    const opens = first((t) => sunk('sink-cache-stones', t) === 1);
    expect(first((t) => sunk('sink-cache-pit', t) === 0), 'the stones are moved as the ground opens').toBe(opens);
    const gold = first((t) => sunk('sink-cache-gold', t) === 0);
    expect(gold).toBeGreaterThan(opens);
    expect(gold).toBeLessThan(passage('share'));
    for (const t of [opens, gold]) {
      const digging = PAIR.flatMap((id) => strokes(id)).filter((s) => t > s.from && t < s.to);
      expect(digging.length, `a spade is in the ground at ${t}`).toBeGreaterThan(0);
    }
  });

  it('share: Bilbo holds out both bags to Gandalf, who takes one of them', () => {
    const lifted = takes('bilbo', 'bilbo-two-bags');
    expect(lifted).toBeGreaterThanOrEqual(passage('share'));
    const shown = first((t) => sunk('sink-cache-gold', t) === 0);
    expect(first((t) => sunk('sink-cache-gold', t) === 1, shown), 'the gold leaves the pit as he lifts it').toBeCloseTo(lifted, 3);
    expect(apart(at('bilbo', lifted), CACHE)).toBeLessThan(0.95);
    const half = puts('bilbo', 'bilbo-two-bags');
    expect(named('bilbo', half)).toBe('bilbo-gold');
    expect(takes('gandalf', 'gandalf-bag'), 'in the one instant').toBe(half);
    expect(half - lifted, 'held out long enough to be seen').toBeGreaterThan(0.04);
    expect(offLook('bilbo', lifted, CACHE), 'facing the pit as he lifts').toBeLessThan(25);
    for (const t of [half - 0.01, half]) {
      expect(at('bilbo', t).moving).toBe(false);
      expect(offLook('bilbo', t, at('gandalf', t)), 'Bilbo offers it to him').toBeLessThan(20);
      expect(offLook('gandalf', t, at('bilbo', t)), 'and he is facing Bilbo').toBeLessThan(20);
    }
    for (const id of PAIR) expect(takes(id, `${id}-spade`), id).toBeLessThan(puts(id, `${id}-spade`));
    const down = first((t) => sunk('sink-cache-spades', t) === 0);
    expect(puts('gandalf', 'gandalf-spade'), 'the spades are laid down').toBe(down);
    expect(puts('bilbo', 'bilbo-spade')).toBe(down);
  });

  it('on: the bags go on the ponies, the two mount, and all ride on westward', () => {
    for (const id of PAIR) {
      const loaded = puts(id, SACK[id]!);
      expect(loaded, `${id} loads after the share`).toBeGreaterThan(passage('share'));
      const mounted = first((t) => !!at(id, t).mounted);
      expect(mounted, `${id} rides on`).toBeGreaterThanOrEqual(passage('on'));
      expect(mounted).toBeGreaterThan(loaded);
      expect(at(id, 1).mounted).toBe(true);
      expect(at(id, 1).x, `${id} has gone west`).toBeLessThan(at(id, mounted).x - 1.5);
    }
    expect(beast('pony-gandalf').rider).toBe('gandalf');
    expect(beast('pony-bilbo').rider).toBe('bilbo');
    for (const p of PONIES) {
      expect(pony(p, 1).x, `${p} goes on too`).toBeLessThan(pony(p, passage('on')).x - 1.5);
      expect(onTile(pony(p, 1)), `${p} is still in sight`).toBe(true);
    }
  });
});

describe('each act as its words are told, on every clock and at any reading pace', () => {
  it.each(ALL_CLOCKS)('%s', (_name, lang, make) => {
    const clock = make();
    const words = (id: string, en: string, es: string) => told(clock, lang, id, lang === 'en' ? en : es);
    for (const id of PAIR) {
      expect(strokes(id)[0]!.from, `${id} digs as the digging is told`).toBeGreaterThanOrEqual(words('dig', 'Now', 'Ahora') - 0.02);
    }
    expect(takes('bilbo', 'bilbo-two-bags'), 'the gold is held out as he wants Gandalf to keep it')
      .toBeLessThan(words('share', 'The wizard', 'El mago'));
    const half = puts('bilbo', 'bilbo-two-bags');
    expect(half, 'Gandalf takes half as that is told').toBeGreaterThanOrEqual(words('share', 'only', 'solo'));
    expect(half).toBeLessThan(words('share', 'hobbit', 'hobbit') + 0.03);
    for (const id of PAIR) {
      expect(first((t) => !!at(id, t).mounted), `${id} rides as they ride`).toBeGreaterThanOrEqual(words('on', 'and rode', 'y siguieron') - 0.03);
    }
  });
});

describe('what is in their hands is held, and what stands does not float', () => {
  /** Which of a held thing's bones each hand has: a spade is in both hands, two sacks one in each. */
  const GRIPS: [string, string, [string, 'L' | 'R'][]][] = [
    ['bilbo', 'bilbo-two-bags', [['prop', 'R'], ['prop2', 'L']]], ['bilbo', 'bilbo-gold', [['prop', 'L']]],
    ['gandalf', 'gandalf-bag', [['prop', 'L']]], ['bilbo', 'bilbo-spade', [['prop', 'L'], ['prop', 'R']]],
    ['gandalf', 'gandalf-spade', [['prop', 'L'], ['prop', 'R']]],
  ];

  it.each(GRIPS)('%s as %s has it in hand in every clip', (who, file, grips) => {
      const model = figures.get(`data/models/characters/${who}/${file}.glb`)!;
      expect(model.clips.length).toBeGreaterThan(0);
      for (const clip of model.clips) {
        for (const f of [0, 0.25, 0.5, 0.75]) {
          const all = placed(posed(model, file, clip.name, f).all, FIGURE_HEIGHT * scaleOf(who), 0, new THREE.Vector3());
          for (const [bone, side] of grips) {
            const hand = all.filter((v) => v.bone.replace('.', '') === `hand${side}`);
            expect(gap(all.filter((v) => v.bone === bone), hand), `${side} hand, ${clip.name} at ${f}`).toBeLessThan(0.05);
          }
        }
      }
    });

  it('the sack goes on the pony each rides home, and the baggage pony keeps only its chests', () => {
    expect(beast('pony-baggage').becomes).toBeUndefined();
  });

  it.each([['bilbo', 'bilbo-two-bags', 'prop'], ['bilbo', 'bilbo-two-bags', 'prop2'], ['bilbo', 'bilbo-gold', 'prop'],
    ['gandalf', 'gandalf-bag', 'prop']])('the sack %s holds as %s (%s) is full, not a flat cut-out', (who, file, bone) => {
    const model = figures.get(`data/models/characters/${who}/${file}.glb`)!;
    const sack = placed(posed(model, file, 'idle', 0).all, FIGURE_HEIGHT * scaleOf(who), 0, new THREE.Vector3())
      .filter((v) => v.bone === bone);
    // its belly: the lower part of what hangs, as wide one way as the other
    const low = Math.min(...sack.map((v) => v.p.y)), high = Math.max(...sack.map((v) => v.p.y));
    const belly = new THREE.Box3().setFromPoints(sack.filter((v) => v.p.y < low + (high - low) / 2).map((v) => v.p));
    const size = belly.getSize(new THREE.Vector3());
    expect(Math.min(size.x, size.z), `${size.x.toFixed(3)} by ${size.z.toFixed(3)}`).toBeGreaterThan(0.1);
  });

  it('the bag Gandalf takes is the one Bilbo was holding out', () => {
    const half = puts('bilbo', 'bilbo-two-bags');
    const before = drawn('bilbo', half - 0.0005), taken = drawn('gandalf', half);
    expect(gap(held(before), held(taken))).toBeLessThan(0.05);
  });

  const loads = () => first((t) => named('bilbo', t) === 'bilbo-two-bags');

  it('Bilbo lays the spade by and is right down at the pit before the gold changes hands, on every clock', () => {
    const lift = loads(), before = lift - 0.0005;
    expect(puts('bilbo', 'bilbo-spade'), 'the spade is out of his hands first').toBeLessThan(lift - 0.015);
    expect(named('bilbo', before)).toBe('bilbo-travel');
    for (const [name, seconds] of everyClock(scene)) {
      for (const t of [before, lift]) {
        expect(actionMix(track('bilbo'), t, seconds), `${name} at ${t}`).toEqual({ action: 'hide', w: 1 });
      }
    }
    const head = (t: number) => Math.max(...drawn('bilbo', t).all.map((v) => v.p.y)) - ground(at('bilbo', t).x, at('bilbo', t).z);
    expect(head(before), 'crouched').toBeLessThan(0.82 * head(0.19));
    expect(head(lift)).toBeLessThan(0.82 * head(0.19));
  });

  it('what he lifts is what lay in the pit: the two sacks, where they lay', () => {
    const lift = loads();
    expect(sunk('sink-cache-gold', lift - 0.0005), 'there till he has them').toBe(0);
    expect(sunk('sink-cache-gold', lift)).toBe(1);
    const pit = partPoints('sink-cache-gold');
    const hands = drawn('bilbo', lift);
    const sacks = [...held(hands), ...held(hands, 'prop2')];
    expect(astray(sacks, pit), 'every bit of what he holds was in the pit').toBeLessThan(0.05);
    expect(astray(pit, sacks), 'and nothing else was, to vanish').toBeLessThan(0.05);
    // they lie on the turned earth, not on the air
    for (const half of [held(hands), held(hands, 'prop2')]) {
      const low = half.reduce((a, b) => (b.p.y < a.p.y ? b : a)).p;
      expect(low.y - ground(low.x, low.z)).toBeLessThan(0.035);
      expect(apart(low, CACHE), 'in the pit').toBeLessThan(0.45);
    }
    // and he rises with them
    const up = drawn('bilbo', lift + 0.035);
    expect(Math.min(...held(up).map((v) => v.p.y)) - Math.min(...held(hands).map((v) => v.p.y))).toBeGreaterThan(0.15);
  });

  /** Each figure's body, apart from what is in its hands. */
  const body = (d: Drawn) => d.all.filter((v) => !v.bone.startsWith('prop'));

  it('Gandalf does not jump into another pose as the sack comes into his hand or leaves it', () => {
    const swaps = track('gandalf').becomes!.map((b) => b.t).filter((t) => t > passage('share'));
    expect(swaps.length).toBeGreaterThanOrEqual(2);
    for (const t of [...swaps, takes('gandalf', 'gandalf-bag'), puts('gandalf', 'gandalf-bag')]) {
      for (const [name, seconds] of everyClock(scene)) {
        // the model he had and the one he has, at the same instant
        const a = body(drawn('gandalf', t, seconds, wears('gandalf', t - 0.0005))), b = body(drawn('gandalf', t, seconds));
        expect(wears('gandalf', t - 0.0005), `a swap at ${t}`).not.toBe(wears('gandalf', t));
        expect(astray(a, b), `at ${t} (${name})`).toBeLessThan(0.04);
        expect(astray(b, a), `at ${t} (${name})`).toBeLessThan(0.04);
      }
    }
  });

  it('Gandalf is seen to stoop for the sack before he has it, and to straighten with it', () => {
    const half = takes('gandalf', 'gandalf-bag');
    const head = (t: number) => Math.max(...drawn('gandalf', t).all.filter((v) => v.bone === 'head').map((v) => v.p.y))
      - ground(at('gandalf', t).x, at('gandalf', t).z);
    expect(head(half - 0.03) - head(half - 0.0005), 'down to him').toBeGreaterThan(0.06);
    expect(head(half + 0.03) - head(half), 'and up again').toBeGreaterThan(0.06);
  });

  it('Bilbo keeps hold of the other sack where it was', () => {
    const half = takes('gandalf', 'gandalf-bag');
    const before = held(drawn('bilbo', half - 0.0005), 'prop2'), after = held(drawn('bilbo', half));
    expect(astray(before, after)).toBeLessThan(0.05);
    expect(astray(after, before)).toBeLessThan(0.05);
  });

  it.each([['gandalf', 'pony-gandalf'], ['bilbo', 'pony-bilbo']])('%s loads the sack onto %s, and it rides on there', (id, which) => {
    const loaded = puts(id, SACK[id]!);
    expect(pony(which, loaded).moving).toBe(false);
    const was = beast(which).model;
    expect(ponyWears(which, loaded - 0.0005)).toBe(was);
    for (const t of during(loaded, 1)) expect(path.basename(ponyWears(which, t), '.glb'), `at ${t}`).toBe(`${path.basename(was, '.glb')}-sack`);
    // what the laden pony has that the other hasn't
    const plain = posed(ponyModels.get(was)!, was, 'idle', 0).all;
    const colours = new Set(plain.map((v) => v.color.getHexString()));
    const sackOf = (t: number) => drawnPony(which, t).all.filter((v) => !colours.has(v.color.getHexString()));
    const inHand = held(drawn(id, loaded - 0.0005));
    expect(astray(inHand, sackOf(loaded)), 'it goes on the pony where it was held').toBeLessThan(0.08);
    expect(astray(sackOf(loaded), inHand)).toBeLessThan(0.08);
    const body = drawnPony(which, loaded).all.filter((v) => colours.has(v.color.getHexString()));
    expect(gap(sackOf(loaded), body), 'it rests against the pony').toBeLessThan(0.04);
    // and it is seen there as they ride away
    const sack = sackOf(1);
    const inWay: THREE.Object3D[] = [...solid.filter((m) => sunk(sinkOf(m) ?? '', 1) < 0.5),
      ...scene.tracks.filter((k) => onTile(samplePose(k, 1))).map((k) => drawn(k.characterId, 1).mesh)];
    expect(sack.filter((v) => !hidden(v.p, inWay)).length / sack.length).toBeGreaterThan(0.4);
  });

  it('William has one bird, and it sits back on his crown, clear of his brow', async () => {
    const perched = async (id: string) => {
      const stone = posedBy(await loadCharacter(id, `${id}-stone`), 'idle', 0);
      const grey = new Set(stone.all.map((v) => v.color.getHexString()));
      const birds = posedBy(figures.get(`data/models/characters/${id}/${id}-stone-birds.glb`)!, 'idle', 0).all.filter((v) => !grey.has(v.color.getHexString()));
      return { birds, head: new THREE.Box3().setFromPoints(stone.all.filter((v) => v.bone === 'head').map((v) => v.p)) };
    };
    const william = await perched('william'), bert = await perched('bert');
    expect(william.birds.length, 'as many as Bert’s one').toBe(bert.birds.length);
    const middle = william.head.getCenter(new THREE.Vector3());
    // a troll faces +z at rest
    expect(Math.max(...william.birds.map((v) => v.p.z)), 'all of it behind his brow').toBeLessThan(middle.z + 0.02);
  });

  it('each stroke puts a spade into the hiding place, on every clock, with its thud', () => {
    for (const id of PAIR) {
      for (const s of strokes(id)) {
        for (const [name, seconds] of everyClock(scene)) {
          const moments = Array.from({ length: 81 }, (_, i) => s.from + ((s.to - s.from) * i) / 81);
          const tips = moments.map((t) => {
            const blade = held(drawn(id, t, seconds, wears(id, t), 'prop'));
            const low = blade.reduce((a, b) => (b.p.y < a.p.y ? b : a));
            return { t, low: low.p.y - ground(low.p.x, low.p.z), off: apart(low.p, CACHE) };
          });
          const deepest = tips.reduce((a, b) => (b.low < a.low ? b : a));
          expect(deepest.low, `${id}'s blade reaches the ground (${name})`).toBeLessThan(0.08);
          expect(deepest.off, `${id}'s blade is in the hiding place (${name})`).toBeLessThan(0.55);
        }
      }
    }
    const thuds = (scene.sound ?? []).filter((s) => s.cue === 'thud');
    expect(thuds.length).toBeGreaterThan(0);
    for (const c of thuds) {
      expect(PAIR.flatMap((id) => strokes(id)).some((s) => c.t > s.from && c.t < s.to), `thud at ${c.t} has a spade`).toBe(true);
    }
  });

  it.each(TROLLS)('the birds sit on %s’s head', async (id) => {
    const birds = figures.get(`data/models/characters/${id}/${id}-stone-birds.glb`)!;
    const plain = await loadCharacter(id, `${id}-stone`);
    const stone = posedBy(plain, 'idle', 0);
    const troll = meshOf(stone.all, faces(plain).flat());
    const perched = posedBy(birds, 'idle', 0).all;
    // a bird is what is not the troll's grey
    const grey = new Set(stone.all.map((v) => v.color.getHexString()));
    const bird = perched.filter((v) => !grey.has(v.color.getHexString()));
    expect(bird.length).toBeGreaterThan(20);
    expect([...new Set(bird.map((v) => v.bone))]).toEqual(['head']);
    const lowest = bird.reduce((a, b) => (b.p.y < a.p.y ? b : a));
    const hit = new THREE.Raycaster(lowest.p.clone().add(new THREE.Vector3(0, 0.3, 0)), new THREE.Vector3(0, -1, 0))
      .intersectObjects([troll], false).find((h) => h.point.y < lowest.p.y + 0.02);
    expect(hit, 'the head is under the bird').toBeDefined();
    // (fractions of the troll's height, some 2.3 tile units)
    expect(lowest.p.y - hit!.point.y).toBeLessThan(0.025);
  });

  it('nothing comes or goes at the hiding place with nobody near', () => {
    for (const part of CACHE_PARTS) {
      let was = sunk(part, 0);
      for (const t of SAMPLES) {
        const now = sunk(part, t);
        if (now !== was) expect(Math.min(...PAIR.map((id) => apart(at(id, t), CACHE))), `${part} at ${t}`).toBeLessThan(1.1);
        was = now;
      }
    }
  });
});

describe('what the words are about is seen', () => {
  const NAMED: Record<string, readonly string[]> = {
    west: PAIR, trolls: [...PAIR, ...TROLLS], dig: PAIR, share: PAIR, on: PAIR,
  };
  it('names every passage', () => expect(Object.keys(NAMED)).toEqual(scene.narration.map((n) => n.id)));

  it.each(Object.entries(NAMED))('%s: whoever it names is in frame, and whole on a phone', (id, ids) => {
    expectInFrame(scene, passage(id), ids);
    expectOnPhone(scene, passage(id), ids);
  });

  it('the acts are in the shot: the strokes, the offer, the half taken, the loading and the ride', () => {
    const acts = [...strokes('bilbo').map((s) => (s.from + s.to) / 2), takes('bilbo', 'bilbo-two-bags') + 0.02,
      puts('bilbo', 'bilbo-two-bags'), puts('gandalf', 'gandalf-bag') - 0.003, puts('bilbo', 'bilbo-gold') - 0.003];
    for (const t of acts) {
      expectInFrame(scene, t, PAIR);
      expectOnPhone(scene, t, PAIR);
    }
    expectInFrame(scene, first((t) => !!at('gandalf', t).mounted) + 0.03, PAIR);
    expectOnPhone(scene, first((t) => !!at('gandalf', t).mounted) + 0.03, PAIR);
  });

  it('the hiding place is large on the screen while they dig and share', () => {
    for (const t of during(strokes('bilbo')[0]!.from, puts('bilbo', 'bilbo-two-bags'))) {
      expect(framingAt(scene.camera, t)!.width, `at ${t}`).toBeLessThanOrEqual(5.5);
    }
  });

  it('the birds are seen on all three heads as they are told', () => {
    for (const [name, lang, make] of CLOCKS) {
      const t = told(make(), lang, 'trolls', lang === 'en' ? 'birds' : 'pájaros');
      const shot = framingAt(scene.camera, t)!;
      for (const id of TROLLS) {
        const top = drawn(id, t).all.reduce((a, b) => (b.p.y > a.p.y ? b : a)).p;
        // a point of ground under the same pixel as a point `top.y` up: further from the camera
        const back = (top.y - ground(at(id, t).x, at(id, t).z)) / Math.tan(EL) / Math.SQRT2;
        expect(onScreen(shot, top.x - back, top.z - back, PHONE_ASPECT, 0, PHONE_CHROME), `${id}'s head (${name})`).toBe(true);
      }
    }
  });

  it('nobody and nothing hides the two at what the words are about', () => {
    const moments: [string, number][] = [['west', 0], ['trolls', passage('trolls') + 0.04],
      ['a stroke', strokes('bilbo')[1]!.from + 0.012], ['the offer', puts('bilbo', 'bilbo-two-bags') - 0.01],
      ['the half', puts('bilbo', 'bilbo-two-bags') + 0.01], ['riding', first((t) => !!at('bilbo', t).mounted) + 0.02], ['the end', 1]];
    for (const [what, t] of moments) {
      for (const id of PAIR) expect(seen(id, t), `${id}, ${what} (${t.toFixed(3)})`).toBeGreaterThan(0.6);
    }
  });
});

describe('what is thought', () => {
  it('comes after what it is about (lesson 3)', () => {
    expect(thought('bilbo', 'still stone')).toBeGreaterThan(first((t) => t > 0.05 && !at('bilbo', t).moving));
    expect(thought('gandalf', 'Safe in its hiding place')).toBeGreaterThanOrEqual(first((t) => sunk('sink-cache-gold', t) === 0));
    expect(thought('bilbo', 'Take it all')).toBeGreaterThanOrEqual(takes('bilbo', 'bilbo-two-bags'));
    expect(thought('gandalf', 'Half for me')).toBeGreaterThanOrEqual(puts('bilbo', 'bilbo-two-bags'));
    expect(thought('bilbo', 'Loaded up')).toBeGreaterThanOrEqual(puts('bilbo', 'bilbo-gold'));
  });

  it('can be read muted', () => expectReadable(scene));
});

describe('the figures', () => {
  it('stand clear of one another', () => expectNoCrowding(scene));
});

// #503: Gabriel asked for bigger sacks on the ponies: easy to see on a phone, and on the pony, not in it.
describe('the sacks on the ponies', () => {
  /** A pony's own closed parts (welded by position), apart from the sack it wears. */
  const partsOf = (which: string, t: number) => {
    const was = beast(which).model;
    const colours = new Set(posed(ponyModels.get(was)!, was, 'idle', 0).all.map((v) => v.color.getHexString()));
    const d = drawnPony(which, t);
    const sack = d.all.filter((v) => !colours.has(v.color.getHexString()));
    const index = d.mesh.geometry.index!.array, key = d.all.map((v) => v.p.toArray().map((n) => Math.round(n * 1e4)).join());
    const up = new Map<string, string>();
    const root = (k: string): string => { let r = k; while (up.get(r)) r = up.get(r)!; if (r !== k) up.set(k, r); return r; };
    const faceList: number[][] = [];
    for (let i = 0; i < index.length; i += 3) {
      const f = [index[i]!, index[i + 1]!, index[i + 2]!];
      if (f.some((n) => !colours.has(d.all[n]!.color.getHexString()))) continue;
      faceList.push(f);
      for (const n of [f[1]!, f[2]!]) { const a = root(key[f[0]!]!), b = root(key[n]!); if (a !== b) up.set(a, b); }
    }
    const byPart = new Map<string, number[]>();
    for (const f of faceList) (byPart.get(root(key[f[0]!]!)) ?? byPart.set(root(key[f[0]!]!), []).get(root(key[f[0]!]!))!).push(...f);
    return { sack, parts: [...byPart.values()].map((i) => meshOf(d.all, i)) };
  };
  const RAY = new THREE.Vector3(0.531, 0.702, 0.475).normalize();
  const inside = (p: THREE.Vector3, part: THREE.Mesh) => new THREE.Raycaster(p, RAY, 0, 10).intersectObject(part, false).length % 2 === 1;

  it.each(['pony-gandalf', 'pony-bilbo'])('%s wears its sack on its side, not sunk into it', (which) => {
    const { sack, parts } = partsOf(which, 0.93);
    expect(sack.length).toBeGreaterThan(20);
    const sunkIn = sack.filter((v) => parts.some((m) => inside(v.p, m))).length / sack.length;
    expect(sunkIn, `${Math.round(sunkIn * 100)}% of the sack is inside the pony`).toBeLessThan(0.05);
    expect(sunkIn, 'and it rests against the pony, not hung clear of it').toBeGreaterThan(0);
  });

  it.each(['pony-gandalf', 'pony-bilbo'])('%s wears a sack large enough to see on a phone', (which) => {
    const t = 0.892 + 0.002;
    const { sack } = partsOf(which, t);
    const px = (zoomForShot(framingAt(scene.camera, t)!, PHONE_ASPECT) * 844) / (2 * HALF_HEIGHT);
    const u = sack.map((v) => (v.p.x - v.p.z) / Math.SQRT2), v = sack.map((w) => (2 * w.p.y - w.p.x - w.p.z) / Math.sqrt(6));
    const size = [Math.max(...u) - Math.min(...u), Math.max(...v) - Math.min(...v)].map((n) => n * px);
    const said = `${size.map((n) => n.toFixed(1)).join(' by ')} CSS px`;
    expect(Math.min(...size), said).toBeGreaterThan(14);   // 10 by 19 before #503
    expect(Math.max(...size), said).toBeGreaterThan(26);
  });
});
