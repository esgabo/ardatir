// The Elvenking's halls, cellars and water-gate (#275; The Hobbit ch. 8-9): one kit for two events.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { heightField } from '../src/scene/ground.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { revealAt } from '../src/scene/reveal.ts';
import { clipLayers, GAIT_PACE } from '../src/scene/modelClips.ts';
import { instantiate, parseModel } from '../src/scene/models.ts';
import { FIGURE_HEIGHT } from '../src/scene/seats.ts';
import { actionMix, headingAt, modelAt, onTile, poseHeight, samplePose, strideSeconds } from '../src/timeline.ts';
import { loadCharacter } from './helpers/model.ts';
import { halfWidth } from './helpers/width.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const details = built.details;
const KIT = 'assets/kits/elvenking-halls/elvenkings-halls.glb';
const SET = 'data/models/kits/elvenking-halls/elvenkings-halls.glb';
const SAMPLES = Array.from({ length: 1001 }, (_, i) => i / 1000);

describe("the Elvenking's halls kit", () => {
  const events = ['prisoners-of-the-elvenking', 'barrels-out-of-bond'].map((id) => details.find((d) => d.id === id)!);

  it('is both events’ set and within the kit budget', () => {
    for (const e of events) expect(e.set).toBe(SET);
    expect(fs.statSync(path.join(root, KIT)).size).toBeLessThanOrEqual(MODEL_BUDGETS.kits);
  });

  it('has the nodes the staging names: terrain, walk, three lids, the doors, the parts that burn and sink', async () => {
    const bytes = fs.readFileSync(path.join(root, KIT));
    const tile = (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene;
    const names = new Set<string>();
    tile.traverse((o) => names.add(o.name));
    for (const n of ['terrain', 'walk', 'cover-hall', 'cover-cells', 'cover-cellar', 'door-great', 'burn-brazier-a', 'burn-brazier-b', 'burn-brazier-c', 'sink-keys']) {
      expect(names.has(n), n).toBe(true);
    }
  });

  it('lights all three braziers for both events, and has the keys on the captain’s belt until Bilbo takes them', () => {
    for (const e of events) {
      for (const p of ['burn-brazier-a', 'burn-brazier-b', 'burn-brazier-c']) expect(kitAt(e.kit, 0.5).get(p)).toBe(1);
    }
    const barrels = events[1];
    expect(kitAt(barrels.kit, 0.05).get('sink-keys') ?? 0).toBe(0);
    expect(kitAt(barrels.kit, 0.99).get('sink-keys') ?? 0).toBe(1);
    expect(SAMPLES.some((t) => (kitAt(barrels.kit, t).get('sink-keys') ?? 0) > 0)).toBe(true);
  });

  // The brief's action is in the cells and the cellar, and the diorama looks from the south-east at
  // 35° (ART.md lesson 4: `inFrame` passes a figure behind a wall). So from a standing dwarf's chest a
  // line to the camera must meet nothing the kit builds (its lids are lifted by both stagings).
  // The return of `cells()` once sat above Thorin's straw and east-wall curb, so neither was in the kit.
  it("builds Thorin's cell straw and its camera-side curb", async () => {
    const bytes = fs.readFileSync(path.join(root, KIT));
    const tile = (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene;
    tile.updateMatrixWorld(true);
    const inBox = (x0: number, x1: number, z0: number, z1: number, height: (y: number) => boolean) => {
      let n = 0;
      tile.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || o.name.startsWith('cover-')) return;
        const pos = m.geometry.getAttribute('position');
        const v = new THREE.Vector3();
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          if (v.x > x0 && v.x < x1 && v.z > z0 && v.z < z1 && height(v.y)) n++;
        }
      });
      return n;
    };
    // The curb is 0.12 thick at x 6.55, 2.6 long: some vertex lies on its outer face at the rim.
    expect(inBox(6.49, 6.61, -4.7, -2.1, () => true)).toBeGreaterThan(8);
    // The straw: a flat slab 1.1 by 1.2 at x 6.0, whose corners lie inside this box.
    expect(inBox(5.4, 6.6, -4.05, -2.75, () => true)).toBeGreaterThan(8);
  });

  it('lets the camera see into every cell and over the cellar floor: nothing stands in the line of sight', async () => {
    const bytes = fs.readFileSync(path.join(root, KIT));
    const tile = (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene;
    tile.updateMatrixWorld(true);
    const solid: THREE.Object3D[] = [];
    tile.children.forEach((o) => { if (!o.name.startsWith('cover-') && o.name !== 'walk' && !o.name.startsWith('door')) solid.push(o); });
    const ground = new THREE.Raycaster();
    const floorAt = (x: number, z: number) => {
      const walk: THREE.Object3D[] = [];
      tile.traverse((o) => { if (o.name === 'terrain' || o.name === 'walk') walk.push(o); });
      ground.set(new THREE.Vector3(x, 10, z), new THREE.Vector3(0, -1, 0));
      return ground.intersectObjects(walk, true)[0]?.point.y ?? NaN;
    };
    const el = (35 * Math.PI) / 180;
    const toCamera = new THREE.Vector3(Math.cos(el) / Math.SQRT2, Math.sin(el), Math.cos(el) / Math.SQRT2);
    const ray = new THREE.Raycaster();
    // A cell's barred front is thin: a figure behind it is seen between the bars, so a station is hidden
    // only when every one of a few lines across its width is stopped (a wall stops them all).
    const across = new THREE.Vector3(1, 0, -1).normalize();
    const blocked = (x: number, z: number, up = 0.8) => [-0.2, -0.1, 0, 0.1, 0.2].every((o) => {
      ray.set(new THREE.Vector3(x + across.x * o, floorAt(x, z) + up, z + across.z * o), toCamera);
      ray.far = 6;
      return ray.intersectObjects(solid, true).length > 0;
    });
    const stations: [string, number, number][] = [];
    for (let k = 0; k < 6; k++) {
      const x = 0.3 + 0.8 * k + 0.4;
      stations.push([`north cell ${k}`, x, -4.6], [`south cell ${k}`, x, -2.2]);
    }
    stations.push(['Thorin’s cell', 5.9, -3.4]);
    // The king's audience (#293): the twelve before his chair (the staging's three rows) and the king himself,
    // seen over the row of pillars nearer the camera, which stands pier-high for that reason. The king's
    // station is his lap, a seat's height (the dais top plus 0.46) above the floor and a little more.
    for (const x of [-2.65, -3.95, -4.6]) for (const z of [-3.7, -3.05, -2.4]) stations.push([`audience ${x},${z}`, x, z]);
    for (const [x, z] of [[0.6, 1.6], [2.0, 2.2], [3.0, 1.6], [4.4, 2.4], [1.4, 2.6]]) stations.push([`cellar ${x},${z}`, x, z]);
    const hidden = stations.filter(([, x, z]) => blocked(x, z)).map(([n]) => n);
    expect(hidden).toEqual([]);
    // From his chest, and from a standing dwarf's head, the audience is clear as well, and so is the king in his chair.
    expect(stations.filter(([n, x, z]) => n.startsWith('audience') && blocked(x, z, 0.4)).map(([n]) => n)).toEqual([]);
    expect([['king', -3.6, -5.35, 0.75], ['king’s lap', -3.6, -5.2, 0.55]].filter(([, x, z, up]) => blocked(x as number, z as number, up as number)).map(([n]) => n)).toEqual([]);
  });
});

// The cellar's and the cells' lids are still shut through the gates and the audience, and stood so high
// that they were a dark mass in front of the hall, hiding a quarter of its floor from the camera (#461).
describe('the lids in front of the hall (#461)', () => {
  const LIDS = ['cover-cells', 'cover-cellar'];
  const tileOf = async () => {
    const bytes = fs.readFileSync(path.join(root, KIT));
    const tile = (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene;
    tile.updateMatrixWorld(true);
    return { tile, lids: LIDS.map((n) => tile.getObjectByName(n)!) };
  };
  /** The top of whichever of the two lids lies over (x, z), looking down. */
  const topOf = (lids: THREE.Object3D[]) => {
    const ray = new THREE.Raycaster(), seen = new Map<string, number | undefined>();
    return (x: number, z: number) => {
      const key = `${x.toFixed(2)},${z.toFixed(2)}`;
      if (!seen.has(key)) {
        ray.set(new THREE.Vector3(x, 20, z), new THREE.Vector3(0, -1, 0));
        seen.set(key, ray.intersectObjects(lids, true)[0]?.point.y);
      }
      return seen.get(key);
    };
  };

  it('the camera sees the whole hall over them, a standing figure’s middle everywhere on its floor', async () => {
    const { tile, lids } = await tileOf();
    const el = (35 * Math.PI) / 180;
    const toCamera = new THREE.Vector3(Math.cos(el) / Math.SQRT2, Math.sin(el), Math.cos(el) / Math.SQRT2);
    const ray = new THREE.Raycaster();
    ray.far = 8;
    const ground = heightField(tile.getObjectByName('terrain')!, tile.getObjectByName('walk')!);
    const hidden: string[] = [];
    for (let x = -6; x <= -1; x += 0.25) for (let z = -5.9; z <= -0.6; z += 0.25) {
      ray.set(new THREE.Vector3(x, ground(x, z)! + 0.9, z), toCamera);
      if (ray.intersectObjects(lids, true).length) hidden.push(`${x},${z.toFixed(2)}`);
    }
    expect(hidden.length, hidden.slice(0, 5).join(' ')).toBe(0);
  }, 30_000);

  // Lowering a lid must not let anything under it through: that would be a hole in the rock.
  it('nothing the kit builds under them stands through them', async () => {
    const { tile, lids } = await tileOf();
    const top = topOf(lids);
    const through = new Map<string, string>();
    const v = new THREE.Vector3();
    for (const part of tile.children.filter((o) => !o.name.startsWith('cover-'))) part.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const at = o.geometry.getAttribute('position');
      for (let i = 0; i < at.count; i++) {
        v.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld);
        const lid = top(v.x, v.z);
        if (lid !== undefined && v.y > lid + 0.02 && !through.has(part.name)) through.set(part.name, `${v.x.toFixed(2)},${v.y.toFixed(2)},${v.z.toFixed(2)} over ${lid.toFixed(2)}`);
      }
    });
    expect([...through]).toEqual([]);
  }, 30_000);

  it('nobody under a shut one has their head through it', async () => {
    const { tile, lids } = await tileOf();
    const top = topOf(lids);
    const ground = heightField(tile.getObjectByName('terrain')!, tile.getObjectByName('walk')!);
    const bad: string[] = [];
    for (const id of ['prisoners-of-the-elvenking', 'barrels-out-of-bond']) {
      const scene = details.find((d) => d.id === id)!;
      for (let i = 0; i <= 400; i++) {
        const t = i / 400, open = revealAt(scene.reveal, t);
        for (const tr of scene.tracks) {
          const p = samplePose(tr, t);
          if (!onTile(p)) continue;
          const lid = top(p.x, p.z);
          const name = lids.find((l) => new THREE.Raycaster(new THREE.Vector3(p.x, 20, p.z), new THREE.Vector3(0, -1, 0)).intersectObject(l, true).length)?.name;
          if (lid === undefined || (open[name!.slice('cover-'.length)] ?? 0) > 0) continue;
          const head = poseHeight(p, (x, z) => ground(x, z) ?? 0) + 0.9 * FIGURE_HEIGHT * (built.index.characters.find((c) => c.id === tr.characterId)!.scale ?? 1);
          if (head > lid) bad.push(`${id}: ${tr.characterId} at ${t} (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
        }
      }
    }
    expect(bad.slice(0, 4)).toEqual([]);
  }, 60_000);
});

// Every dwarf going in or out of a cell went through its bars: the open way was 0.36 of a tile and a
// dwarf is up to 0.58 wide (#445). Both are read off what the site loads: the packed kit and the models.
describe("the cells' doorways (#445)", () => {
  const DWARVES = ['thorin', 'balin', 'dwalin', 'fili', 'kili', 'dori', 'nori', 'ori', 'oin', 'gloin', 'bifur', 'bofur', 'bombur'];
  const FLOOR = 0.5;                       // every floor indoors (elvenking.py)
  const scaleOf = (id: string) => built.index.characters.find((c) => c.id === id)!.scale ?? 1;

  /** The passage, the cells either side of it and Thorin's; and the bank at the south end of the bridge. */
  const PLACES = [new THREE.Box2(new THREE.Vector2(-0.9, -5.45), new THREE.Vector2(6.7, -1.35)), new THREE.Box2(new THREE.Vector2(-4.6, 5.3), new THREE.Vector2(-2.4, 6.6))];
  const near = (objects: THREE.Object3D[]) => {
    const kept: number[] = [];
    const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const reach = PLACES.map((p) => p.clone().expandByScalar(0.5));
    for (const object of objects) object.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const at = o.geometry.getAttribute('position'), index = o.geometry.index;
      for (let i = 0; i < (index?.count ?? at.count); i += 3) {
        corners.forEach((c, k) => c.fromBufferAttribute(at, index ? index.getX(i + k) : i + k).applyMatrix4(o.matrixWorld));
        const box = new THREE.Box2().setFromPoints(corners.map((c) => new THREE.Vector2(c.x, c.z)));
        if (reach.some((r) => r.intersectsBox(box))) kept.push(...corners.flatMap((c) => [c.x, c.y, c.z]));
      }
    });
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(kept, 3));
    return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  };

  const tileOf = async () => {
    const bytes = fs.readFileSync(path.join(root, KIT));
    const tile = (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene;
    tile.updateMatrixWorld(true);
    tile.traverse((o) => { if (o instanceof THREE.Mesh) for (const m of [o.material].flat()) m.side = THREE.DoubleSide; });
    // only the stone and iron round the places looked at: a ray asks every triangle of a mesh it is given
    const solid = near(tile.children.filter((o) => !/^(cover-|walk|burn-|door|sink-)/.test(o.name)));
    const leaves = tile.children.filter((o) => o.name.startsWith('sink-door-'));
    const ground = heightField(tile.getObjectByName('terrain')!, tile.getObjectByName('walk')!);
    return { solid, leaves, floorAt: (x: number, z: number) => ground(x, z) ?? 0 };
  };

  it('each open way, Thorin’s included, is wider than the widest dwarf', async () => {
    const { solid, leaves } = await tileOf();
    const widest = 2 * Math.max(...(await Promise.all(DWARVES.map((id) => halfWidth(id, scaleOf(id), 9)))));
    expect(leaves).toHaveLength(13);
    const ray = new THREE.Raycaster();
    ray.far = 0.3;
    const narrow: string[] = [];
    for (const leaf of leaves) {
      // the leaf lies across its doorway: walk along it, looking through from one side to the other
      const box = new THREE.Box3().setFromObject(leaf), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
      const along = size.x > size.z ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
      const through = new THREE.Vector3(along.z, 0, along.x);
      let run = 0, clear = 0;
      for (let k = -60; k <= 60; k++) {
        const stopped = [0.2, 0.35, 0.6, 0.9, 1.1].some((up) => {
          ray.set(new THREE.Vector3(c.x, FLOOR + up, c.z).addScaledVector(along, k / 100).addScaledVector(through, -0.15), through);
          return ray.intersectObject(solid).length > 0;
        });
        run = stopped ? 0 : run + 0.01;
        clear = Math.max(clear, run);
      }
      if (clear <= widest) narrow.push(`${leaf.name}: ${clear.toFixed(2)} for a dwarf ${widest.toFixed(2)} wide`);
    }
    expect(narrow).toEqual([]);
  }, 30_000);

  // Two finishes on one plane flicker as the camera moves: black strips came and went on Thorin's posts
  // where the iron jambs stood inside the stone, face on face (the review of PR 447). Every box the kit
  // builds stands square to the tile, so only faces square to it are asked about.
  it('no two finishes share a face among the cells and their doors', async () => {
    const bytes = fs.readFileSync(path.join(root, KIT));
    const tile = (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene;
    tile.updateMatrixWorld(true);
    type Face = { finish: string; corners: [number, number][] };
    const planes = new Map<string, Face[]>();
    tile.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      for (let of: THREE.Object3D | null = o; of; of = of.parent) if (/^(cover-|walk|burn-|terrain|door)/.test(of.name)) return;
      const at = o.geometry.getAttribute('position'), index = o.geometry.index, paint = o.geometry.getAttribute('color');
      for (let i = 0; i < (index?.count ?? at.count); i += 3) {
        const ids = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
        const [a, b, c] = ids.map((id) => new THREE.Vector3().fromBufferAttribute(at, id).applyMatrix4(o.matrixWorld));
        const middle = a.clone().add(b).add(c).divideScalar(3);
        if (!PLACES[0].containsPoint(new THREE.Vector2(middle.x, middle.z))) continue;
        const normal = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
        const axis = ([0, 1, 2] as const).find((k) => Math.abs(normal.getComponent(k)) > 0.999);
        if (axis === undefined || (axis === 1 && normal.y < 0)) continue;                 // (nobody looks up at the floor)
        const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
        const finish = `#${(o.material as THREE.MeshStandardMaterial).color.getHexString()}${paint ? `/${[paint.getX(ids[0]), paint.getY(ids[0]), paint.getZ(ids[0])].map((n) => n.toFixed(3))}` : ''}`;
        const key = `${'xyz'[axis]}${normal.getComponent(axis) > 0 ? '+' : '-'} ${a.getComponent(axis).toFixed(3)}`;
        if (!planes.has(key)) planes.set(key, []);
        planes.get(key)!.push({ finish, corners: [a, b, c].map((p) => [p.getComponent(u), p.getComponent(v)]) });
      }
    });
    /** Separating axes: two triangles share ground unless a side of one parts them (touching is let be). */
    const overlap = (a: Face, b: Face) => [a, b].every(({ corners }) => corners.every((p, i) => {
      const q = corners[(i + 1) % 3], length = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const span = (f: Face) => f.corners.map(([x, y]) => (x * (q[1] - p[1]) - y * (q[0] - p[0])) / length);
      const m = span(a), n = span(b);
      return Math.min(Math.max(...m), Math.max(...n)) - Math.max(Math.min(...m), Math.min(...n)) > 0.002;
    }));
    const shared = new Set<string>();
    for (const [plane, faces] of planes) faces.forEach((a, i) => faces.slice(i + 1).forEach((b) => {
      if (a.finish !== b.finish && overlap(a, b)) shared.add(`${plane}: ${[a.finish, b.finish].sort().join(' and ')}`);
    }));
    expect(planes.size).toBeGreaterThan(50);
    expect([...shared].sort()).toEqual([]);
  }, 30_000);

  it.each(['prisoners-of-the-elvenking', 'barrels-out-of-bond'])('%s: nobody’s width goes through a cell wall, grate, post, shut door or the bridge’s parapet', async (event) => {
    const scene = details.find((d) => d.id === event)!;
    const { solid, leaves, floorAt } = await tileOf();
    const ray = new THREE.Raycaster();
    const touched: string[] = [];
    let looked = 0;
    for (const tr of scene.tracks.filter((t) => [...DWARVES, 'bilbo'].includes(t.characterId))) {
      const id = tr.characterId;
      const low = await halfWidth(id, scaleOf(id), 0.45), full = await halfWidth(id, scaleOf(id), 9);
      const seen = new Set<string>();
      for (let i = 0; i <= 4000; i++) {
        const t = i / 4000;
        const p = samplePose(tr, t);
        // a barrel is not a dwarf
        if (!onTile(p) || !PLACES.some((r) => r.containsPoint(new THREE.Vector2(p.x, p.z))) || modelAt(tr, t)?.includes('barrel')) continue;
        const floor = poseHeight(p, floorAt);
        const h = headingAt(tr, t, scene.durationSeconds);
        const shown = leaves.filter((l) => (kitAt(scene.kit, t).get(l.name) ?? 0) < 0.99);
        const key = `${p.x.toFixed(2)},${p.z.toFixed(2)},${h.toFixed(1)},${shown.length}`;
        if (seen.has(key)) continue;
        seen.add(key);
        looked++;
        const against = [solid, ...shown];
        const hit = [-1, 1].some((side) => ([[0.2, low], [0.35, low], [0.6, full], [0.9, full]] as const).some(([up, half]) => {
          ray.set(new THREE.Vector3(p.x, floor + up, p.z), new THREE.Vector3(side * Math.cos(h), 0, -side * Math.sin(h)));
          ray.far = half;
          return ray.intersectObjects(against, true).length > 0;
        }));
        if (hit) touched.push(`${id} at ${t.toFixed(3)} (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
      }
    }
    expect(looked, 'figures are looked at in the cells').toBeGreaterThan(200);
    const who = [...new Set(touched.map((s) => s.split(' ')[0]))];
    expect(touched.slice(0, 6), `${touched.length} samples of ${who.join(', ')} go through the kit's stone and iron`).toEqual([]);
  }, 60_000);
});

// Sideways is not the only way into something: Bilbo's stride and arms reached Thorin's grate and a jamb
// as he ran back down the passage (the review of PR 447). So in the cells and the passage he is posed here
// as the site draws him at each moment, and held clear all round.
describe('Bilbo, as he is drawn, is in none of the cells’ stone or iron (#445)', () => {
  const ALLOWED = 0.02;                              // a fingertip
  const STRAW = ['c8a85a', 'a8884a'];                // the cells' pallets: feet go into them
  /** The passage, the cells either side of it and Thorin's. */
  const CELLS = new THREE.Box2(new THREE.Vector2(-0.9, -5.45), new THREE.Vector2(6.7, -1.35));
  /** The hull of a set of points on the ground. */
  const hull = (points: [number, number][]) => {
    const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (list: [number, number][]) => {
      const out: [number, number][] = [];
      for (const p of list) {
        while (out.length > 1) {
          const [a, b] = out.slice(-2);
          if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
          out.pop();
        }
        out.push(p);
      }
      return out.slice(0, -1);
    };
    return [...half(sorted), ...half([...sorted].reverse())];
  };

  it.each(['prisoners-of-the-elvenking', 'barrels-out-of-bond'])('%s', async (event) => {
    const scene = details.find((d) => d.id === event)!;
    const bytes = fs.readFileSync(path.join(root, KIT));
    const tile = (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene;
    tile.updateMatrixWorld(true);
    const ground = heightField(tile.getObjectByName('terrain')!, tile.getObjectByName('walk')!);
    const triangles: { part: string; corners: THREE.Vector3[]; box: THREE.Box2 }[] = [];
    for (const part of tile.children.filter((o) => !/^(cover-|walk|door)/.test(o.name))) part.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || STRAW.includes((o.material as THREE.MeshStandardMaterial).color.getHexString())) return;
      const at = o.geometry.getAttribute('position'), index = o.geometry.index;
      for (let i = 0; i < (index?.count ?? at.count); i += 3) {
        const corners = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(at, index ? index.getX(i + k) : i + k).applyMatrix4(o.matrixWorld));
        const box = new THREE.Box2().setFromPoints(corners.map((c) => new THREE.Vector2(c.x, c.z)));
        if (CELLS.intersectsBox(box)) triangles.push({ part: part.name, corners, box });
      }
    });
    const bilbo = scene.tracks.find((t) => t.characterId === 'bilbo')!;
    const scale = built.index.characters.find((c) => c.id === 'bilbo')!.scale ?? 1;
    const drawn = instantiate(await loadCharacter('bilbo', 'bilbo-travel'), 1), size = FIGURE_HEIGHT * scale;
    const meshes: THREE.SkinnedMesh[] = [];
    drawn.object.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh); });
    const ray = new THREE.Ray(), v = new THREE.Vector3(), met = new THREE.Vector3();
    const seconds = scene.durationSeconds;
    const found: { t: number; deep: number; at: string }[] = [];
    const stood = new Set<string>();                 // a figure standing still is looked at once
    let looked = 0;
    for (let i = 0; i <= 2000; i++) {
      const t = i / 2000;
      const p = samplePose(bilbo, t);
      if (!onTile(p) || !CELLS.containsPoint(new THREE.Vector2(p.x, p.z))) continue;
      const h = headingAt(bilbo, t, seconds);
      const shown = (part: string) => !part.startsWith('sink-') || (kitAt(scene.kit, t).get(part) ?? 0) < 0.99;
      if (!p.moving) {
        const key = `${p.x.toFixed(2)},${p.z.toFixed(2)},${h.toFixed(1)},${p.action}`;
        if (stood.has(key)) continue;
        stood.add(key);
      }
      looked++;
      const strides = strideSeconds(bilbo, t, seconds, (a) => (GAIT_PACE[a] ?? 0) * size);
      drawn.play(clipLayers(actionMix(bilbo, t, seconds), seconds, t, strides));
      drawn.object.updateMatrixWorld(true);
      const y = poseHeight(p, (x, z) => ground(x, z) ?? 0);
      const bands = new Map<number, [number, number][]>();
      for (const mesh of meshes) {
        mesh.skeleton.update();
        for (let k = 0; k < mesh.geometry.getAttribute('position').count; k++) {
          mesh.getVertexPosition(k, v).applyMatrix4(mesh.matrixWorld).multiplyScalar(size);
          if (v.y < 0.1) continue;                   // (feet on the floor)
          const band = Math.floor(v.y * 10);
          if (!bands.has(band)) bands.set(band, []);
          bands.get(band)!.push([v.x * Math.cos(h) + v.z * Math.sin(h), v.z * Math.cos(h) - v.x * Math.sin(h)]);
        }
      }
      const round = new THREE.Box2(new THREE.Vector2(p.x - 0.8, p.z - 0.8), new THREE.Vector2(p.x + 0.8, p.z + 0.8));
      const near = triangles.filter((f) => f.box.intersectsBox(round) && shown(f.part));
      let deep = 0;
      for (const [band, points] of bands) for (const [dx, dz] of hull(points)) {
        const out = Math.hypot(dx, dz);
        if (out < 0.05) continue;
        ray.origin.set(p.x, y + (band + 0.5) / 10, p.z);
        ray.direction.set(dx / out, 0, dz / out);
        for (const { corners: [a, b, c] } of near) {
          if (ray.intersectTriangle(a, b, c, false, met)) deep = Math.max(deep, out - ray.origin.distanceTo(met));
        }
      }
      if (deep > ALLOWED) found.push({ t, deep, at: `(${p.x.toFixed(2)}, ${p.z.toFixed(2)})` });
    }
    expect(looked).toBeGreaterThan(50);
    const worst = [...found].sort((a, b) => b.deep - a.deep).slice(0, 8).map((f) => `${f.t} ${f.at} ${f.deep.toFixed(2)}`);
    expect(worst, `${found.length} moments of Bilbo in the kit`).toEqual([]);
  }, 60_000);
});
