// The Front Gate of the Lonely Mountain and the valley before it (#280; The Hobbit ch. 15 and 17): the
// great door in its porch, the wall the dwarves raise across it, the river and the pool, Ravenhill on
// the western spur and the eastern one, and open ground for the hosts. Read from the packed kit, which
// the three stagings (#301, #302, #304) will stand on.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { groundHeight } from '../src/scene/diorama.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { parseModel } from '../src/scene/models.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const KIT = 'assets/kits/erebor/front-gate.glb';
const SET = 'data/models/kits/erebor/front-gate.glb';
const EVENTS = ['the-gathering-of-the-clouds', 'the-parley-at-the-gate', 'battle-of-five-armies'];

// The tile's own numbers (scripts/models/blender/erebor_gate.py, docs/MODELS.md).
const PORCH = { x1: 5.6, z0: -7, z1: -4.95 };
const WALL = { x0: 1.0, x1: 5.6, z0: -4.95, z1: -4.1 };
const CROWN = 1.35;                          // where a figure on the wall stands: its keyframe `y`
const BREACH = { x0: 2.6, x1: 4.4 };
const CULVERT_X = 1.8;
const DOOR = { x0: 2.1, x1: 4.5, top: 2.6 };
const RAVEN = { x0: -6.2, x1: -3.9, z0: 0.9, z1: 3.0, y: 1.5 };   // the flat top of the guard post
const ROAC = { x: -4.2, z: 1.0, top: 1.8 };
const RAMP = [[-4.0, 1.7], [-2.9, 0.4], [-1.5, -0.6]] as const;   // down from Ravenhill to the valley
const RIVER = [[2.35, -6.9], [2.0, -6.0], [1.8, -5.0], [1.8, -4.0], [2.9, -2.7], [2.4, -1.2], [1.5, 0.5], [-0.3, 2.4], [-1.4, 4.4], [-1.4, 6.9]] as const;
const LEDGE = [[-3.4, 6.9], [-2.9, 4.0], [-2.2, 1.2], [-0.9, -0.8], [0.2, -2.0], [0.85, -2.9], [1.05, -3.6], [1.2, -4.0]] as const;
const WALL_PARTS = ['sink-wall-lower', 'sink-wall-crown', 'sink-breach-low', 'sink-breach-up'];
const PARTS = [...WALL_PARTS, 'sink-rubble', 'sink-pool', 'sink-weapons', 'sink-rope'];
/** As the three tellings show it once the wall stands. */
const BUILT = [...WALL_PARTS, 'sink-pool'];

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
/** What is on screen with only `parts` of those a staging switches. */
const shown = (parts: readonly string[] = BUILT) => meshesUnder(tile).filter((m) => {
  const part = PARTS.find((p) => under(m, p));
  return !part || parts.includes(part);
});
const height = (x: number, z: number) => groundHeight(tile, x, z);
const isWater = (m: THREE.Mesh) => (m.material as THREE.Material).name.startsWith('water');

/** The height of the highest water over (x, z), if any. */
function waterAt(x: number, z: number, parts: readonly string[] = BUILT): number | undefined {
  const ray = new THREE.Raycaster(new THREE.Vector3(x, 5, z), new THREE.Vector3(0, -1, 0));
  return ray.intersectObjects(shown(parts).filter(isWater), false)[0]?.point.y;
}
/** The height of the highest face of `parts` over (x, z). */
function topOf(parts: readonly string[], x: number, z: number): number | undefined {
  const ray = new THREE.Raycaster(new THREE.Vector3(x, 8, z), new THREE.Vector3(0, -1, 0));
  return ray.intersectObjects(parts.flatMap((p) => meshesUnder(node(p))), false)[0]?.point.y;
}
/** Points every `step` along a way. */
const along = (way: readonly (readonly [number, number])[], step = 0.25) => way.slice(1).flatMap(([x1, z1], i) => {
  const [x0, z0] = way[i];
  const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / step);
  return Array.from({ length: n + 1 }, (_, k) => ({ x: x0 + ((x1 - x0) * k) / n, z: z0 + ((z1 - z0) * k) / n }));
});

// The diorama looks from the south-east, about 35 degrees down (dioramaStage.ts).
const EL = (35 * Math.PI) / 180;
const TO_CAMERA = new THREE.Vector3(Math.cos(EL) / Math.SQRT2, Math.sin(EL), Math.cos(EL) / Math.SQRT2);
const inTheWay = (at: THREE.Vector3, meshes = shown()) =>
  new THREE.Raycaster(at.clone().addScaledVector(TO_CAMERA, 0.05), TO_CAMERA, 0, 40).intersectObjects(meshes, false)[0];
const seen = (points: THREE.Vector3[]) => points.flatMap((p) => {
  const hit = inTheWay(p);
  return hit ? [`${p.toArray().map((n) => n.toFixed(2))} behind ${(hit.object as THREE.Mesh).parent?.name}/${((hit.object as THREE.Mesh).material as THREE.Material).name}`] : [];
});
const range = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step + 1e-9) + 1 }, (_, i) => from + i * step);

describe('the Front Gate kit', () => {
  it('is the set of all three events and within the kit budget', () => {
    for (const id of EVENTS) expect(event(id).set, id).toBe(SET);
    expect(fs.statSync(path.join(root, KIT)).size).toBeLessThanOrEqual(MODEL_BUDGETS.kits);
  });

  it('has the ground, what is walked on, the parts the three scenes change and two torches', () => {
    for (const n of ['terrain', 'walk', ...PARTS, 'fx-lamp-0', 'fx-lamp-1']) expect(tile.getObjectByName(n), n).toBeDefined();
  });

  it('keeps everything on the tile and above the foot of its cut sides', () => {
    const size = new THREE.Box3().setFromObject(tile, true);
    for (const v of [-size.min.x, size.max.x, -size.min.z, size.max.z]) expect(v).toBeLessThanOrEqual(7.001);
    expect(size.min.y).toBeGreaterThanOrEqual(new THREE.Box3().setFromObject(node('plinth'), true).min.y - 0.001);
  });

  it('has a level floor inside the Gate, behind the wall', () => {
    // east of the river, which runs out of the door down the porch's west side
    for (const x of range(2.8, PORCH.x1 - 0.2, 0.4)) for (const z of range(PORCH.z0 + 0.2, PORCH.z1 - 0.15, 0.4)) {
      expect(Math.abs(height(x, z)), `${x},${z}`).toBeLessThan(0.05);
    }
  });

  it('has a great door at the back of the porch, seen over the wall', () => {
    const door = [2.6, 3.3, 4.0].map((x) => new THREE.Vector3(x, 2.2, -6.8));
    expect(seen(door)).toEqual([]);
    // dark inside it: what a ray from the south meets at head height, between the jambs
    const ray = new THREE.Raycaster(new THREE.Vector3((DOOR.x0 + DOOR.x1) / 2, DOOR.top - 0.5, -5.2), new THREE.Vector3(0, 0, -1));
    const hit = ray.intersectObjects(shown([]), false)[0];
    expect(((hit.object as THREE.Mesh).material as THREE.Material).name).toBe('gate_dark');
  });
});

describe('the wall across the Gate', () => {
  it('has a flat crown, broad enough for two ranks, from one buttress to the other', () => {
    const wrong: string[] = [];
    for (const x of range(WALL.x0 + 0.2, WALL.x1 - 0.2, 0.2)) {
      for (const z of [WALL.z0 + 0.06, (WALL.z0 + WALL.z1) / 2, WALL.z1 - 0.06]) {
        const y = topOf(WALL_PARTS, x, z);
        if (y === undefined || Math.abs(y - CROWN) > 0.06) wrong.push(`${x.toFixed(2)},${z.toFixed(2)}: ${y?.toFixed(2)}`);
      }
    }
    expect(wrong).toEqual([]);
    expect(WALL.z1 - WALL.z0).toBeGreaterThanOrEqual(0.8);
  });

  it('closes the porch: no way through it above the water', () => {
    const open: number[] = [];
    for (const x of range(WALL.x0 + 0.1, WALL.x1 - 0.1, 0.1)) {
      for (const y of [0.6, 1.1]) {
        const ray = new THREE.Raycaster(new THREE.Vector3(x, y, -3.4), new THREE.Vector3(0, 0, -1), 0, 1.7);
        if (!ray.intersectObjects(WALL_PARTS.flatMap((p) => meshesUnder(node(p))), false).length) open.push(x);
      }
    }
    expect(open).toEqual([]);
  });

  it('lets the river out under a low arch in its west end, which stays when the middle is thrown down', () => {
    expect(CULVERT_X).toBeLessThan(BREACH.x0);
    const through = new THREE.Raycaster(new THREE.Vector3(CULVERT_X, 0.08, -3.7), new THREE.Vector3(0, 0, -1), 0, 1.7);
    expect(through.intersectObjects(WALL_PARTS.flatMap((p) => meshesUnder(node(p))), false)).toEqual([]);
    for (const x of [BREACH.x0 + 0.2, (BREACH.x0 + BREACH.x1) / 2, BREACH.x1 - 0.2]) {
      expect(topOf(['sink-breach-up'], x, -4.5), `${x}`).toBeCloseTo(CROWN, 1);
      expect(topOf(['sink-wall-crown'], x, -4.5), `${x}: the flanks leave the breach`).toBeUndefined();
    }
    for (const x of [1.3, 5.0]) expect(topOf(['sink-wall-crown'], x, -4.5), `${x}`).toBeCloseTo(CROWN, 1);
  });

  it('is seen: whoever stands anywhere on the crown is in sight', () => {
    const chests = range(1.3, 5.3, 0.4).flatMap((x) => [-4.75, -4.3].map((z) => new THREE.Vector3(x, CROWN + 0.6, z)));
    expect(seen(chests)).toEqual([]);
  });

  it('has fallen stones in the pool before the breach, low enough to charge over', () => {
    const stones = new THREE.Box3().setFromObject(node('sink-rubble'), true);
    expect(stones.min.x).toBeGreaterThan(BREACH.x0 - 0.5);
    expect(stones.max.x).toBeLessThan(BREACH.x1 + 0.5);
    expect(stones.min.z).toBeGreaterThan(WALL.z1 - 0.05);
    expect(stones.max.y).toBeGreaterThan(0.05);
    expect(stones.max.y).toBeLessThan(0.45);
  });
});

describe('the water', () => {
  it('runs out of the door, under the wall and down the valley to the near edge', () => {
    const dry = along(RIVER).filter((p) => !(p.z > WALL.z0 && p.z < WALL.z1 && Math.abs(p.x - CULVERT_X) > 0.3))
      .filter((p) => waterAt(p.x, p.z) === undefined).map((p) => `${p.x.toFixed(2)},${p.z.toFixed(2)}`);
    expect(dry).toEqual([]);
  });

  it('is shallow enough to wade: a hand over its bed, and not walked on', () => {
    for (const p of along(RIVER).filter((q) => q.z > -4)) {
      const water = waterAt(p.x, p.z)!;
      expect(water - height(p.x, p.z), `${p.x.toFixed(2)},${p.z.toFixed(2)}`).toBeGreaterThan(0.04);
      expect(water - height(p.x, p.z)).toBeLessThan(0.18);
    }
    expect(meshesUnder(node('walk')).some(isWater)).toBe(false);
  });

  it('is dammed into a pool before the wall, which drains to the river when the pool is not shown', () => {
    for (const x of range(2.4, 5.4, 0.6)) for (const z of [-3.9, -3.3]) expect(waterAt(x, z), `${x},${z}`).toBeDefined();
    expect(waterAt(4.8, -3.6, []), 'no pool before the wall is built').toBeUndefined();
  });

  it('leaves a dry path from the near edge up the west bank and along the ledge to the wall', () => {
    const points = along(LEDGE);
    const wet = points.filter((p) => (waterAt(p.x, p.z) ?? -1) > height(p.x, p.z) - 0.005);
    expect(wet.map((p) => `${p.x.toFixed(2)},${p.z.toFixed(2)}`)).toEqual([]);
    const walk = meshesUnder(node('walk'));
    const off = points.filter((p) => !new THREE.Raycaster(new THREE.Vector3(p.x, 5, p.z), new THREE.Vector3(0, -1, 0)).intersectObjects(walk, false).length);
    expect(off.map((p) => `${p.x.toFixed(2)},${p.z.toFixed(2)}`)).toEqual([]);
  });

  it('lays the arms down beside the path and hangs the rope from the wall down to the ledge', () => {
    const arms = new THREE.Box3().setFromObject(node('sink-weapons'), true).getCenter(new THREE.Vector3());
    expect(Math.min(...along(LEDGE).map((p) => Math.hypot(p.x - arms.x, p.z - arms.z)))).toBeLessThan(1);
    expect(waterAt(arms.x, arms.z)).toBeUndefined();
    const rope = new THREE.Box3().setFromObject(node('sink-rope'), true);
    expect(rope.max.y).toBeGreaterThan(CROWN - 0.05);
    expect(rope.min.y).toBeLessThan(0.2);
    expect(Math.abs(rope.min.z - WALL.z1)).toBeLessThan(0.15);
    expect(waterAt((rope.min.x + rope.max.x) / 2, rope.max.z)).toBeUndefined();
  });
});

describe('the spurs and the valley floor', () => {
  it('has a flat top on Ravenhill, broad enough for the company, with Roäc’s stone on it', () => {
    const wrong: string[] = [];
    for (const x of range(RAVEN.x0, RAVEN.x1, 0.3)) {
      for (const z of range(RAVEN.z0, RAVEN.z1, 0.3)) {
        const y = height(x, z);
        if (Math.abs(y - RAVEN.y) > 0.12) wrong.push(`${x.toFixed(2)},${z.toFixed(2)}: ${y.toFixed(2)}`);
      }
    }
    expect(wrong).toEqual([]);
    const ray = new THREE.Raycaster(new THREE.Vector3(ROAC.x, 5, ROAC.z), new THREE.Vector3(0, -1, 0));
    expect(ray.intersectObjects(shown(), false)[0].point.y).toBeCloseTo(ROAC.top, 1);
    expect(seen(range(RAVEN.x0, RAVEN.x1, 0.5).map((x) => new THREE.Vector3(x, RAVEN.y + 0.6, 2.2)))).toEqual([]);
  });

  it('has a way down from it that can be walked, to the valley floor', () => {
    const h = along(RAMP).map((p) => height(p.x, p.z));
    expect(h[0]).toBeGreaterThan(RAVEN.y - 0.2);
    expect(Math.abs(h.at(-1)!)).toBeLessThan(0.15);
    h.slice(1).forEach((y, i) => expect(Math.abs(y - h[i]), `step ${i}`).toBeLessThan(0.22));
  });

  it('keeps the eastern spur low beside the wall and raises it further south', () => {
    for (const x of [5.9, 6.4]) for (const z of [-4.6, -3.8]) expect(height(x, z), `${x},${z}`).toBeLessThan(0.85);
    expect(height(6.6, -0.5)).toBeGreaterThan(0.8);
    expect(Math.abs(height(6.4, 3.8))).toBeLessThan(0.15);
  });

  it('leaves the valley floor and its far mouth open for the hosts', () => {
    const open: [number, number][] = [[-3, -5], [-4, -4], [-1.5, -5.5], [-0.5, -3], [0, 1], [3.5, -1], [4, 1.5], [3, 3], [6, 4], [0.5, 4], [-4.5, -5.5]];
    for (const [x, z] of open) {
      expect(Math.abs(height(x, z)), `${x},${z}`).toBeLessThan(0.2);
      expect(seen([new THREE.Vector3(x, 0.5, z)]), `${x},${z}`).toEqual([]);
    }
  });
});

// The parts start shown (docs/MODELS.md): a staging that forgets one tells the story wrong.
describe('the Gate as the three scenes stage it', () => {
  const samples = Array.from({ length: 201 }, (_, i) => i / 200);
  const passage = (id: string, p: string) => event(id).narration.find((n) => n.id === p)!.t;
  const amounts = (id: string, t: number) => {
    const at = kitAt(event(id).kit, t);
    return Object.fromEntries(PARTS.map((p) => [p, at.get(p) ?? 0])) as Record<string, number>;
  };

  it('has no wall and no pool at the Gathering until the dwarves build it', () => {
    const id = 'the-gathering-of-the-clouds';
    for (const t of samples) {
      const a = amounts(id, t);
      if (t <= passage(id, 'wall')) for (const p of BUILT) expect(a[p], `${p} at ${t}`).toBe(1);
      if (t >= passage(id, 'parley')) for (const p of BUILT) expect(a[p], `${p} at ${t}`).toBe(0);
      for (const p of ['sink-rubble', 'sink-weapons', 'sink-rope']) expect(a[p], `${p} at ${t}`).toBe(1);
    }
    // built course on course
    const half = samples.find((t) => amounts(id, t)['sink-wall-lower'] < 0.5)!;
    expect(amounts(id, half)['sink-wall-crown']).toBeGreaterThan(0.5);
  });

  it('has the wall standing at the parley, the arms laid down as the party comes and the rope for Bilbo', () => {
    const id = 'the-parley-at-the-gate';
    for (const t of samples) {
      const a = amounts(id, t);
      for (const p of BUILT) expect(a[p], `${p} at ${t}`).toBe(0);
      expect(a['sink-rubble'], `${t}`).toBe(1);
      if (t >= passage(id, 'stone')) expect(a['sink-weapons'], `${t}`).toBe(0);
      if (t < passage(id, 'bargain')) expect(a['sink-rope'], `${t}`).toBe(1);
      if (t >= passage(id, 'host')) expect(a['sink-rope'], `${t}`).toBe(0);
    }
    expect(amounts(id, 0)['sink-weapons']).toBe(1);
  });

  it('has the breach thrown down into the pool when Thorin charges', () => {
    const id = 'battle-of-five-armies';
    const charge = passage(id, 'charge');
    for (const t of samples) {
      const a = amounts(id, t);
      for (const p of ['sink-wall-lower', 'sink-wall-crown', 'sink-pool']) expect(a[p], `${p} at ${t}`).toBe(0);
      for (const p of ['sink-breach-low', 'sink-breach-up']) {
        if (t <= charge) expect(a[p], `${p} at ${t}`).toBe(0);
        if (t >= charge + 0.08) expect(a[p], `${p} at ${t}`).toBe(1);
      }
      if (t <= charge) expect(a['sink-rubble'], `${t}`).toBe(1);
      if (t >= charge + 0.08) expect(a['sink-rubble'], `${t}`).toBe(0);
      expect(a['sink-weapons'], `${t}`).toBe(1);
      expect(a['sink-rope'], `${t}`).toBe(1);
    }
  });
});
