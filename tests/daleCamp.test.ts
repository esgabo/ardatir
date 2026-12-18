// The camp of men and elves among the ruins of Dale (#281; The Hobbit ch. 16 and 18): broken walls, the
// watch fires, the Elvenking's and Bard's tents, the low stone the Arkenstone is set down on, and the
// tent where Thorin lies, its roof lifted. Read from the packed kit, which the two stagings
// (#303, #305) will stand on.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { groundHeight } from '../src/scene/diorama.ts';
import { FIGURE_HEIGHT } from '../src/scene/figure.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { lightAt, LIGHTS } from '../src/scene/lighting.ts';
import { parseModel } from '../src/scene/models.ts';
import { SWEEP } from '../src/scene/sweep.ts';
import { liftOf, revealAt } from '../src/scene/reveal.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const KIT = 'assets/kits/dale/dale-camp.glb';
const SET = 'data/models/kits/dale/dale-camp.glb';
const EVENTS = ['the-arkenstone', 'thorins-farewell'];

// The tile's own numbers (scripts/models/blender/dale.py, docs/MODELS.md).
const FIRE = { x: -1.4, z: 0.4 };
const STONE = { x: -2.3, z: 1.7, top: 0.3 };         // where the Arkenstone is set down
const SEAT = { x: 3.0, z: 1.4, top: 0.3 };           // where Bilbo sits alone and weeps
const PALLET = { x: 4.25, z: -3.0, halfX: 0.36, halfZ: 0.76, top: 0.16 };
const ARMOUR = { x: 4.75, z: -2.25 };
const NOTCH = { x: 4.955, z: -3.45 };                // the gap in the axe's edge
const SOCKET = 4.77;                                  // the haft and socket lie west of this
const BILBO_BY_THORIN = { x: 3.3, z: -2.1 };         // where the farewell stands him
// The way in from the Mountain at the far edge, and the way Bilbo is carried in from the west.
const MOUNTAIN_PATH = [[1.0, -6.9], [0.7, -5.2], [0.3, -3.2], [-0.4, -1.4], [-0.9, -0.5]] as const;
const WEST_PATH = [[-6.9, -2.0], [-5.0, -1.8], [-2.8, -1.5], [-0.4, -1.4]] as const;
const RIVER = [[3.7, -6.9], [4.9, -5.6], [6.0, -3.6], [6.1, -0.8], [5.5, 1.8], [4.4, 3.8], [3.0, 5.2], [2.45, 6.9]] as const;
const LAMPS = 4;
const PARTS = ['sink-after', 'sink-arkenstone', 'sink-blanket'];

const event = (id: string) => built.details.find((d) => d.id === id)!;
let tile: THREE.Group;

beforeAll(async () => {
  const bytes = fs.readFileSync(path.join(root, KIT));
  tile = new THREE.Group();
  tile.add((await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene);
  tile.updateMatrixWorld(true);
});

const node = (name: string) => {
  const o = tile.getObjectByName(name);
  if (!o) throw new Error(`no node ${name}`);
  return o;
};
const under = (o: THREE.Object3D, name: string): boolean => o.name === name || (!!o.parent && under(o.parent, name));
const meshesUnder = (o: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  o.traverse((c) => { if ((c as THREE.Mesh).isMesh) out.push(c as THREE.Mesh); });
  return out;
};
/** What is on screen without the parts named. */
const without = (...gone: string[]) => meshesUnder(tile).filter((m) => !gone.some((p) => under(m, p)));
const height = (x: number, z: number) => groundHeight(tile, x, z);
const material = (m: THREE.Object3D) => ((m as THREE.Mesh).material as THREE.Material).name;

/** The highest face of `meshes` over (x, z). */
function topOf(x: number, z: number, meshes = without()): THREE.Intersection | undefined {
  return new THREE.Raycaster(new THREE.Vector3(x, 8, z), new THREE.Vector3(0, -1, 0)).intersectObjects(meshes, false)[0];
}
const along = (way: readonly (readonly [number, number])[], step = 0.25) => way.slice(1).flatMap(([x1, z1], i) => {
  const [x0, z0] = way[i];
  const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / step);
  return Array.from({ length: n + 1 }, (_, k) => ({ x: x0 + ((x1 - x0) * k) / n, z: z0 + ((z1 - z0) * k) / n }));
});
const range = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step + 1e-9) + 1 }, (_, i) => from + i * step);
const spot = (x: number, y: number, z: number) => new THREE.Vector3(x, height(x, z) + y, z);

// The diorama looks from the south-east, about 35 degrees down (dioramaStage.ts).
const EL = (35 * Math.PI) / 180;
const TO_CAMERA = new THREE.Vector3(Math.cos(EL) / Math.SQRT2, Math.sin(EL), Math.cos(EL) / Math.SQRT2);
const hidden = (points: THREE.Vector3[], meshes: THREE.Mesh[]) => points.flatMap((p) => {
  const hit = new THREE.Raycaster(p.clone().addScaledVector(TO_CAMERA, 0.05), TO_CAMERA, 0, 40).intersectObjects(meshes, false)[0];
  return hit ? [`${p.toArray().map((n) => n.toFixed(2))} behind ${hit.object.parent?.name}/${material(hit.object)}`] : [];
});

describe('the Dale camp kit', () => {
  it('is the set of both events and within the kit budget', () => {
    for (const id of EVENTS) expect(event(id).set, id).toBe(SET);
    expect(fs.statSync(path.join(root, KIT)).size).toBeLessThanOrEqual(MODEL_BUDGETS.kits);
  });

  it('has the ground, what is walked on, the tent\'s cover, the parts a scene changes, the hearth and the watch lamps', () => {
    const names = ['terrain', 'walk', 'cover-tent', ...PARTS, 'fx-fire', 'fx-lamp-stone',
      ...Array.from({ length: LAMPS }, (_, k) => `fx-lamp-${k}`)];
    for (const n of names) expect(tile.getObjectByName(n), n).toBeDefined();
    expect(under(node('fx-lamp-stone'), 'sink-arkenstone'), 'its light goes with it').toBe(true);
  });

  it('keeps everything on the tile and above the foot of its cut sides', () => {
    const size = new THREE.Box3().setFromObject(tile, true);
    for (const v of [-size.min.x, size.max.x, -size.min.z, size.max.z]) expect(v).toBeLessThanOrEqual(7.001);
    expect(size.min.y).toBeGreaterThanOrEqual(new THREE.Box3().setFromObject(node('plinth'), true).min.y - 0.001);
  });

  it('has ruins of walls taller than a man on the far sides, and nothing that tall toward the camera', () => {
    // A man here is about 1.5 (Bard, 1.85 x 0.82): the far walls rise well over that.
    const far = [...range(-6.9, -0.4, 0.15).flatMap((x) => range(-6.9, -6.0, 0.15).map((z) => [x, z])),
      ...range(-6.9, -6.3, 0.15).flatMap((x) => range(-6.0, -3.0, 0.15).map((z) => [x, z]))];
    const tops = far.map(([x, z]) => topOf(x, z)!.point.y - height(x, z));
    expect(Math.max(...tops)).toBeGreaterThan(1.6);
    expect(tops.filter((h) => h > 0.6).length).toBeGreaterThan(20);
    // The near half: only tents and low footings, so the camera sees over them.
    const near = range(-6.8, 6.8, 0.2).flatMap((x) => range(3.0, 6.9, 0.2).map((z) => [x, z]));
    const nearTops = near.map(([x, z]) => topOf(x, z)!.point.y - height(x, z));
    expect(Math.max(...nearTops)).toBeLessThan(1.1);
  });

  it('keeps the paths level and walked on, from the Mountain\'s edge and from the west', () => {
    const walk = meshesUnder(node('walk'));
    for (const way of [MOUNTAIN_PATH, WEST_PATH]) {
      const off = along(way).filter((p) => !topOf(p.x, p.z, walk)).map((p) => `${p.x.toFixed(2)},${p.z.toFixed(2)}`);
      expect(off).toEqual([]);
      for (const p of along(way)) expect(Math.abs(height(p.x, p.z)), `${p.x.toFixed(2)},${p.z.toFixed(2)}`).toBeLessThan(0.08);
    }
  });

  it('keeps the paths and the fire\'s open ground clear of anything built', () => {
    const blocked = [...along(MOUNTAIN_PATH), ...along(WEST_PATH)].filter((p) => {
      const hit = topOf(p.x, p.z)!;
      return hit.point.y - height(p.x, p.z) > 0.04;
    });
    expect(blocked.map((p) => `${p.x.toFixed(2)},${p.z.toFixed(2)}`)).toEqual([]);
  });

  it('has the river running down the east side, edge to edge, in its bed and not walked on', () => {
    const water = meshesUnder(tile).filter((m) => material(m).startsWith('water'));
    for (const p of along(RIVER)) {
      const hit = topOf(p.x, p.z, water);
      expect(hit, `${p.x.toFixed(2)},${p.z.toFixed(2)}`).toBeDefined();
      expect(hit!.point.y - height(p.x, p.z)).toBeGreaterThan(0.04);
    }
    expect(meshesUnder(node('walk')).some((m) => material(m).startsWith('water'))).toBe(false);
  });

  it('burns the camp\'s fire as the hearth, with flames on it and lamps at the watch fires', () => {
    const fire = node('fx-fire').getWorldPosition(new THREE.Vector3());
    expect(Math.hypot(fire.x - FIRE.x, fire.z - FIRE.z)).toBeLessThan(0.1);
    expect(fire.y - height(FIRE.x, FIRE.z)).toBeGreaterThan(0.2);
    expect(meshesUnder(tile).some((m) => material(m) === 'glow-fire')).toBe(true);
    const lamps = Array.from({ length: LAMPS }, (_, k) => node(`fx-lamp-${k}`).getWorldPosition(new THREE.Vector3()));
    // spread over the camp, not all on one side
    expect(Math.max(...lamps.map((l) => l.x)) - Math.min(...lamps.map((l) => l.x))).toBeGreaterThan(5);
    expect(Math.max(...lamps.map((l) => l.z)) - Math.min(...lamps.map((l) => l.z))).toBeGreaterThan(5);
    // seen from the camera, round the fire where Bard and the Elvenking stand
    expect(hidden([spot(FIRE.x, 0.25, FIRE.z)], without().filter((m) => !material(m).startsWith('glow-fire')))).toEqual([]);
  });

  it('has the low stone the Arkenstone is set down on, in sight of the camera, with the stone resting on it', () => {
    const bare = without('sink-arkenstone');
    for (const [dx, dz] of [[0, 0], [0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]]) {
      const hit = topOf(STONE.x + dx, STONE.z + dz, bare)!;
      expect(hit.point.y - height(STONE.x, STONE.z), `${dx},${dz}`).toBeCloseTo(STONE.top, 1);
    }
    const gem = new THREE.Box3().setFromObject(node('sink-arkenstone'), true);
    expect(gem.min.y - height(STONE.x, STONE.z)).toBeCloseTo(STONE.top, 1);
    expect(Math.hypot(gem.getCenter(new THREE.Vector3()).x - STONE.x, gem.getCenter(new THREE.Vector3()).z - STONE.z)).toBeLessThan(0.15);
    expect(meshesUnder(node('sink-arkenstone')).map(material)).toContain('glow-stone');
    expect(hidden([spot(STONE.x, STONE.top + 0.2, STONE.z)], bare)).toEqual([]);
  });

  it('has Thorin\'s tent closed over with its cover on, and open to the camera with it lifted', () => {
    const lifted = without('cover-tent');
    for (const x of [PALLET.x - 0.2, PALLET.x, PALLET.x + 0.2]) for (const z of [PALLET.z - 0.5, PALLET.z, PALLET.z + 0.5]) {
      expect(under(topOf(x, z)!.object, 'cover-tent'), `roof over ${x},${z}`).toBe(true);
      expect(under(topOf(x, z, lifted)!.object, 'cover-tent')).toBe(false);
    }
    // Where Thorin lies, where Bilbo and Gandalf stand, and his arms: seen once the roof is off.
    const points = [
      ...range(PALLET.z - 0.6, PALLET.z + 0.6, 0.3).map((z) => spot(PALLET.x, PALLET.top + 0.3, z)),
      spot(3.45, 0.5, -2.55), spot(3.45, 0.9, -2.55), spot(3.2, 1.2, -1.2), spot(ARMOUR.x, 0.15, ARMOUR.z),
    ];
    expect(hidden(points, lifted)).toEqual([]);
  });

  it('has a pallet in the tent long enough for Thorin to lie on, with his armour on the floor', () => {
    const tall = FIGURE_HEIGHT * built.index.characters.find((c) => c.id === 'thorin')!.scale!;
    const wrong: string[] = [];
    for (const x of range(PALLET.x - 0.2, PALLET.x + 0.2, 0.1)) {
      for (const z of range(PALLET.z - tall / 2, PALLET.z + tall / 2, 0.1)) {
        const hit = topOf(x, z, without('cover-tent'))!;
        const y = hit.point.y - height(x, z);
        if (Math.abs(y - PALLET.top) > 0.07 || !under(hit.object, 'sink-after')) wrong.push(`${x.toFixed(2)},${z.toFixed(2)}: ${y.toFixed(2)}`);
      }
    }
    expect(wrong).toEqual([]);
    expect(2 * PALLET.halfZ).toBeGreaterThan(tall);
    const armour = new THREE.Box3(new THREE.Vector3(ARMOUR.x - 0.35, 0.01, ARMOUR.z - 0.35), new THREE.Vector3(ARMOUR.x + 0.35, 0.5, ARMOUR.z + 0.35));
    const there = meshesUnder(node('sink-after')).some((m) => {
      const position = m.geometry.getAttribute('position');
      const v = new THREE.Vector3();
      return Array.from({ length: position.count }, (_, i) => v.fromBufferAttribute(position, i).applyMatrix4(m.matrixWorld).clone()).some((p) => armour.containsPoint(p));
    });
    expect(there).toBe(true);
  });

  it('has the notched axe on open floor beside the pallet, seen with the tent open', () => {
    // The blade is the one pale, cool steel in the part (the mail and the helm are darker, dented).
    const blade: THREE.Triangle[] = [];
    for (const m of meshesUnder(node('sink-after'))) {
      const position = m.geometry.getAttribute('position'), colour = m.geometry.getAttribute('color');
      const index = m.geometry.index!;
      for (let i = 0; i < index.count; i += 3) {
        const ids = [0, 1, 2].map((k) => index.getX(i + k));
        const [r, g, b] = [0, 1, 2].map((c) => colour.getComponent(ids[0], c));
        if (g < 0.4 || b < r) continue;
        const [p, q, w] = ids.map((v) => new THREE.Vector3().fromBufferAttribute(position, v).applyMatrix4(m.matrixWorld));
        blade.push(new THREE.Triangle(p, q, w));
      }
    }
    expect(blade.length, 'a blade').toBeGreaterThan(0);
    // Clear of the pallet, on the floor, and out of the way of where Bilbo stands.
    for (const v of blade.flatMap((f) => [f.a, f.b, f.c])) {
      const at = v.toArray().map((n) => n.toFixed(2)).join();
      expect(v.x > PALLET.x + PALLET.halfX + 0.03 || Math.abs(v.z - PALLET.z) > PALLET.halfZ + 0.03, `${at} in the pallet`).toBe(true);
      expect(v.y - height(v.x, v.z), `${at} on the floor`).toBeLessThan(0.12);
      expect(Math.hypot(v.x - BILBO_BY_THORIN.x, v.z - BILBO_BY_THORIN.z), `${at} under Bilbo`).toBeGreaterThan(0.6);
    }
    // Large enough to read, with its notch: steel either side of it and floor in it.
    const up = blade.filter((f) => f.getNormal(new THREE.Vector3()).y > 0.9);
    expect(up.reduce((sum, f) => sum + f.getArea(), 0)).toBeGreaterThan(0.06);
    const steelAt = (x: number, z: number) => up.some((f) => f.containsPoint(new THREE.Vector3(x, f.a.y, z)));
    expect([steelAt(NOTCH.x, NOTCH.z - 0.1), steelAt(NOTCH.x, NOTCH.z), steelAt(NOTCH.x, NOTCH.z + 0.1)]).toEqual([true, false, true]);
    // Seen from the staged angle and from as far round as a drag turns the tile (scene/sweep.ts).
    const samples = up.flatMap((f) => {
      const mid = f.getMidpoint(new THREE.Vector3());
      return [mid, ...[f.a, f.b, f.c].map((v) => v.clone().lerp(mid, 0.15))].map((v) => v.add(new THREE.Vector3(0, 0.002, 0)));
    }).filter((v) => v.x > SOCKET);                  // the head beyond its own haft and socket
    expect(samples.length).toBeGreaterThan(8);
    const open = without('cover-tent');
    for (const turn of [-SWEEP, 0, SWEEP]) {
      const view = TO_CAMERA.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), turn);
      const behind = samples.filter((v) => new THREE.Raycaster(v, view, 0, 40).intersectObjects(open, false).length > 0);
      expect(behind.length / samples.length, `hidden, turned ${turn}`).toBeLessThan(0.1);
    }
  });

  it('has a flat stone outside, away from the fire, for Bilbo to sit on, in sight', () => {
    for (const [dx, dz] of [[0, 0], [0.15, 0], [-0.15, 0], [0, 0.15], [0, -0.15]]) {
      const hit = topOf(SEAT.x + dx, SEAT.z + dz, without('sink-blanket'))!;
      expect(hit.point.y - height(SEAT.x, SEAT.z), `${dx},${dz}`).toBeCloseTo(SEAT.top, 1);
    }
    expect(Math.hypot(SEAT.x - FIRE.x, SEAT.z - FIRE.z)).toBeGreaterThan(3);
    expect(hidden([spot(SEAT.x, 0.6, SEAT.z)], without())).toEqual([]);
  });
});

describe('the two scenes key the camp', () => {
  const samples = Array.from({ length: 201 }, (_, i) => i / 200);
  const passage = (id: string, p: string) => event(id).narration.find((n) => n.id === p)!.t;
  const amounts = (id: string, t: number) => {
    const at = kitAt(event(id).kit, t);
    return Object.fromEntries(PARTS.map((p) => [p, at.get(p) ?? 0])) as Record<string, number>;
  };

  it('has no tent made up for Thorin the night of the Arkenstone, and the stone only once Bilbo gives it', () => {
    const id = 'the-arkenstone';
    const gift = passage(id, 'gift');
    for (const t of samples) {
      const a = amounts(id, t);
      expect(a['sink-after'], `${t}`).toBe(1);
      expect(a['sink-blanket'], `${t}`).toBe(1);
      // set down within the passage that says so (tests/the-arkenstone.test.ts has the instant)
      if (t <= gift) expect(a['sink-arkenstone'], `${t}`).toBe(1);
      if (t >= passage(id, 'gandalf')) expect(a['sink-arkenstone'], `${t}`).toBe(0);
      expect(liftOf(revealAt(event(id).reveal, t), 'tent'), `${t}`).toBe(0);
    }
  });

  it('has Thorin\'s pallet and arms at the farewell, no Arkenstone, and his roof lifted while we are with him', () => {
    const id = 'thorins-farewell';
    for (const t of samples) {
      const a = amounts(id, t);
      expect(a['sink-after'], `${t}`).toBe(0);
      expect(a['sink-arkenstone'], `${t}`).toBe(1);
      // it closes on him once Bilbo has gone out (tests/thorins-farewell.test.ts has the instant)
      if (t >= passage(id, 'words') - 0.01 && t <= passage(id, 'grief') + 0.05) expect(liftOf(revealAt(event(id).reveal, t), 'tent'), `${t}`).toBe(1);
      if (t <= passage(id, 'grief')) expect(a['sink-blanket'], `${t}`).toBe(0);
    }
    expect(amounts(id, 1)['sink-blanket']).toBe(1);
  });

  it('keeps the brief\'s hours: dusk into night for the Arkenstone, morning into evening for the farewell', () => {
    const at = (id: string, t: number) => lightAt(event(id).light, t);
    expect(at('the-arkenstone', 0)).toEqual(LIGHTS.dusk);
    expect(at('the-arkenstone', passage('the-arkenstone', 'night') + 0.1)).toEqual(LIGHTS.night);
    expect(at('the-arkenstone', passage('the-arkenstone', 'gift') + 0.05)).toEqual(LIGHTS.feast);       // by the fire, with faces lit (#303)
    expect(at('thorins-farewell', 0)).toEqual(LIGHTS.morning);
    expect(at('thorins-farewell', passage('thorins-farewell', 'words'))).toEqual(LIGHTS.day);
    expect(at('thorins-farewell', 1)).toEqual(LIGHTS.evening);
  });
});
