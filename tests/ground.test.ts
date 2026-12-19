// The ground of a kit (#208), measured on the packed kits the site loads: gltfpack leaves `terrain`
// as a node with the mesh under it, so the ground is that node and all below it.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { groundHeight } from '../src/scene/diorama.ts';
import { TILE_LIMIT } from '../src/timeline.ts';
import { parseModel, type Model } from '../src/scene/models.ts';
import { loadSet } from '../src/scene/sets.ts';

// The one thing the site's loader needs a server for: reading the file.
vi.mock('../src/scene/models', async (original) => {
  const real = await original<typeof import('../src/scene/models.ts')>();
  return { ...real, loadModel: (file: string) => real.parseModel(bytes(file)) };
});

function bytes(file: string): ArrayBuffer {
  const b = fs.readFileSync(file);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
}

const ASSETS = path.join(import.meta.dirname, '../assets/kits');
const KITS = (fs.readdirSync(ASSETS, { recursive: true }) as string[]).filter((f) => f.endsWith('.glb')).sort();
const load = (kit: string): Promise<Model> => parseModel(bytes(path.join(ASSETS, kit)));

const meshesUnder = (o: THREE.Object3D): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  o.traverse((c) => { if ((c as THREE.Mesh).isMesh) out.push(c as THREE.Mesh); });
  return out;
};

/** Where a ray dropped on the terrain lands: three.js's own answer, to hold ours against. */
function byRay(tile: THREE.Object3D, x: number, z: number): number | undefined {
  const ray = new THREE.Raycaster(new THREE.Vector3(x, 50, z), new THREE.Vector3(0, -1, 0));
  const walk = tile.getObjectByName('walk');
  return ray.intersectObjects([tile.getObjectByName('terrain')!, ...walk ? [walk] : []], true)[0]?.point.y;
}

/** Spots over the tile, off its grid lines. */
const SPOTS = Array.from({ length: 15 }, (_, i) => -6.65 + i * 0.95)
  .flatMap((x) => Array.from({ length: 15 }, (_, j) => [x, -6.61 + j * 0.95] as const));

describe('the ground of every shipped kit', () => {
  it('there are kits to measure', () => expect(KITS.length).toBeGreaterThanOrEqual(5));

  it.each(KITS)('%s: figures stand at the height of its terrain', async (kit) => {
    const tile = new THREE.Group();
    tile.add((await load(kit)).scene.clone(true)); // as dioramaStage hangs the set
    tile.updateMatrixWorld(true);
    let raised = 0;
    for (const [x, z] of SPOTS) {
      const expected = byRay(tile, x, z);
      expect(expected, `terrain under (${x}, ${z})`).toBeDefined();
      expect(groundHeight(tile, x, z), `(${x.toFixed(2)}, ${z.toFixed(2)})`).toBeCloseTo(expected!, 3);
      if (Math.abs(expected!) > 0.05) raised++;
    }
    expect(raised, 'spots where standing at 0 would be wrong').toBeGreaterThan(20);
  });

  // Every figure asks every frame: walking 3200 triangles each time costs milliseconds.
  it.each(KITS)('%s: the terrain is read once, not walked again for every figure', async (kit) => {
    const tile = new THREE.Group();
    tile.add((await load(kit)).scene.clone(true));
    groundHeight(tile, 0, 0);
    const reads = meshesUnder(tile.getObjectByName('terrain')!).flatMap((m) => [
      vi.spyOn(m, 'raycast'),
      vi.spyOn(m.geometry.getAttribute('position'), 'getX'),
    ]);
    for (const [x, z] of [SPOTS[0], SPOTS[112], SPOTS[224]]) groundHeight(tile, x, z);
    for (const read of reads) expect(read.mock.calls.length).toBe(0);
    vi.restoreAllMocks();
  });

  // Paths, mud, paving and doorsteps are drawn over the terrain (#216): a kit puts what is walked
  // on in `walk`, and the join of colours (bake.ts) must not lose the name.
  it.each(KITS)('%s: what is walked on over the terrain is ground too', async (kit) => {
    const tile = new THREE.Group();
    tile.add((await load(kit)).scene.clone(true));
    tile.updateMatrixWorld(true);
    const walk = tile.getObjectByName('walk');
    expect(walk, 'a `walk` node').toBeDefined();
    const ray = new THREE.Raycaster();
    let over = 0;
    for (const mesh of meshesUnder(walk!)) {
      const position = mesh.geometry.getAttribute('position'), index = mesh.geometry.index!;
      for (let i = 0; i < index.count; i += 3) {
        const face = new THREE.Triangle(...[0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, index.getX(i + k)).applyMatrix4(mesh.matrixWorld)));
        if (Math.abs(face.getNormal(new THREE.Vector3()).y) < 0.5) continue; // the side of a step
        const middle = face.getMidpoint(new THREE.Vector3());
        ray.set(new THREE.Vector3(middle.x, 50, middle.z), new THREE.Vector3(0, -1, 0));
        const under = ray.intersectObject(tile.getObjectByName('terrain')!, true)[0]?.point.y;
        const ground = groundHeight(tile, middle.x, middle.z);
        expect(ground).toBeGreaterThanOrEqual(middle.y - 1e-3);
        if (under !== undefined && ground > under + 0.01) over++;
      }
    }
    expect(over, 'places where the terrain alone would sink a foot').toBeGreaterThan(5);
  });

  // The stage draws a figure up to TILE_LIMIT from the middle and a kit's mesh ends at 7 (#382):
  // one walking in over an edge or a corner must not stand lower out there than at the edge.
  it.each(KITS)('%s: no drop for a figure entering over a corner or an edge', async (kit) => {
    const tile = new THREE.Group();
    tile.add((await load(kit)).scene.clone(true));
    const edge = 7;
    const ways: [string, (r: number) => [number, number]][] = [];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) ways.push([`corner ${sx},${sz}`, (r) => [sx * r, sz * r]]);
      for (const along of [-5.3, -0.4, 3.1]) {
        ways.push([`edge x=${sx} z=${along}`, (r) => [sx * r, along]]);
        ways.push([`edge z=${sx} x=${along}`, (r) => [along, sx * r]]);
      }
    }
    for (const [name, at] of ways) {
      const rim = groundHeight(tile, ...at(edge - 1e-4));
      for (let r = edge; r <= TILE_LIMIT + 1e-9; r += 0.02) {
        expect(groundHeight(tile, ...at(r)), `${name} at ${r.toFixed(2)}`).toBeCloseTo(rim, 2);
      }
    }
  });

  it('is 0 off the tile', async () => {
    const tile = new THREE.Group();
    tile.add((await load(KITS[0])).scene.clone(true));
    expect(groundHeight(tile, 30, 0)).toBe(0);
    expect(groundHeight(tile, TILE_LIMIT + 0.01, 0)).toBe(0);
  });

  it.each(KITS)('%s: the terrain alone is raycast, and it casts no shadow', async (kit) => {
    const set = await loadSet(path.join(ASSETS, kit));
    const walk = set.object.getObjectByName('walk');
    const ground = new Set([set.object.getObjectByName('terrain')!, ...walk ? [walk] : []].flatMap(meshesUnder));
    // what the kit brought: its markers are empties, so a mesh under one is the site's smoke
    const underMarker = (o: THREE.Object3D): boolean => o.name.startsWith('fx-') || (!!o.parent && underMarker(o.parent));
    const kitMeshes = meshesUnder(set.object).filter((m) => !underMarker(m));
    expect(ground.size).toBeGreaterThan(0);
    // a flame of a `burn-` part is the fire itself, and is lit, not shadowed (sets.ts)
    const flame = (m: THREE.Mesh): boolean => {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      let burn = false;
      for (let p: THREE.Object3D | null = m; p; p = p.parent) burn ||= p.name.startsWith('burn-');
      return burn && mats.every((x) => x.name.startsWith('glow-fire'));
    };
    for (const mesh of kitMeshes) {
      const raycast = mesh.raycast === THREE.Mesh.prototype.raycast;
      expect([mesh.name, raycast, mesh.castShadow]).toEqual([mesh.name, ground.has(mesh), !ground.has(mesh) && !flame(mesh)]);
    }
    set.dispose();
  });
});
