// Riding (#339): a mounted figure is astride its beast, not sat on a chair. The clips live in one
// small file per rig (assets/props/riding/) that the site adds to the rider's own model, so no
// event without a rider downloads them. Measured here on the packed models, each rider on their
// own pony, as the staged events have them.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { readGlb } from '../scripts/content/models.ts';
import { RIDE_FILES } from '../src/data/ride.ts';
import type { Beast, EventDetail } from '../src/data/types.ts';
import { beastLayers, BEAST_HEIGHT } from '../src/scene/beastGait.ts';
import { FIGURE_HEIGHT } from '../src/scene/figure.ts';
import { clipFor, lowered, rideLayers } from '../src/scene/modelClips.ts';
import { instantiate, parseModel, rideClips, type Model, type ModelInstance } from '../src/scene/models.ts';
import { modelAt, samplePose } from '../src/timeline.ts';
import { vertices } from './helpers/model.ts';

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const assets = path.join(root, 'assets');

const load = (url: string): Promise<Model> => {
  const b = fs.readFileSync(path.join(assets, url.replace(/^data\/models\//, '')));
  return parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
};

const character = (id: string) => built.index.characters.find((c) => c.id === id)!;
const flies = (b: Beast) => b.keyframes.some((k) => k.action === 'fly');
const ridden = built.details.flatMap((d) => (d.beasts ?? []).filter((b) => b.rider).map((b) => ({ d, b })));
const ground = ridden.filter(({ b }) => !flies(b));

/** Each rider on their beast as an event stages them: one of every different pairing. */
const pairings = [...new Map(ground.map(({ d, b }) => {
  const track = d.tracks.find((t) => t.characterId === b.rider)!;
  const up = track.keyframes.find((k) => k.mounted)!;
  const who = character(b.rider!);
  const model = modelAt(track, up.t) ?? track.model ?? who.model!;
  const mount = modelAt({ characterId: b.id, keyframes: b.keyframes, becomes: b.becomes }, up.t) ?? b.model;
  // How high their feet are above the beast's.
  const y = up.y! - (samplePose({ characterId: b.id, keyframes: b.keyframes }, up.t).y);
  const height = FIGURE_HEIGHT * (who.scale ?? 1);
  return [`${b.rider} ${model} ${mount} ${b.scale ?? 1} ${y}`,
    { name: `${b.rider} in ${d.id}`, ride: b.ride!, model, mount, scale: b.scale ?? 1, y, height }] as const;
})).values()];

/** The rider's model with the riding clips added, posed, standing on its beast. */
async function seated(p: (typeof pairings)[number], action: 'ride' | 'ride-walk' | 'sit', seconds = 0) {
  const [model, ride, mount] = await Promise.all([load(p.model), load(p.ride), load(p.mount)]);
  const rider = instantiate({ ...model, clips: [...model.clips, ...rideClips(model, ride)] }, p.height);
  expect(rider.play([{ action, seconds, w: 1 }]), `${action} on ${p.model}`).toBe(action);
  rider.object.position.y = p.y;
  rider.object.updateMatrixWorld(true);
  const beast = instantiate(mount, BEAST_HEIGHT * p.scale);
  beast.play([{ action: 'idle', seconds: 0, w: 1 }]);
  beast.object.updateMatrixWorld(true);
  return { rider, beast };
}

const joint = (of: ModelInstance, name: string): THREE.Vector3 => {
  const bone = of.object.getObjectByName(name);
  expect(bone, `bone ${name}`).toBeDefined();
  return bone!.getWorldPosition(new THREE.Vector3());
};

/** How far the beast reaches to one side at a height and a place along it (0 where it isn't there). */
function flank(beast: ModelInstance, side: number, y: number, z: number): number {
  const ray = new THREE.Raycaster(new THREE.Vector3(3 * side, y, z), new THREE.Vector3(-side, 0, 0));
  const meshes: THREE.Object3D[] = [];
  beast.object.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
    meshes.push(mesh);
  });
  const hit = ray.intersectObjects(meshes, false)[0];
  return hit ? Math.max(0, hit.point.x * side) : 0;
}

describe('who rides, and with what (#339)', () => {
  it('a rider on a walking beast rides: the build writes `ride` and names the clips of their rig', () => {
    expect(ground.length).toBeGreaterThan(10);
    for (const { d, b } of ground) {
      const kind = character(b.rider!).kind;
      expect(RIDE_FILES[kind], `${kind} has riding clips`).toBeDefined();
      expect(b.ride, `${d.id} ${b.id}`).toBe(`data/models/${RIDE_FILES[kind]}`);
      expect(d.payload.map((f) => f.src), d.id).toContain(b.ride);
      const up = d.tracks.find((t) => t.characterId === b.rider)!.keyframes.filter((k) => k.mounted);
      expect(up.length).toBeGreaterThan(0);
      expect([...new Set(up.map((k) => k.action))], `${d.id} ${b.rider}`).toEqual(['ride']);
      expect(samplePose(d.tracks.find((t) => t.characterId === b.rider)!, up[0].t).action).toBe('ride');
    }
  });

  it('every staged rider of a pony or a horse is among them: the company, Gandalf and Bilbo', () => {
    const who = new Set(ground.map(({ b }) => b.rider));
    for (const id of ['thorin', 'balin', 'dwalin', 'fili', 'kili', 'dori', 'nori', 'ori', 'oin', 'gloin', 'bifur', 'bofur', 'bombur', 'bilbo', 'gandalf']) expect(who, id).toContain(id);
  });

  it('an eagle\'s back is broad and flat: its riders go on sitting, and download nothing more', () => {
    const aloft = ridden.filter(({ b }) => flies(b));
    expect(aloft.length).toBeGreaterThan(0);
    for (const { d, b } of aloft) {
      expect(b.ride).toBeUndefined();
      const up = d.tracks.find((t) => t.characterId === b.rider)!.keyframes.filter((k) => k.mounted);
      expect([...new Set(up.map((k) => k.action))]).toEqual(['sit']);
    }
  });

  it('nobody carried on a walking beast is left on `sit`, however their track was written', () => {
    // Read off what is drawn, not off `mounted`: a staging can write a ride by hand (the way in
    // at the troll gold), and whoever is up on a pony's back is astride it either way.
    const wrong = new Map<string, number>();
    let byHand = 0, byBuild = 0;
    for (const d of built.details) {
      const onFoot = (d.beasts ?? []).filter((b) => !flies(b));
      for (const b of onFoot) {
        const way = { characterId: b.id, keyframes: b.keyframes };
        for (let i = 0; i <= 2000; i++) {
          const t = i / 2000, under = samplePose(way, t);
          for (const track of d.tracks) {
            const p = samplePose(track, t);
            // Up on its back: over it, and well above its feet. Getting down (`walk`) is neither.
            if (Math.hypot(p.x - under.x, p.z - under.z) > 0.1 || p.y - under.y < 0.2) continue;
            if (p.action !== 'sit' && p.action !== 'ride') continue;
            if (p.mounted) byBuild++; else byHand++;
            const clips = b.ride && b.rider === track.characterId;
            const key = `${d.id} ${track.characterId} on ${b.id}`;
            if ((p.action !== 'ride' || !clips || !p.aloft) && !wrong.has(key)) wrong.set(key, t);
          }
        }
      }
    }
    expect([...wrong]).toEqual([]);
    expect(byBuild).toBeGreaterThan(1000);
    expect(byHand, 'the ride in at the troll gold is among them').toBeGreaterThan(100);
  });

  it('nobody without a rider downloads a riding clip', () => {
    for (const d of built.details) {
      if (ground.some((g) => g.d === d)) continue;
      expect(d.payload.filter((f) => f.src.includes('/riding/')), d.id).toEqual([]);
    }
  });
});

describe('the riding clip files', () => {
  const files = Object.values(RIDE_FILES).map((f) => f!);

  it.each(files)('%s has the two clips, no mesh, and is small', (file) => {
    const full = path.join(assets, file);
    expect(fs.statSync(full).size).toBeLessThan(20_000);
    const json = readGlb(full).json!;
    expect(json.meshes ?? []).toEqual([]);
    expect((json.animations as { name: string }[]).map((a) => a.name).sort()).toEqual(['ride', 'ride-walk']);
  });

  it.each(files)('%s walks in the time the pony\'s own walk takes, so the two stay in step', async (file) => {
    const pony = await load('props/pony/pony-bay.glb');
    const walk = (await load(file)).clips.find((c) => c.name === 'ride-walk')!;
    expect(walk.duration).toBeCloseTo(pony.clips.find((c) => c.name === 'walk')!.duration, 2);
  });
});

describe('astride', () => {
  it('has pairings to measure: dwarves, a hobbit and a wizard', () => {
    expect(new Set(pairings.map((p) => p.ride)).size).toBe(3);
  });

  it.each(pairings)('$name sits where `sit` would, so nobody\'s saddle moves', async (p) => {
    const sat = joint((await seated(p, 'sit')).rider, 'hips').y;
    for (const action of ['ride', 'ride-walk'] as const) {
      expect(Math.abs(joint((await seated(p, action)).rider, 'hips').y - sat), action).toBeLessThan(0.03 * p.height);
    }
  });

  it.each(pairings)('$name has a leg down each side of the barrel, outside it', async (p) => {
    for (const action of ['ride', 'ride-walk'] as const) {
      const { rider, beast } = await seated(p, action);
      const hips = joint(rider, 'hips');
      for (const [name, side] of [['L', 1], ['R', -1]] as const) {
        const knee = joint(rider, `shin${name}`), ankle = joint(rider, `foot${name}`);
        // shins down: the ankle is well under the knee, and the knee under the hips
        expect(ankle.y, `${action} ${name}: ankle under the knee`).toBeLessThan(knee.y - 0.08 * p.height);
        expect(knee.y, `${action} ${name}: knee under the hips`).toBeLessThan(hips.y);
        for (const [what, at] of [['knee', knee], ['ankle', ankle]] as const) {
          expect(at.x * side, `${action} ${name}: ${what} outside the flank`).toBeGreaterThan(flank(beast, side, at.y, at.z) - 0.02);
        }
      }
      const feet = vertices(rider.object).filter((v) => /^foot/.test(v.bone));
      const inside = feet.filter((v) => Math.abs(v.p.x) < flank(beast, Math.sign(v.p.x), v.p.y, v.p.z) - 0.015);
      expect(inside.length / feet.length, `${action}: of their feet inside the beast`).toBeLessThan(0.1);
    }
  });

  it.each(pairings)('$name holds the reins: both hands forward and low, close together', async (p) => {
    for (const action of ['ride', 'ride-walk'] as const) {
      const { rider } = await seated(p, action);
      const hips = joint(rider, 'hips'), chest = joint(rider, 'chest'), head = joint(rider, 'head');
      // Gandalf's right hand keeps the staff, out at his side.
      for (const name of p.ride.includes('wizard') ? ['L'] : ['L', 'R']) {
        const hand = joint(rider, `hand${name}`);
        expect(hand.z - hips.z, `${name}: forward`).toBeGreaterThan(0.1 * p.height);
        expect(hand.y, `${name}: above the lap`).toBeGreaterThan(hips.y);
        expect(hand.y, `${name}: under the chin`).toBeLessThan((chest.y + head.y) / 2);
        expect(Math.abs(hand.x), `${name}: in front of them`).toBeLessThan(0.16 * p.height);
      }
    }
  });

  it.each(pairings)('$name keeps their instruments and what they carry out of sight', async (p) => {
    const { rider } = await seated(p, 'ride-walk', 0.3);
    rider.object.traverse((o) => {
      if (/^(instrument|branch|sword|flame)/.test(o.name)) expect(o.getWorldScale(new THREE.Vector3()).length(), o.name).toBeLessThan(0.05);
    });
  });

  it.each(pairings)('$name rises and settles with the walk, and only breathes at a halt', async (p) => {
    const rise = async (action: 'ride' | 'ride-walk', over: number) => {
      const { rider } = await seated(p, action);
      const ys = [];
      for (let i = 0; i < 16; i++) {
        rider.play([{ action, seconds: (over * i) / 16, w: 1 }]);
        rider.object.updateMatrixWorld(true);
        ys.push(joint(rider, 'hips').y);
      }
      return Math.max(...ys) - Math.min(...ys);
    };
    const walking = await rise('ride-walk', 1);
    expect(walking).toBeGreaterThan(0.012);
    expect(walking).toBeLessThan(0.04);
    expect(await rise('ride', 3)).toBeLessThan(0.006);
  });
});

// The cloak against the mount (the review of PR 510): Gandalf's went into the horse's back and
// came out over its quarters. Measured on the cloth's surface, not only its corners, against the
// pony's closed parts (a point is inside when the faces it looks out through say so).

interface Triangle { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; bone: string }

/** Every skinned triangle as it is now, under the bone that carries its first corner. */
function triangles(root: THREE.Object3D): Triangle[] {
  const out: Triangle[] = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    mesh.skeleton.update();
    const index = mesh.geometry.index!, joints = mesh.geometry.getAttribute('skinIndex'), weights = mesh.geometry.getAttribute('skinWeight');
    const at = (i: number) => mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
    const boneOf = (i: number) => {
      let best = 0;
      for (let k = 1; k < 4; k++) if (weights.getComponent(i, k) > weights.getComponent(i, best)) best = k;
      return mesh.skeleton.bones[joints.getComponent(i, best)].name;
    };
    for (let i = 0; i < index.count; i += 3) {
      out.push({ a: at(index.getX(i)), b: at(index.getX(i + 1)), c: at(index.getX(i + 2)), bone: boneOf(index.getX(i)) });
    }
  });
  return out;
}

/** Points all over the cloth: each triangle's corners, edges and inside. */
function cloth(rider: ModelInstance): THREE.Vector3[] {
  return triangles(rider.object).filter((t) => /^cloak/.test(t.bone)).flatMap(({ a, b, c }) => {
    const out = [];
    for (let i = 0; i <= 3; i++) {
      for (let j = 0; j <= 3 - i; j++) {
        out.push(a.clone().multiplyScalar((3 - i - j) / 3).addScaledVector(b, i / 3).addScaledVector(c, j / 3));
      }
    }
    return out;
  });
}

/** Is this point inside the beast? And how far under it is the first of the beast (Infinity: none)? */
function against(body: Triangle[]) {
  const ray = new THREE.Ray();
  const hit = new THREE.Vector3(), normal = new THREE.Vector3();
  return {
    inside(p: THREE.Vector3): boolean {
      // (Askew, so it never runs along an edge of the pony's symmetry.)
      ray.set(p, new THREE.Vector3(0.0137, 1, 0.0071).normalize());
      let out = 0;
      for (const t of body) {
        if (!ray.intersectTriangle(t.a, t.b, t.c, false, hit)) continue;
        out += THREE.Triangle.getNormal(t.a, t.b, t.c, normal).dot(ray.direction) > 0 ? 1 : -1;
      }
      return out > 0;
    },
    below(p: THREE.Vector3): number {
      ray.set(p, new THREE.Vector3(0.0011, -1, 0.0007).normalize());
      let gap = Infinity;
      for (const t of body) if (ray.intersectTriangle(t.a, t.b, t.c, false, hit)) gap = Math.min(gap, p.y - hit.y);
      return gap;
    },
  };
}

/** Every cloaked rider on every model their pony has while they are on it. */
const cloaked = [...new Map(ground.flatMap(({ d, b }) => {
  const track = d.tracks.find((t) => t.characterId === b.rider)!;
  const up = track.keyframes.filter((k) => k.action === 'ride');
  const who = character(b.rider!);
  return up.flatMap((k) => {
    const model = modelAt(track, k.t) ?? track.model ?? who.model!;
    const mount = modelAt({ characterId: b.id, keyframes: b.keyframes, becomes: b.becomes }, k.t) ?? b.model;
    const y = k.y! - samplePose({ characterId: b.id, keyframes: b.keyframes }, k.t).y;
    const height = FIGURE_HEIGHT * (who.scale ?? 1);
    return [[`${b.rider} ${model} ${mount} ${b.scale ?? 1} ${y}`,
      { name: `${b.rider} on ${path.basename(mount)} in ${d.id}`, ride: b.ride!, model, mount, scale: b.scale ?? 1, y, height }] as const];
  });
})).values()];

describe('the cloak and the mount', () => {
  const PHASES = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875];

  it.each(cloaked)('$name: no cloak in the pony, at the halt or at any step', async (p) => {
    const [model, ride, mount] = await Promise.all([load(p.model), load(p.ride), load(p.mount)]);
    const rider = instantiate({ ...model, clips: [...model.clips, ...rideClips(model, ride)] }, p.height);
    const beast = instantiate(mount, BEAST_HEIGHT * p.scale);
    rider.object.position.y = p.y;
    for (const [action, gait] of [['ride', 'idle'], ['ride-walk', 'walk']] as const) {
      for (const phase of PHASES) {
        // Both walk on a cycle of one second (the test above); the halt breathes over three.
        rider.play([{ action, seconds: phase * (action === 'ride' ? 3 : 1), w: 1 }]);
        beast.play([{ action: gait, seconds: phase, w: 1 }]);
        const points = cloth(rider);
        if (!points.length) return; // (no cloak)
        const mounted = against(triangles(beast.object));
        const sunk = points.filter((v) => mounted.inside(v)).length;
        expect(sunk / points.length, `${action} at ${phase}: of the cloak inside the pony`).toBeLessThan(0.005);
      }
    }
  }, 30_000);

  const wizards = cloaked.filter((p) => p.ride.includes('wizard'));

  it.each(wizards)('$name: the long cloak lies over the pony\'s back and hangs behind the saddle', async (p) => {
    const { rider, beast } = await seated(p, 'ride');
    const points = cloth(rider);
    const mounted = against(triangles(beast.object));
    const hips = joint(rider, 'hips');
    const behind = points.filter((v) => v.z < hips.z - 0.2 * p.height);
    expect(behind.length, 'it trails behind them').toBeGreaterThan(200);
    // It rests on what is there: some of it within a finger of the pony or its packs...
    expect(Math.min(...behind.map((v) => mounted.below(v))), 'it touches').toBeLessThan(0.04);
    // ...and falls from there, down past the saddle, not streaming out level behind.
    expect(Math.min(...behind.map((v) => v.y)), 'its hem').toBeLessThan(hips.y - 0.08);
    expect(Math.max(...behind.map((v) => v.y)) - hips.y, 'none of it flies up').toBeLessThan(0.35 * p.height);
  });
});

describe('getting down', () => {
  it.each(cloaked)('$name has their cloak at its own size again, part way and all the way', async (p) => {
    const [model, ride] = await Promise.all([load(p.model), load(p.ride)]);
    const rider = instantiate({ ...model, clips: [...model.clips, ...rideClips(model, ride)] }, p.height);
    const low = rider.object.getObjectByName('cloak_low');
    if (!low) return; // (no cloak: a dwarf)
    const size = () => Math.min(...low.scale.toArray());
    rider.play([{ action: 'ride', seconds: 0, w: 1 }]);
    const gathered = size();
    expect(gathered, 'gathered while they ride').toBeLessThan(0.9);
    rider.play([{ action: 'ride', seconds: 0, w: 0.5 }, { action: 'walk', seconds: 0, w: 0.5 }]);
    expect(size()).toBeGreaterThan(gathered);
    expect(size()).toBeLessThan(1);
    rider.play([{ action: 'walk', seconds: 0, w: 1 }]);
    expect(size()).toBeCloseTo(1, 3);
  });
});

describe('playing it', () => {
  it('a model without the clips sits', () => {
    const sitter = new Set(['idle', 'sit']);
    expect(clipFor('ride', sitter)).toBe('sit');
    expect(clipFor('ride-walk', sitter)).toBe('sit');
    expect(clipFor('ride-walk', new Set(['ride', 'sit']))).toBe('ride');
    expect(lowered('ride', new Set(['ride']))).toBe(false);
    expect(lowered('ride', sitter)).toBe(false);
    expect(lowered('ride', new Set(['idle']))).toBe(true);
    expect(lowered('ride')).toBe(true);
  });

  it('shares a ride between the halt and the walk, as far as the beast is walking', () => {
    const layers = [{ action: 'ride' as const, seconds: 7, w: 1 }];
    expect(rideLayers(layers, { w: 0, seconds: 2 })).toEqual(layers);
    expect(rideLayers(layers, { w: 1, seconds: 2 })).toEqual([{ action: 'ride-walk', seconds: 2, w: 1 }]);
    expect(rideLayers(layers, { w: 0.25, seconds: 2 })).toEqual([{ action: 'ride', seconds: 7, w: 0.75 }, { action: 'ride-walk', seconds: 2, w: 0.25 }]);
    const sitting = [{ action: 'sit' as const, seconds: 7, w: 1 }];
    expect(rideLayers(sitting, { w: 1, seconds: 2 })).toEqual(sitting);
  });

  it('takes the walk from the beast: none while it stands, all of it on the way', () => {
    const d = built.details.find((e) => e.id === 'bilbo-runs-to-the-green-dragon') as EventDetail;
    const beast = d.beasts![0];
    const at = (t: number) => beastLayers(beast, t, d.durationSeconds);
    const gaits = Array.from({ length: 401 }, (_, i) => at(i / 400).gait);
    expect(Math.min(...gaits.map((g) => g.w))).toBe(0);
    expect(Math.max(...gaits.map((g) => g.w))).toBe(1);
  });
});
