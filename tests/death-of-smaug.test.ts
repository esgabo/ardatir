// "Fire and Water" (#299), read as the site reads it: who is where at each passage (the scene's
// order, docs/ART.md "Lessons from the Unexpected Party"): Smaug comes out of the north, his fire
// is the glow in it, the bridge is cut, he sweeps the town alight, the Master gets into his gilded
// boat and townsfolk take to the water, the thrush lands on Bard's shoulder, Bard looses the black
// arrow once at the left of the dragon's breast, and Smaug shoots up, falls into the lake and is
// gone in steam; that the dragon is whole on a monitor and on a phone while he is in the scene,
// and that nobody is ever too dark. Pure samplers on the real staging, the packed kit and models.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { Army, EventDetail, Track } from '../src/data/types.ts';
import { armyHeadings, armyHeight, sampleArmy } from '../src/scene/armies.ts';
import { clipLayers } from '../src/scene/modelClips.ts';
import { lyingMix } from '../src/scene/sleep.ts';
import { turnTo } from '../src/scene/attitude.ts';
import { framingAt, HALF_HEIGHT, PHONE_ASPECT, PHONE_CHROME, SET_LOOK, zoomForShot } from '../src/scene/framing.ts';
import { gradeFor, graded } from '../src/scene/grade.ts';
import { heightField } from '../src/scene/ground.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { lightAt } from '../src/scene/lighting.ts';
import { instantiate, parseModel, type Model } from '../src/scene/models.ts';
import { FIGURE_HEIGHT, sitY } from '../src/scene/seats.ts';
import { attitudeAt, headingAt, modelAt, onTile, poseHeight, samplePose } from '../src/timeline.ts';
import { faces, loadCharacter, posedBy } from './helpers/model.ts';
import { expectInFrame, expectNoCrowding, expectOnPhone, expectReadable, expectSeated } from './helpers/scene.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'death-of-smaug') as EventDetail;
const scaleOf = (id: string) => built.index.characters.find((c) => c.id === id)!.scale ?? 1;

// The tile's own numbers (scripts/models/blender/lake_town.py, docs/MODELS.md).
const WATER = 0;
const BED = -1;
const POOL = { x0: 1.0, x1: 3.4, z0: -4.0, z1: -1.9 };
const BOAT = { x: -2.05, z: -1.3, halfX: 0.31, halfZ: 0.85, seat: 0.12 };
const QUARTERS = ['nw', 'n', 'ne', 'w', 'e', 'hall'];
const BLACK = 'data/models/characters/bard/bard-black-arrow.glb';

const MONITOR = 1.6;
/** The stage on a 1280×800 window: the sidebar takes 380 of the width. */
const DESK = 900 / 800;
const SCREENS = [MONITOR, DESK, PHONE_ASPECT];
/** How far down the caption starts, on that desktop and on a 390×844 phone. */
const CAPTION = { desk: 0.72, phone: 0.7 };
const SAMPLES = Array.from({ length: 2001 }, (_, i) => i / 2000);
const D = scene.durationSeconds;
/**
 * Every length the event's clock can have: the staging's with the audio off, and each recording's,
 * which the site uses even paused or muted (src/main.ts). Whatever happens inside a clip has to
 * happen on all of them (the review of PR 456).
 */
const CLOCKS: [string, number][] = [['audio off', D], ...Object.entries(scene.audioFiles).map(([lang, a]): [string, number] => [lang, a.duration])];
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const end = (id: string) => scene.narration[scene.narration.findIndex((n) => n.id === id) + 1]?.t ?? 1;
const during = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t < to);
const first = (pred: (t: number) => boolean) => SAMPLES.find(pred)!;
const track = (id: string) => scene.tracks.find((t) => t.characterId === id) as Track;
const at = (id: string, t: number) => samplePose(track(id), t);
const action = (id: string, t: number) => at(id, t).action;
const heading = (id: string, t: number) => headingAt(track(id), t, D);
const fileOf = (id: string, t: number) => path.basename(modelAt(track(id), t) ?? track(id).model ?? `${id}.glb`, '.glb');
const amount = (part: string, t: number) => kitAt(scene.kit, t).get(part) ?? 0;
const armies = () => scene.armies ?? [];
const headings = new Map<Army, ReturnType<typeof armyHeadings>>();
const crowd = (a: Army, t: number) => {
  if (!headings.has(a)) headings.set(a, armyHeadings(a));
  return sampleArmy(a, t, headings.get(a)!);
};

let tile: THREE.Group;
let ground: (x: number, z: number) => number;
const models = new Map<string, Model>();

beforeAll(async () => {
  const bytes = fs.readFileSync(path.join(root, 'assets/kits/lake-town/lake-town.glb'));
  tile = (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene as THREE.Group;
  tile.updateMatrixWorld(true);
  const g = heightField(tile.getObjectByName('terrain')!, tile.getObjectByName('walk')!);
  ground = (x, z) => g(x, z) ?? 0;
  for (const [id, file] of [['smaug', 'smaug'], ['smaug', 'smaug-struck'], ['bard', 'bard'], ['bard', 'bard-black-arrow']]) models.set(file, await loadCharacter(id, file));
});

// --- what the screen shows ----------------------------------------------------------------------

/** Where a point lands in the shot at t on a window of `aspect`: across in half-widths, down in heights from the top. */
function screen(p: THREE.Vector3, t: number, aspect: number) {
  const shot = framingAt(scene.camera, t)!;
  const zoom = zoomForShot(shot, aspect);
  const halfAcross = (HALF_HEIGHT * aspect) / zoom, halfUp = HALF_HEIGHT / zoom;
  const dx = p.x - shot.x, dz = p.z - shot.z;
  const u = (dx - dz) / Math.SQRT2, v = -(dx + dz) / Math.sqrt(6) + (p.y - SET_LOOK) * Math.sqrt(2 / 3);
  return { across: u / halfAcross, down: 0.5 - v / (2 * halfUp) };
}

const poses = new Map<string, THREE.Vector3[]>();
/** A figure's body (never its fire) as it stands on the tile at t, through a whole beat of its clip. */
function body(id: string, t: number): THREE.Vector3[] {
  const p = at(id, t), drawn = FIGURE_HEIGHT * scaleOf(id), file = fileOf(id, t);
  const model = models.get(file)!;
  const clip = model.clips.some((c) => c.name === p.action) ? p.action : 'idle';
  const key = `${file} ${clip}`;
  if (!poses.has(key)) {
    poses.set(key, [0, 0.25, 0.5, 0.75].flatMap((f) => posedBy(model, clip, f).all.filter((v) => !v.bone.startsWith('flame')).map((v) => v.p.clone())));
  }
  const to = placement(id, t);
  return poses.get(key)!.map((q) => q.clone().multiplyScalar(drawn).applyMatrix4(to));
}

/** Where a figure stands, its heading and its tip in the air, as one matrix: as the stage places it. */
function placement(id: string, t: number): THREE.Matrix4 {
  const p = at(id, t), figure = new THREE.Object3D();
  figure.position.set(p.x, poseHeight(p, ground), p.z);
  turnTo(figure, heading(id, t), attitudeAt(track(id), t), FIGURE_HEIGHT * scaleOf(id));
  figure.updateMatrix();
  return figure.matrix;
}

/** What of Smaug can be seen at t: nothing off the tile (the stage hides him), nothing under the lake. */
const seen = (t: number) => (onTile(at('smaug', t)) ? body('smaug', t).filter((p) => p.y > WATER) : []);

const EL = (35 * Math.PI) / 180;
/** Towards the camera, which never turns. */
const EYE = new THREE.Vector3(Math.cos(EL) / Math.SQRT2, Math.sin(EL), Math.cos(EL) / Math.SQRT2);
/** The patch's colour, and the black arrow's two (scripts/models/blender/smaug.py: `BARE`, `SHAFT`, `FLETCH`). */
const BARE = '#7d5a50';
const SHAFT = '#17130f', FLETCH = '#e9e2cf';

/** The parts of the kit that have gone under by t. */
const gone = (t: number) => new Set([...kitAt(scene.kit, t)].filter(([part, a]) => part.startsWith('sink-') && a >= 0.99).map(([part]) => part));

/** The kit's standing meshes: what hides a figure, or what it flies or wades into; `flames` adds its fires. */
function solids(t: number, flames = false): THREE.Mesh[] {
  const out: THREE.Mesh[] = [], under = gone(t);
  tile.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    for (let q: THREE.Object3D | null = o; q; q = q.parent) if (under.has(q.name) || /^(plinth|walk|terrain)$/.test(q.name)) return;
    const material = (o.material as THREE.Material).name;
    if (material.startsWith('glow') && !(flames && material.startsWith('glow-fire'))) return;
    out.push(o);
  });
  return out;
}

const roofs = new Map<string, ReturnType<typeof heightField>>();
/** The top of whatever stands over (x, z) at t: a roof, a beam, a mast. */
function over(t: number): (x: number, z: number) => number {
  const key = [...gone(t)].sort().join();
  if (!roofs.has(key)) roofs.set(key, heightField(...solids(t)));
  const top = roofs.get(key)!;
  return (x, z) => top(x, z) ?? -Infinity;
}

/** The highest thing the kit builds: nothing above it can be inside anything. */
let ridge: number | undefined;
const highest = () => (ridge ??= new THREE.Box3().setFromObject(tile).max.y);

/** Smaug's faces, posed by `clip` at `f` of its length and placed as at t. */
function dragon(t: number, clip: string, f: number) {
  const file = fileOf('smaug', t), model = models.get(file)!, drawn = FIGURE_HEIGHT * scaleOf('smaug'), to = placement('smaug', t);
  const key = `${file} ${clip} ${f}`;
  if (!skins.has(key)) skins.set(key, posedBy(model, clip, f).all);
  const all = skins.get(key)!;
  const v = all.map((q) => q.p.clone().multiplyScalar(drawn).applyMatrix4(to));
  const tris = faces(model).map(([i, j, k]) => new THREE.Triangle(v[i], v[j], v[k]));
  const bare = faces(model).flatMap(([i], n) => (`#${all[i].color.getHexString()}` === BARE ? [n] : []));
  return { v, all, tris, bare };
}
const skins = new Map<string, ReturnType<typeof posedBy>['all']>();
const PHASES = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875];

/** Smaug is inside the screen, clear of a phone's title bar and caption. */
function expectWhole(t: number) {
  const v = seen(t);
  expect(v.length, `Smaug is there at ${t}`).toBeGreaterThan(0);
  for (const aspect of SCREENS) {
    const s = v.map((p) => screen(p, t, aspect));
    const across = Math.max(...s.map((q) => Math.abs(q.across)));
    const top = Math.min(...s.map((q) => q.down)), foot = Math.max(...s.map((q) => q.down));
    const where = `at ${t.toFixed(3)} on ${aspect.toFixed(2)}: across ${across.toFixed(2)}, ${top.toFixed(2)} to ${foot.toFixed(2)} down`;
    expect(across, where).toBeLessThanOrEqual(1);
    expect(top, where).toBeGreaterThanOrEqual(aspect === PHONE_ASPECT ? PHONE_CHROME.top : 0);
    expect(foot, where).toBeLessThanOrEqual(aspect === PHONE_ASPECT ? 1 - PHONE_CHROME.bottom : 1);
  }
}

// --- the scene ------------------------------------------------------------------------------------
describe('the cast', () => {
  it('is Bard, the Master, Smaug and the thrush, with townsfolk and archers as men of Lake-town', () => {
    expect(scene.tracks.map((t) => t.characterId).sort()).toEqual(['bard', 'smaug', 'the-master', 'thrush']);
    expect(armies().length).toBeGreaterThanOrEqual(8);
    expect(armies().every((a) => a.faction === 'men-of-lake-town' && a.size === 'one')).toBe(true);
    // each is an axe at the bridge, a bow at Bard's side, or one of the folk with nothing in their hands
    expect(armies().every((a) => [a.weapon === 'axe', a.weapon === 'bow', a.unarmed === true].filter(Boolean).length === 1)).toBe(true);
  });
});

describe('each passage', () => {
  // Who each passage's words name.
  const NAMED: Record<string, string[]> = {
    flight: ['smaug'], warning: ['bard', 'smaug'], fire: ['smaug', 'the-master'], bard: ['bard', 'thrush'],
    arrow: ['bard', 'smaug'], fall: ['smaug'],
  };
  it.each(Object.entries(NAMED))('%s opens with who it names in the shot', (id, ids) => {
    expectInFrame(scene, passage(id), ids);
    expectOnPhone(scene, passage(id), ids);
  });
});

describe('the dragon on the screen', () => {
  /** The last moment of his breath over the town: after it he climbs away, and may leave the shot. */
  const swept = () => during(passage('fire'), passage('bard')).filter((t) => action('smaug', t) === 'fly-fire').pop()!;
  it('is whole, wings and tail, on a monitor and on a phone from the flight through the sweep', () => {
    expect(swept()).toBeGreaterThan(passage('fire') + 0.1);
    for (let t = 0; t <= swept(); t += 0.004) expectWhole(t);
  });

  it('is whole again as he wheels low, and as he shoots up and falls, until the lake has him', () => {
    // but for the push-in on his breast as the arrow strikes
    for (let t = passage('arrow'); t < 1; t += 0.004) if (seen(t).length && (t < LOOSE || t > WIDE)) expectWhole(t);
  });

  it('comes onto the tile and leaves it only above the top of both screens', () => {
    for (let i = 0; i + 1 < SAMPLES.length; i++) {
      const [a, b] = [SAMPLES[i], SAMPLES[i + 1]];
      if (onTile(at('smaug', a)) === onTile(at('smaug', b))) continue;
      const t = onTile(at('smaug', a)) ? a : b;
      for (const aspect of SCREENS) {
        expect(body('smaug', t).every((p) => screen(p, t, aspect).down < 0), `at ${t} on ${aspect.toFixed(2)}`).toBe(true);
      }
    }
  });

  it('flies the whole time, never standing on anything', () => {
    for (const t of SAMPLES) expect(at('smaug', t).aloft, `at ${t}`).toBe(true);
  });
});

describe('out of the north', () => {
  it('comes south from beyond the town, and his fire is the glow people see', () => {
    expect(at('smaug', 0).z).toBeLessThan(-6);
    expect(at('smaug', passage('fire')).z).toBeGreaterThan(at('smaug', 0).z + 2);
    const glow = during(passage('warning'), passage('fire')).filter((t) => action('smaug', t) === 'fly-fire');
    expect(glow.length * 0.0005 * D).toBeGreaterThan(2);
    expect(during(0, passage('warning')).every((t) => action('smaug', t) === 'fly')).toBe(true);
  });

  it('is answered by Bard, and the bridge goes while men hack at its town end', () => {
    expect(during(passage('warning'), passage('fire')).some((t) => action('bard', t) === 'talk')).toBe(true);
    expect(amount('sink-bridge-planks', passage('warning'))).toBe(0);
    expect(amount('sink-bridge-planks', passage('fire'))).toBe(1);
    const cutting = first((t) => amount('sink-bridge-planks', t) > 0.3);
    const cutters = armies().filter((a) => crowd(a, cutting).action === 'fight' && Math.hypot(crowd(a, cutting).x + 0.7, crowd(a, cutting).z - 0.3) < 0.8);
    expect(cutters.length).toBeGreaterThanOrEqual(2);
    for (const a of cutters) expect(a.weapon, 'hacks with an axe').toBe('axe');
  });
});

describe('the town burns', () => {
  it('catches under his breath, quarter by quarter, all of it before the thrush comes', () => {
    for (const q of QUARTERS) expect(amount(`burn-${q}`, passage('fire')), q).toBe(0);
    for (const q of QUARTERS) {
      const catches = first((t) => amount(`burn-${q}`, t) > 0);
      expect(during(catches - 0.04, catches + 0.02).some((t) => action('smaug', t) === 'fly-fire'), `${q} catches as he breathes`).toBe(true);
      expect(amount(`burn-${q}`, end('bard')), q).toBe(1);
    }
    expect(new Set(QUARTERS.map((q) => first((t) => amount(`burn-${q}`, t) > 0))).size).toBeGreaterThan(3);
  });

  it('has Bard and the archers shoot back', () => {
    expect(during(passage('fire'), passage('bard')).some((t) => action('bard', t) === 'fight')).toBe(true);
    const shooting = armies().filter((a) => during(passage('fire'), passage('bard')).some((t) => crowd(a, t).action === 'fight'));
    expect(shooting.length).toBeGreaterThanOrEqual(2);
    // (the two at the bridge fight it with their axes before the arrows start)
    const archers = shooting.filter((a) => a.weapon !== 'axe');
    expect(archers.length).toBeGreaterThanOrEqual(2);
    for (const a of archers) expect(a.weapon, 'draws a bow').toBe('bow');
  });

  it('sees the Master off in his gilded boat, seated in it, by the time Bard stands alone', () => {
    const m = at('the-master', passage('bard'));
    expect(m.action).toBe('sit');
    expect(Math.abs(m.x - BOAT.x)).toBeLessThan(BOAT.halfX);
    expect(Math.abs(m.z - BOAT.z)).toBeLessThan(BOAT.halfZ);
    // the boat floats on the water, and its plank is `seat` above that
    expectSeated(scene, ['the-master'], passage('bard'), 1, { body: 'tallfolk', height: BOAT.seat });
    expect(at('the-master', 1).y).toBeCloseTo(sitY(BOAT.seat, 'tallfolk', scaleOf('the-master')), 2);
  });

  it('sends townsfolk into the lake, up to their shoulders and never through the bed or the pool he falls in', () => {
    const swimmers = armies().filter((a) => crowd(a, passage('bard')).y < -0.5);
    expect(swimmers.length).toBeGreaterThanOrEqual(3);
    for (const a of swimmers) {
      for (const t of during(passage('fire'), 1)) {
        const s = crowd(a, t);
        if (s.y > -0.5) continue;
        expect(ground(s.x, s.z), `over water at ${t} (${s.x.toFixed(2)}, ${s.z.toFixed(2)})`).toBeCloseTo(WATER, 1);
        expect(s.y, `on or above the bed at ${t}`).toBeGreaterThanOrEqual(BED);
        expect(s.x > POOL.x0 - 0.5 && s.x < POOL.x1 + 0.5 && s.z > POOL.z0 - 0.5 && s.z < POOL.z1 + 0.5, `clear of the pool at ${t}`).toBe(false);
      }
    }
  });
});

describe('the thrush', () => {
  const perch = () => {
    const b = at('bard', passage('bard')), h = heading('bard', first((t) => t > passage('bard') && action('thrush', t) === 'talk'));
    // his left: a figure facing +z has it at +x
    return { x: b.x + Math.cos(h) * 0.18, z: b.z - Math.sin(h) * 0.18, y: ground(b.x, b.z) + 1.24 };
  };
  it('flies to Bard’s left shoulder, lands, speaks and goes before he shoots', () => {
    const lands = first((t) => t > passage('bard') && action('thrush', t) === 'idle');
    const speaks = first((t) => t > passage('bard') && action('thrush', t) === 'talk');
    expect(lands).toBeLessThan(speaks);
    const p = perch();
    for (const t of during(lands, speaks + 0.03)) {
      const th = at('thrush', t);
      expect(Math.hypot(th.x - p.x, th.z - p.z), `on his shoulder at ${t}`).toBeLessThan(0.06);
      expect(poseHeight(th, ground), `on his shoulder at ${t}`).toBeCloseTo(p.y, 1);
      expect(action('bard', t), `Bard holds still at ${t}`).toBe('idle');
    }
    expect((speaks - lands) * D).toBeGreaterThan(0.5);
    expect(onTile(at('thrush', passage('arrow') + 0.05))).toBe(false);
  });
});

describe('the black arrow', () => {
  /** When an arrow is on Bard's string, from and to, as the stage plays him on a clock of `seconds`. */
  function nocked(seconds: number, from: number, to: number): [number, number][] {
    const inst = instantiate(models.get('bard-black-arrow')!, FIGURE_HEIGHT * scaleOf('bard'));
    const arrow = inst.object.getObjectByName('bow_arrow')!;
    const out: [number, number][] = [];
    let on = false;
    for (let t = from; t < to; t += 0.0001) {
      inst.play(clipLayers(lyingMix(track('bard'), t, seconds), seconds, t, 0));
      const has = arrow.scale.x > 0.5;
      if (has && !on) out.push([t, t]);
      if (has) out[out.length - 1]![1] = t;
      on = has;
    }
    inst.dispose();
    return out;
  }

  it('has the recordings it is checked on', () => {
    expect(CLOCKS.map(([name]) => name).sort()).toEqual(['audio off', 'en', 'es']);
    expect(new Set(CLOCKS.map(([, s]) => s)).size).toBe(3);
  });

  it.each(CLOCKS)('is nocked once, drawn, and loosed as the dragon is there to take it: %s', (_, seconds) => {
    const shots = nocked(seconds, passage('arrow'), 1);
    expect(shots, 'one black arrow, and never another').toHaveLength(1);
    const [[from, to]] = shots as [[number, number]];
    expect(Math.abs(to - LOOSE), `loosed at ${to}`).toBeLessThan(0.0005);
    expect((to - from) * seconds, 'seconds it takes to draw').toBeGreaterThan(1.4);
    // loosed, not put away: the bow is still up, in full, and stays up a moment
    for (const t of [LOOSE, LOOSE + 0.2 / seconds]) expect(lyingMix(track('bard'), t, seconds)).toMatchObject({ action: 'fight', w: 1 });
  });

  it('is on the bow only for the last shot, and the dragon is within it', () => {
    const swap = first((t) => fileOf('bard', t) === 'bard-black-arrow');
    expect(swap).toBeGreaterThan(passage('bard'));
    expect(swap).toBeLessThan(passage('arrow'));
    expect(SAMPLES.filter((t) => t >= swap).every((t) => modelAt(track('bard'), t) === BLACK)).toBe(true);
    const loose = LOOSE;
    expect(loose).toBeGreaterThan(passage('arrow'));
    expect(loose).toBeLessThan(passage('fall'));

    const b = at('bard', loose), s = at('smaug', loose);
    const toBard = { x: b.x - s.x, z: b.z - s.z };
    const off = Math.hypot(toBard.x, toBard.z);
    expect(off, 'within bowshot').toBeLessThan(4.5);
    // and Bard faces him
    const face = heading('bard', loose);
    expect((-toBard.x * Math.sin(face) - toBard.z * Math.cos(face)) / off).toBeGreaterThan(0.9);
  });

  it('is seen to be loosed: no wing of the dragon hangs between Bard and the eye', () => {
    const model = models.get('smaug')!, tris = faces(model);
    for (const t of during(passage('arrow') + 0.13, 0.822).filter((_, i) => i % 4 === 0)) {
      const b = at('bard', t), drawn = FIGURE_HEIGHT * scaleOf('smaug'), to = placement('smaug', t);
      const tall = FIGURE_HEIGHT * scaleOf('bard'), stand = poseHeight(b, ground);
      // his whole height and the width of the drawn bow, as the screen has it
      const points = [0.15, 0.4, 0.65, 0.95].flatMap((up) => [-0.35, 0, 0.35].map((u) => new THREE.Vector3(b.x + u / Math.SQRT2, stand + up * tall, b.z - u / Math.SQRT2)));
      const ray = new THREE.Ray(points[0], EYE), hit = new THREE.Vector3();
      for (const f of [0, 0.25, 0.5, 0.75]) {
        const v = posedBy(model, 'fly', f).all.map((q) => q.p.clone().multiplyScalar(drawn).applyMatrix4(to));
        const covered = points.filter((p) => { ray.origin.copy(p); return tris.some(([i, j, k]) => ray.intersectTriangle(v[i], v[j], v[k], false, hit) !== null); });
        expect(covered.length, `at ${t.toFixed(3)}, ${f}`).toBe(0);
      }
    }
  });
});

describe('the fall', () => {
  const height = (t: number) => poseHeight(at('smaug', t), ground);
  it('shoots him up spouting and puts him into the pool, under the lake', () => {
    const hit = passage('fall');
    const up = during(hit, 1).reduce((a, b) => (height(b) > height(a) ? b : a), hit);
    expect(height(up)).toBeGreaterThan(height(hit) + 1.5);
    expect(during(hit, up).some((t) => action('smaug', t) === 'fly-fire')).toBe(true);
    const under = first((t) => t > up && Math.max(...body('smaug', t).map((p) => p.y)) < WATER);
    expect(under).toBeLessThan(0.97);
    const s = at('smaug', first((t) => t > up && height(t) < WATER));
    expect(s.x > POOL.x0 && s.x < POOL.x1 && s.z > POOL.z0 && s.z < POOL.z1, 'into the open pool').toBe(true);
  });

  it('founders the quarters quickly, so no flame is left under the streets, and raises steam', () => {
    const splash = first((t) => t > passage('fall') && height(t) < WATER);
    for (const q of ['n', 'ne', 'e', 'w', 'hall']) {
      expect(amount(`sink-${q}`, splash - 0.015), `${q} stands until he hits`).toBe(0);
      const from = first((t) => amount(`sink-${q}`, t) > 0);
      const gone = first((t) => amount(`sink-${q}`, t) >= 1);
      expect((gone - from) * D, `${q} founders quickly`).toBeLessThan(2.5);
    }
    expect(amount('burn-steam', splash - 0.015)).toBe(0);
    expect(amount('burn-steam', 1)).toBe(1);
    expectOnPhone(scene, 1, ['bard']);
  });
});

describe('the light', () => {
  /** What falls on a figure (tests/lookBatch1.test.ts's measure), under this place's grade. */
  const lum = (c: string) => { const v = new THREE.Color(c); return 0.2126 * v.r + 0.7152 * v.g + 0.0722 * v.b; };
  it('keeps the figures readable all night', () => {
    for (const t of SAMPLES) {
      const l = graded(lightAt(scene.light, t)!, gradeFor('lake-town'));
      expect(l.hemiIntensity * lum(l.sky) + l.fillIntensity * lum(l.fill) + 0.5 * l.sunIntensity * lum(l.sun), `at ${t}`).toBeGreaterThan(0.8);
    }
  });
});

describe('the figures', () => {
  /** Whether anything of the kit still standing is between a point and the camera. */
  function blocked(p: THREE.Vector3, t: number): string | undefined {
    const gone = new Set([...kitAt(scene.kit, t)].filter(([, a]) => a >= 0.99).map(([part]) => part));
    const ray = new THREE.Raycaster(p, EYE);
    const solid: THREE.Mesh[] = [];
    tile.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      for (let q: THREE.Object3D | null = o; q; q = q.parent) if (gone.has(q.name) || /^(plinth|walk|terrain)$/.test(q.name)) return;
      if ((o.material as THREE.Material).name.startsWith('glow')) return;
      solid.push(o);
    });
    const hit = ray.intersectObjects(solid, false)[0];
    return hit && `${hit.object.parent?.name}/${hit.object.name} at ${hit.point.toArray().map((v) => v.toFixed(2)).join(' ')} from ${p.toArray().map((v) => v.toFixed(2)).join(' ')}`;
  }
  it.each([['bard', 'warning'], ['bard', 'bard'], ['bard', 'arrow'], ['the-master', 'fire'], ['the-master', 'bard']])(
    '%s is in plain sight as the %s passage runs', (id, p) => {
      for (const t of during(passage(p) + 0.03, end(p)).filter((_, i) => i % 40 === 0)) {
        const f = at(id, t);
        // Bard is seen whole, shins and all; the Master sits down in his boat, so his chest
        for (const up of id === 'bard' ? [0.2, 0.6, 0.9] : [0.6]) {
          const point = new THREE.Vector3(f.x, poseHeight(f, ground) + up * FIGURE_HEIGHT * scaleOf(id), f.z);
          expect(blocked(point, t), `${id} at ${t.toFixed(3)}, ${up} up`).toBeUndefined();
        }
      }
    });

  it('crowd nobody: the company of one kind keeps apart from the named and from each other', () => {
    for (const t of during(0, 1).filter((_, i) => i % 4 === 0)) {
      const all = [
        ...armies().map((a, i) => ({ id: `man ${i}`, ...crowd(a, t) })),
        ...['bard', 'the-master'].map((id) => ({ id, ...at(id, t) })),
      ].filter((f) => onTile(f));
      for (let i = 0; i < all.length; i++) {
        for (let j = i + 1; j < all.length; j++) {
          expect(Math.hypot(all[i].x - all[j].x, all[i].z - all[j].z), `${all[i].id} and ${all[j].id} at ${t}`).toBeGreaterThan(0.42);
        }
      }
    }
  });

  it('can be read muted and stand in nobody', () => {
    expectReadable(scene);
    expectNoCrowding(scene, undefined, ground);
  });
});

// --- what the review of PR 455 found -----------------------------------------------------------------

/** When the black arrow has left the string (the `fight` clip), and when it is home. */
const LOOSE = 0.8075;
const HIT = 0.8155;
/** When the shot has drawn back from the arrow in his breast to the whole of him. */
const WIDE = 0.834;

describe('the bare patch, as the arrow flies and lands', () => {
  /** The patch at t: the share of it the eye has, past himself and the town, and how big it is drawn. */
  function patch(t: number, f: number) {
    const d = dragon(t, action('smaug', t), f);
    const town = solids(t, true), caster = new THREE.Raycaster(), ray = new THREE.Ray(), hit = new THREE.Vector3(), n = new THREE.Vector3();
    const shown = d.bare.filter((i) => {
      if (d.tris[i].getNormal(n).dot(EYE) <= 0) return false;
      ray.set(d.tris[i].getMidpoint(new THREE.Vector3()).addScaledVector(EYE, 0.02), EYE);
      if (d.tris.some((o, j) => j !== i && ray.intersectTriangle(o.a, o.b, o.c, false, hit) !== null)) return false;
      caster.set(ray.origin, EYE);
      return caster.intersectObjects(town, false).length === 0;
    });
    return { d, share: shown.length / d.bare.length, points: shown.flatMap((i) => [d.tris[i].a, d.tris[i].b, d.tris[i].c]) };
  }

  it('is turned to the camera and seen, at every beat of his wings', () => {
    for (const t of [LOOSE - 0.012, LOOSE - 0.006, LOOSE, LOOSE + 0.004, HIT]) {
      for (const f of PHASES) expect(patch(t, f).share, `at ${t.toFixed(3)}, ${f}`).toBeGreaterThan(0.6);
    }
  });

  /** How big the patch is drawn at t, in pixels, after checking it is on screen above the caption. */
  function drawn(t: number, aspect: number, wide: number, tall: number, caption: number): number {
    const { points } = patch(t, 0.25);
    const where = `at ${t.toFixed(3)} on ${wide}×${tall}`;
    expect(points.length, `the patch is seen at all ${where}`).toBeGreaterThan(0);
    const s = points.map((p) => screen(p, t, aspect));
    expect(Math.max(...s.map((q) => Math.abs(q.across))), where).toBeLessThan(0.9);
    expect(Math.min(...s.map((q) => q.down)), where).toBeGreaterThan(0.1);
    expect(Math.max(...s.map((q) => q.down)), `above the caption ${where}`).toBeLessThan(caption);
    const width = ((Math.max(...s.map((q) => q.across)) - Math.min(...s.map((q) => q.across))) * wide) / 2;
    const height = (Math.max(...s.map((q) => q.down)) - Math.min(...s.map((q) => q.down))) * tall;
    return Math.hypot(width, height);
  }

  it('is on screen with Bard, whole and above the caption, as he looses', () => {
    expect(drawn(LOOSE, DESK, 900, 800, CAPTION.desk)).toBeGreaterThan(18);
    expect(drawn(LOOSE, PHONE_ASPECT, 390, 844, CAPTION.phone)).toBeGreaterThan(9);
    const b = at('bard', LOOSE), stand = poseHeight(b, ground), tall = FIGURE_HEIGHT * scaleOf('bard');
    for (const [aspect, caption] of [[DESK, CAPTION.desk], [PHONE_ASPECT, CAPTION.phone]]) {
      const s = [stand, stand + tall].map((y) => screen(new THREE.Vector3(b.x, y, b.z), LOOSE, aspect));
      for (const q of s) {
        expect(Math.abs(q.across)).toBeLessThan(0.92);
        expect(q.down).toBeGreaterThan(0.1);
        expect(q.down, `Bard is above the caption on ${aspect.toFixed(2)}`).toBeLessThan(caption);
      }
    }
  });

  it('fills the eye as the arrow strikes it: the shot closes on it, on a monitor and on a phone', () => {
    expect(drawn(HIT, DESK, 900, 800, CAPTION.desk)).toBeGreaterThan(38);
    expect(drawn(HIT, PHONE_ASPECT, 390, 844, CAPTION.phone)).toBeGreaterThan(20);
  });

  it('faces Bard, with nothing of the dragon between his bow and it', () => {
    for (const t of [LOOSE, HIT - 0.0006]) { // before the arrow stands in the way
      const d = dragon(t, action('smaug', t), 0.25);
      const b = at('bard', LOOSE);
      const bow = new THREE.Vector3(b.x, poseHeight(b, ground) + 0.8 * FIGURE_HEIGHT * scaleOf('bard'), b.z);
      const ray = new THREE.Ray(), hit = new THREE.Vector3(), n = new THREE.Vector3();
      const open = d.bare.filter((i) => {
        const mid = d.tris[i].getMidpoint(new THREE.Vector3());
        const to = bow.clone().sub(mid).normalize();
        if (d.tris[i].getNormal(n).dot(to) <= 0) return false;
        ray.set(mid.addScaledVector(to, 0.02), to);
        return !d.tris.some((o, j) => j !== i && ray.intersectTriangle(o.a, o.b, o.c, false, hit) !== null);
      });
      expect(open.length / d.bare.length, `at ${t.toFixed(3)}`).toBeGreaterThan(0.5);
    }
  });
});

describe('the hit', () => {
  const colour = (c: THREE.Color) => `#${c.getHexString()}`;
  /** The arrow standing in him at t: its faces, its two ends, and the share of it the eye has. */
  function arrow(t: number, f: number) {
    const d = dragon(t, action('smaug', t), f);
    const of = (...hex: string[]) => faces(models.get(fileOf('smaug', t))!).flatMap(([i], n) => (hex.includes(colour(d.all[i].color)) ? [n] : []));
    const middle = (ns: number[]) => new THREE.Box3().setFromPoints(ns.flatMap((n) => [d.tris[n].a, d.tris[n].b, d.tris[n].c])).getCenter(new THREE.Vector3());
    const parts = of(SHAFT, FLETCH), ray = new THREE.Ray(), hit = new THREE.Vector3();
    const town = solids(t, true), caster = new THREE.Raycaster();
    // one point a corner: what stands before it is himself, or the town
    const points = parts.flatMap((n) => [d.tris[n].a, d.tris[n].b, d.tris[n].c]);
    const own = new Set(parts);
    const shown = points.filter((p) => {
      ray.set(p.clone().addScaledVector(EYE, 0.02), EYE);
      if (d.tris.some((o, j) => !own.has(j) && ray.intersectTriangle(o.a, o.b, o.c, false, hit) !== null)) return false;
      caster.set(ray.origin, EYE);
      return caster.intersectObjects(town, false).length === 0;
    });
    return { parts, points, share: shown.length / points.length, bare: middle(d.bare), tail: middle(of(FLETCH)) };
  }

  it('puts the black arrow in him a moment after it is loosed, and it is there for good', () => {
    const struck = first((t) => fileOf('smaug', t) === 'smaug-struck');
    expect(struck).toBeCloseTo(HIT, 3);
    expect((struck - LOOSE) * D, 'seconds in the air').toBeLessThan(0.8);
    expect(SAMPLES.filter((t) => t >= struck).every((t) => fileOf('smaug', t) === 'smaug-struck')).toBe(true);
  });

  it('is the same dragon with an arrow in him: his size, his clips beat for beat, and no other change', () => {
    const plain = models.get('smaug')!, struck = models.get('smaug-struck')!;
    expect(struck.box.min.toArray()).toEqual(plain.box.min.toArray());
    expect(struck.box.max.toArray()).toEqual(plain.box.max.toArray());
    const at = (m: Model) => posedBy(m, 'fly', 0.3).all.filter((v) => ![SHAFT, FLETCH].includes(colour(v.color)) && !v.bone.startsWith('flame'));
    const [a, b] = [at(plain), at(struck)].map((v) => new THREE.Box3().setFromPoints(v.map((q) => q.p)));
    expect(a.min.distanceTo(b.min)).toBeLessThan(0.005);
    expect(a.max.distanceTo(b.max)).toBeLessThan(0.005);
    for (const clip of struck.clips) expect(clip.duration, clip.name).toBeCloseTo(plain.clips.find((c) => c.name === clip.name)!.duration, 3);
  });

  it('stands in the bare patch, pointing back the way it came', () => {
    const { bare, tail } = arrow(HIT, 0.25);
    expect(bare.distanceTo(tail)).toBeGreaterThan(0.5);
    expect(bare.distanceTo(tail)).toBeLessThan(1);
    const b = at('bard', LOOSE), bow = new THREE.Vector3(b.x, ground(b.x, b.z) + 0.8 * FIGURE_HEIGHT * scaleOf('bard'), b.z);
    expect(tail.clone().sub(bare).normalize().dot(bow.sub(bare).normalize())).toBeGreaterThan(0.7);
  });

  it('is plain to see on a monitor and on a phone, at every beat of his wings, for most of a second', () => {
    const held = 0.0115;
    expect(held * Math.min(...CLOCKS.map(([, s]) => s)), 'seconds it is held').toBeGreaterThan(0.85);
    for (const t of [HIT, HIT + 0.004, HIT + 0.008, HIT + held]) {
      for (const f of PHASES) expect(arrow(t, f).share, `seen at ${t.toFixed(4)}, ${f}`).toBeGreaterThan(0.7);
      for (const [aspect, wide, tall, caption, least] of [[DESK, 900, 800, CAPTION.desk, 90], [PHONE_ASPECT, 390, 844, CAPTION.phone, 48]]) {
        const s = arrow(t, 0.25).points.map((p) => screen(p, t, aspect));
        const x = s.map((q) => (q.across * wide) / 2), y = s.map((q) => q.down * tall);
        expect(Math.max(...s.map((q) => Math.abs(q.across)))).toBeLessThan(0.9);
        expect(Math.max(...s.map((q) => q.down)), 'above the caption').toBeLessThan(caption);
        expect(Math.hypot(Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)), `its length on ${wide}×${tall} at ${t.toFixed(4)}`).toBeGreaterThan(least);
      }
    }
  });

  it('makes him flinch', () => {
    const tip = (t: number) => attitudeAt(track('smaug'), t);
    const after = during(HIT, HIT + 0.006);
    expect(Math.max(...after.map((t) => tip(t).pitch)) - tip(HIT).pitch).toBeGreaterThan(8);
  });
});

describe('the fire on the town', () => {
  it('is on each quarter as it catches', () => {
    for (const q of QUARTERS) {
      const part = tile.getObjectByName(`burn-${q}`)!;
      const houses = new THREE.Box3();
      part.traverse((o) => { if (o instanceof THREE.Mesh && !(o.material as THREE.Material).name.startsWith('glow')) houses.union(new THREE.Box3().setFromObject(o)); });
      const catches = first((t) => amount(`burn-${q}`, t) > 0);
      let nearest = Infinity;
      for (const t of during(catches - 0.015, catches + 0.005)) {
        if (action('smaug', t) !== 'fly-fire') continue;
        const d = dragon(t, 'fly-fire', 0);
        for (let i = 0; i < d.v.length; i++) if (d.all[i].bone.startsWith('flame')) nearest = Math.min(nearest, houses.distanceToPoint(d.v[i]));
      }
      expect(nearest, `the flame is this far from ${q} as it catches at ${catches.toFixed(3)}`).toBeLessThan(0.3);
    }
  });
});

describe('the dragon over the roofs', () => {
  it('is never inside one, before the lake takes him', { timeout: 60000 }, () => {
    // until he folds up and drops into the open pool
    for (let t = 0; t < passage('fall') + 0.03; t += 0.004) {
      if (!onTile(at('smaug', t))) continue;
      const v = body('smaug', t), top = over(t);
      const inside = v.filter((p) => p.y > WATER && p.y < highest() && p.y < top(p.x, p.z) - 0.05).length;
      expect(inside / v.length, `of him is under a roof at ${t.toFixed(3)}`).toBeLessThan(0.002);
    }
  });

  it('turns without whipping round', () => {
    const step = 1 / 4000;
    for (let t = 0; t < 1; t += step) {
      const there = (u: number) => onTile(at('smaug', u)) && poseHeight(at('smaug', u), ground) > WATER;
      if (!there(t) || !there(t + step)) continue;
      const turn = Math.atan2(Math.sin(heading('smaug', t + step) - heading('smaug', t)), Math.cos(heading('smaug', t + step) - heading('smaug', t)));
      expect((Math.abs(turn) * 180) / Math.PI / (step * D), `degrees a second at ${t.toFixed(4)}`).toBeLessThan(180);
    }
  });

  it('is not cut off by the side of a phone as he climbs away', () => {
    for (let t = passage('fire'); t < passage('arrow') && seen(t).length; t += 0.004) {
      for (const aspect of SCREENS) {
        const across = seen(t).map((p) => screen(p, t, aspect)).filter((q) => q.down >= 0).map((q) => Math.abs(q.across));
        expect(Math.max(0, ...across), `at ${t.toFixed(3)} on ${aspect.toFixed(2)}`).toBeLessThanOrEqual(1);
      }
    }
  });

  it('turns over as he falls', () => {
    const under = first((t) => t > passage('fall') && Math.max(...body('smaug', t).map((p) => p.y)) < WATER);
    const falling = during(passage('fall'), under).filter((t) => Math.abs(attitudeAt(track('smaug'), t).bank) > 150);
    expect(falling.length * 0.0005 * D, 'seconds on his back').toBeGreaterThan(0.4);
  });
});

describe('the townsfolk and the kit', () => {
  const height = (a: Army, t: number) => { const s = crowd(a, t); return armyHeight(a, t, ground) ?? ground(s.x, s.z); };

  it('go off the quay without dropping in a frame, or sinking through its planks', () => {
    const frame = 1 / (60 * D);
    for (const [n, a] of armies().entries()) {
      for (let t = 0; t + frame < 1; t += frame) {
        expect(Math.abs(height(a, t + frame) - height(a, t)), `man ${n} at ${t.toFixed(4)}`).toBeLessThan(0.12);
        const s = crowd(a, t);
        if (height(a, t) < ground(s.x, s.z) - 0.05) expect(ground(s.x, s.z), `man ${n} is under the planks at ${t.toFixed(4)}`).toBeLessThan(0.1);
      }
    }
  });

  it('keep out of its houses, piles and beams', () => {
    for (const t of during(0, 1).filter((_, i) => i % 4 === 0)) {
      for (const [n, a] of armies().entries()) {
        const s = crowd(a, t);
        if (!onTile(s)) continue;
        const feet = height(a, t);
        // jumping down off the quay he is beside its planks for a moment, never under them
        const jumping = Math.abs(height(a, t + 0.001) - feet) > 0.01;
        for (const [dx, dz] of jumping ? [[0, 0]] : [[0, 0], [0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]]) {
          expect(over(t)(s.x + dx, s.z + dz), `man ${n} has something through him at ${t.toFixed(3)} (${(s.x + dx).toFixed(2)}, ${(s.z + dz).toFixed(2)})`).toBeLessThan(feet + 0.2);
        }
      }
    }
  });
});
