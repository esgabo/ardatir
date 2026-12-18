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
import { FIGURE_HEIGHT } from '../src/scene/figure.ts';
import { kitAt, sinkMatrix } from '../src/scene/kitState.ts';
import { parseModel } from '../src/scene/models.ts';
import { onTile, poseHeight, samplePose } from '../src/timeline.ts';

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

  // A figure's height is the ground under it plus `y`: the river under the wall must not drop it.
  it('takes a figure at its documented height on the stones, over the river too', () => {
    const wrong: string[] = [];
    for (const x of range(WALL.x0 + 0.05, WALL.x1 - 0.05, 0.1)) {
      for (const z of range(WALL.z0 + 0.02, WALL.z1 - 0.02, 0.1)) {
        const top = topOf(WALL_PARTS, x, z)!;
        const feet = height(x, z) + CROWN;
        if (Math.abs(top - feet) > 0.065) wrong.push(`${x.toFixed(2)},${z.toFixed(2)}: feet ${feet.toFixed(2)}, stone ${top.toFixed(2)}`);
      }
    }
    expect(wrong).toEqual([]);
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

describe('the fallen stones', () => {
  it('are a heap, with no hole in its middle', () => {
    const stones = meshesUnder(node('sink-rubble'));
    const bare: string[] = [];
    for (const x of range(3.1, 3.9, 0.2)) {
      for (const z of range(-3.9, -3.5, 0.2)) {
        const ray = new THREE.Raycaster(new THREE.Vector3(x, 3, z), new THREE.Vector3(0, -1, 0));
        if (!ray.intersectObjects(stones, false).length) bare.push(`${x.toFixed(2)},${z.toFixed(2)}`);
      }
    }
    expect(bare).toEqual([]);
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

  it('keeps the arms laid down off the trodden way', () => {
    const points = along(LEDGE, 0.05);
    const near = Math.min(...meshesUnder(node('sink-weapons')).flatMap((m) => {
      const position = m.geometry.getAttribute('position');
      return Array.from({ length: position.count }, (_, i) => {
        const v = new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(m.matrixWorld);
        return Math.min(...points.map((p) => Math.hypot(p.x - v.x, p.z - v.z)));
      });
    }));
    expect(near).toBeGreaterThan(0.32);        // the way is 0.3 to either side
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

  // A medium host is about 2.7 wide and 0.9 deep: the men and Dáin's dwarves stand on this spur.
  it('has a level crest on the eastern spur, broad enough for two hosts side by side', () => {
    const wrong: string[] = [];
    for (const x of range(5.0, 6.8, 0.3)) {
      for (const z of range(-1.6, 1.3, 0.29)) {
        const y = height(x, z);
        if (Math.abs(y - 1.3) > 0.12) wrong.push(`${x.toFixed(2)},${z.toFixed(2)}: ground ${y.toFixed(2)}`);
        const ray = new THREE.Raycaster(new THREE.Vector3(x, 5, z), new THREE.Vector3(0, -1, 0));
        if (!under(ray.intersectObjects(shown(), false)[0].object, 'terrain')) wrong.push(`${x.toFixed(2)},${z.toFixed(2)}: something stands on it`);
      }
    }
    expect(wrong).toEqual([]);
    expect(seen(range(5.0, 6.8, 0.6).flatMap((x) => [-1.4, -0.2, 1.0].map((z) => new THREE.Vector3(x, 1.9, z))))).toEqual([]);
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
    // the pool fills once the builders are up out of its bed, as Bard asks across it
    const filled = passage(id, 'parley') + 0.035;
    for (const t of samples) {
      const a = amounts(id, t);
      if (t <= passage(id, 'wall')) for (const p of [...BUILT, 'sink-rubble', 'sink-rope']) expect(a[p], `${p} at ${t}`).toBe(1);
      if (t >= passage(id, 'parley')) for (const p of WALL_PARTS) expect(a[p], `${p} at ${t}`).toBe(0);
      if (t >= filled) expect(a['sink-pool'], `sink-pool at ${t}`).toBe(0);
      // the heap the wall is built from is used up, and the rope they went up by taken in
      if (t >= passage(id, 'parley')) expect(a['sink-rubble'], `sink-rubble at ${t}`).toBe(1);
      if (t >= filled + 0.01) expect(a['sink-rope'], `sink-rope at ${t}`).toBe(1);
      expect(a['sink-weapons'], `sink-weapons at ${t}`).toBe(1);
    }
    // built course on course
    const half = samples.find((t) => amounts(id, t)['sink-wall-lower'] < 0.5)!;
    expect(amounts(id, half)['sink-wall-crown']).toBeGreaterThan(0.5);
  });

  it('has the wall standing at the parley, the arms laid down while the party is up and the rope for Bilbo', () => {
    const id = 'the-parley-at-the-gate';
    for (const t of samples) {
      const a = amounts(id, t);
      for (const p of BUILT) expect(a[p], `${p} at ${t}`).toBe(0);
      expect(a['sink-rubble'], `${t}`).toBe(1);
      // laid down as the party comes, and taken up again as it goes back with Bilbo
      if (t >= passage(id, 'stone') && t < passage(id, 'bargain')) expect(a['sink-weapons'], `${t}`).toBe(0);
      if (t >= passage(id, 'host')) expect(a['sink-weapons'], `${t}`).toBe(1);
      // the rope is out only while Bilbo goes down it
      if (t < passage(id, 'bargain') || t >= passage(id, 'host')) expect(a['sink-rope'], `${t}`).toBe(1);
    }
    expect(amounts(id, 0)['sink-weapons']).toBe(1);
    expect(samples.some((t) => amounts(id, t)['sink-rope'] === 0), 'the rope is let down').toBe(true);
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

// The kit is solid where it is built: nobody stays in the wall or in the rock. (groundStaging looks
// for faces across a figure's middle, and the inside of a solid block has none.)
describe('nobody inside the Gate', () => {
  const samples = Array.from({ length: 1001 }, (_, i) => i / 1000);
  const characters = new Map(built.index.characters.map((c) => [c.id, c]));
  const FLANKS = [[WALL.x0, BREACH.x0], [BREACH.x1, WALL.x1]] as const;
  const FOOTPRINTS: Record<string, readonly (readonly [number, number])[]> = {
    'sink-wall-lower': FLANKS, 'sink-wall-crown': FLANKS,
    'sink-breach-low': [[BREACH.x0, BREACH.x1]], 'sink-breach-up': [[BREACH.x0, BREACH.x1]],
  };

  /** Every track of every event while it stays put: at rest, or drifting as it fights. Passing through
   *  on the way somewhere is the staging's own (#301, #302, #304). */
  function* staying() {
    for (const id of EVENTS) {
      const e = event(id);
      for (const track of e.tracks) {
        for (const t of samples) {
          const p = samplePose(track, t);
          const fighting = track.keyframes.find((k) => k.t > t)?.action === 'fight';
          if (!onTile(p) || (p.moving && !fighting)) continue;
          const feet = poseHeight(p, height);
          const at = kitAt(e.kit, t);
          // Whoever stands on a part of the wall as it comes up (#301) is on it, not in it.
          const standing = PARTS.filter((part) => (at.get(part) ?? 0) < 0.99
            && !(WALL_PARTS.includes(part) && feet > topAt(part, at.get(part) ?? 0, p.x, p.z) - 0.12));
          yield { id, track, t, p, feet, standing };
        }
      }
    }
  }
  const first = (wrong: Map<string, string>, key: string, what: string) => { if (!wrong.has(key)) wrong.set(key, what); };
  const boxes = new Map<string, THREE.Box3>();
  /** How high the top of a wall part stands over (x, z), gone down as far as `amount` says. */
  function topAt(part: string, amount: number, x: number, z: number): number {
    let box = boxes.get(part);
    if (!box) boxes.set(part, box = new THREE.Box3().setFromObject(node(part)));
    const foot = box.getCenter(new THREE.Vector3()).setY(box.min.y);
    const move = sinkMatrix(part, foot, box.max.y - box.min.y, amount);
    return new THREE.Vector3(x, part === 'sink-wall-lower' || part === 'sink-breach-low' ? CROWN / 2 : CROWN, z).applyMatrix4(move).y;
  }

  it('nobody on the ground stays within a part of the wall that is shown', () => {
    const wrong = new Map<string, string>();
    for (const { id, track, t, p, feet, standing } of staying()) {
      if (feet > CROWN - 0.1 || p.z <= WALL.z0 || p.z >= WALL.z1) continue;
      const part = WALL_PARTS.find((w) => standing.includes(w) && FOOTPRINTS[w].some(([x0, x1]) => p.x > x0 && p.x < x1));
      if (part) first(wrong, `${id}/${track.characterId}`, `${id}: ${track.characterId} ${p.action} at t=${t} (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) in ${part}`);
    }
    expect([...wrong.values()]).toEqual([]);
  });

  it('nobody stays buried in the rock', () => {
    const materials = [...new Set(meshesUnder(tile).map((m) => m.material as THREE.Material))];
    const sides = materials.map((m) => m.side);
    materials.forEach((m) => { m.side = THREE.DoubleSide; });
    // Inside a solid, some way out of it meets a face from behind.
    const ways = [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]].map((v) => new THREE.Vector3(...v));
    const asked = new Map<string, string | undefined>();
    const solids = new Map<string, THREE.Mesh[]>();
    const buriedIn = (at: THREE.Vector3, standing: string[]) => {
      const key = `${at.toArray().map((n) => n.toFixed(2))} ${standing}`;
      if (!asked.has(key)) {
        let meshes = solids.get(`${standing}`);
        if (!meshes) solids.set(`${standing}`, meshes = shown(standing).filter((m) => !isWater(m) && !under(m, 'terrain') && !under(m, 'walk') && !under(m, 'plinth')));
        asked.set(key, ways.map((way) => {
          const hit = new THREE.Raycaster(at, way).intersectObjects(meshes!, false)[0];
          const inside = hit && hit.face!.normal.clone().transformDirection(hit.object.matrixWorld).dot(way) > 0.05;
          return inside ? ((hit.object as THREE.Mesh).material as THREE.Material).name : undefined;
        }).filter(Boolean).slice(1)[0]);      // two ways out at least: an open sheet seen from behind is one
      }
      return asked.get(key);
    };
    const wrong = new Map<string, string>();
    for (const { id, track, t, p, feet, standing } of staying()) {
      const tall = FIGURE_HEIGHT * (characters.get(track.characterId)!.scale ?? 1);
      const of = buriedIn(new THREE.Vector3(p.x, feet + 0.4 * tall, p.z), standing);
      if (of) first(wrong, `${id}/${track.characterId}`, `${id}: ${track.characterId} ${p.action} at t=${t} (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) in ${of}`);
    }
    materials.forEach((m, i) => { m.side = sides[i]; });
    expect([...wrong.values()]).toEqual([]);
  });
});
