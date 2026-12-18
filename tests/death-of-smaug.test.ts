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
import { armyHeadings, sampleArmy } from '../src/scene/armies.ts';
import { framingAt, HALF_HEIGHT, PHONE_ASPECT, PHONE_CHROME, zoomForShot } from '../src/scene/framing.ts';
import { gradeFor, graded } from '../src/scene/grade.ts';
import { heightField } from '../src/scene/ground.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { lightAt } from '../src/scene/lighting.ts';
import { instantiate, parseModel, type Model } from '../src/scene/models.ts';
import { FIGURE_HEIGHT, sitY } from '../src/scene/seats.ts';
import { headingAt, modelAt, onTile, poseHeight, samplePose } from '../src/timeline.ts';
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
const SCREENS = [MONITOR, PHONE_ASPECT];
const SAMPLES = Array.from({ length: 2001 }, (_, i) => i / 2000);
const D = scene.durationSeconds;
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
  for (const [id, file] of [['smaug', 'smaug'], ['bard', 'bard'], ['bard', 'bard-black-arrow']]) models.set(file, await loadCharacter(id, file));
});

// --- what the screen shows ----------------------------------------------------------------------

/** Where a point lands in the shot at t on a window of `aspect`: across in half-widths, down in heights from the top. */
function screen(p: THREE.Vector3, t: number, aspect: number) {
  const shot = framingAt(scene.camera, t)!;
  const zoom = zoomForShot(shot, aspect);
  const halfAcross = (HALF_HEIGHT * aspect) / zoom, halfUp = HALF_HEIGHT / zoom;
  const dx = p.x - shot.x, dz = p.z - shot.z;
  const u = (dx - dz) / Math.SQRT2, v = -(dx + dz) / Math.sqrt(6) + p.y * Math.sqrt(2 / 3);
  return { across: u / halfAcross, down: 0.5 - v / (2 * halfUp) };
}

const poses = new Map<string, THREE.Vector3[]>();
/** A figure's body (never its fire) as it stands on the tile at t, through a whole beat of its clip. */
function body(id: string, t: number): THREE.Vector3[] {
  const p = at(id, t), h = heading(id, t), drawn = FIGURE_HEIGHT * scaleOf(id);
  const feet = poseHeight(p, ground), file = fileOf(id, t);
  const model = models.get(file)!;
  const clip = model.clips.some((c) => c.name === p.action) ? p.action : 'idle';
  const key = `${file} ${clip}`;
  if (!poses.has(key)) {
    poses.set(key, [0, 0.25, 0.5, 0.75].flatMap((f) => posedBy(model, clip, f).all.filter((v) => !v.bone.startsWith('flame')).map((v) => v.p.clone())));
  }
  const c = Math.cos(h), s = Math.sin(h);
  return poses.get(key)!.map((q) => new THREE.Vector3(p.x + drawn * (q.x * c + q.z * s), feet + drawn * q.y, p.z + drawn * (q.z * c - q.x * s)));
}

/** What of Smaug can be seen at t: nothing off the tile (the stage hides him), nothing under the lake. */
const seen = (t: number) => (onTile(at('smaug', t)) ? body('smaug', t).filter((p) => p.y > WATER) : []);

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
    expect(top, where).toBeGreaterThanOrEqual(aspect === MONITOR ? 0 : PHONE_CHROME.top);
    expect(foot, where).toBeLessThanOrEqual(aspect === MONITOR ? 1 : 1 - PHONE_CHROME.bottom);
  }
}

// --- the scene ------------------------------------------------------------------------------------
describe('the cast', () => {
  it('is Bard, the Master, Smaug and the thrush, with townsfolk and archers as men of Lake-town', () => {
    expect(scene.tracks.map((t) => t.characterId).sort()).toEqual(['bard', 'smaug', 'the-master', 'thrush']);
    expect(armies().length).toBeGreaterThanOrEqual(8);
    expect(armies().every((a) => a.faction === 'men-of-lake-town' && a.size === 'one' && a.unarmed)).toBe(true);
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
    for (let t = passage('arrow'); t < 1; t += 0.004) if (seen(t).length) expectWhole(t);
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
  /** When the nocked arrow of the model Bard wears leaves the string, read off the clip. */
  function looses(file: string, from: number, to: number): number[] {
    const inst = instantiate(models.get(file)!, FIGURE_HEIGHT * scaleOf('bard'));
    let arrow: THREE.Object3D | undefined;
    inst.object.traverse((o) => { if (o.name === 'bow_arrow') arrow = o; });
    const out: number[] = [];
    let drawn = false;
    for (let t = from; t < to; t += 0.0002) {
      inst.pose(action('bard', t), t, D);
      const has = arrow!.scale.x > 0.5;
      if (drawn && !has && action('bard', t) === 'fight') out.push(t);
      drawn = has && action('bard', t) === 'fight';
    }
    inst.dispose();
    return out;
  }

  it('is on the bow only for the last shot, loosed once, and the dragon is there to take it', () => {
    const swap = first((t) => fileOf('bard', t) === 'bard-black-arrow');
    expect(swap).toBeGreaterThan(passage('bard'));
    expect(swap).toBeLessThan(passage('arrow'));
    expect(SAMPLES.filter((t) => t >= swap).every((t) => modelAt(track('bard'), t) === BLACK)).toBe(true);
    const shots = looses('bard-black-arrow', swap, 1);
    expect(shots).toHaveLength(1);
    const [loose] = shots;
    expect(loose).toBeGreaterThan(passage('arrow'));
    expect(loose).toBeLessThan(passage('fall'));

    const b = at('bard', loose), s = at('smaug', loose), h = heading('smaug', loose);
    const toBard = { x: b.x - s.x, z: b.z - s.z };
    const off = Math.hypot(toBard.x, toBard.z);
    expect(off, 'within bowshot').toBeLessThan(4.5);
    // Smaug's left is toward Bard: he wheels past with that side of his breast to him.
    expect((toBard.x * Math.cos(h) - toBard.z * Math.sin(h)) / off).toBeGreaterThan(0.6);
    // and Bard faces him
    const face = heading('bard', loose);
    expect((-toBard.x * Math.sin(face) - toBard.z * Math.cos(face)) / off).toBeGreaterThan(0.9);
  });

  it('is seen to be loosed: no wing of the dragon hangs between Bard and the eye', () => {
    const EL = (35 * Math.PI) / 180;
    const eye = new THREE.Vector3(Math.cos(EL) / Math.SQRT2, Math.sin(EL), Math.cos(EL) / Math.SQRT2);
    const model = models.get('smaug')!, tris = faces(model);
    for (const t of during(passage('arrow') + 0.13, 0.822).filter((_, i) => i % 4 === 0)) {
      const b = at('bard', t), s = at('smaug', t), h = heading('smaug', t), drawn = FIGURE_HEIGHT * scaleOf('smaug');
      const feet = poseHeight(s, ground), c = Math.cos(h), n = Math.sin(h);
      const tall = FIGURE_HEIGHT * scaleOf('bard'), stand = poseHeight(b, ground);
      // his whole height and the width of the drawn bow, as the screen has it
      const points = [0.15, 0.4, 0.65, 0.95].flatMap((up) => [-0.35, 0, 0.35].map((u) => new THREE.Vector3(b.x + u / Math.SQRT2, stand + up * tall, b.z - u / Math.SQRT2)));
      const ray = new THREE.Ray(points[0], eye), hit = new THREE.Vector3();
      for (const f of [0, 0.25, 0.5, 0.75]) {
        const v = posedBy(model, 'fly', f).all.map((q) => new THREE.Vector3(s.x + drawn * (q.p.x * c + q.p.z * n), feet + drawn * q.p.y, s.z + drawn * (q.p.z * c - q.p.x * n)));
        const covered = points.filter((p) => { ray.origin.copy(p); return tris.some(([i, j, k]) => ray.intersectTriangle(v[i], v[j], v[k], false, hit) !== null); });
        expect(covered.length, `at ${t.toFixed(3)}, ${f}`).toBe(0);
      }
    }
  });
});

describe('the fall', () => {
  const height = (t: number) => poseHeight(at('smaug', t), ground);
  it('shoots him up spouting, turns him over and puts him into the pool, under the lake', () => {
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
    const EL = (35 * Math.PI) / 180;
    const ray = new THREE.Raycaster(p, new THREE.Vector3(Math.cos(EL) / Math.SQRT2, Math.sin(EL), Math.cos(EL) / Math.SQRT2));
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
    const DRY = -0.5;
    for (const t of during(0, 1).filter((_, i) => i % 4 === 0)) {
      const all = [
        ...armies().map((a, i) => ({ id: `man ${i}`, ...crowd(a, t) })),
        ...['bard', 'the-master'].map((id) => ({ id, ...at(id, t) })),
      ].filter((f) => onTile(f));
      for (let i = 0; i < all.length; i++) {
        for (let j = i + 1; j < all.length; j++) {
          if ((all[i].y < DRY) !== (all[j].y < DRY)) continue;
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
