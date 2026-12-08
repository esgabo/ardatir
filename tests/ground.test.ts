// The ground of a kit (#208), measured on the packed kits the site loads: gltfpack leaves `terrain`
// as a node with the mesh under it, so the ground is that node and all below it.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { groundHeight } from '../src/scene/diorama.ts';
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
  return ray.intersectObject(tile.getObjectByName('terrain')!, true)[0]?.point.y;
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

  it('is 0 off the tile', async () => {
    const tile = new THREE.Group();
    tile.add((await load(KITS[0])).scene.clone(true));
    expect(groundHeight(tile, 30, 0)).toBe(0);
  });

  it.each(KITS)('%s: the terrain alone is raycast, and it casts no shadow', async (kit) => {
    const set = await loadSet(path.join(ASSETS, kit));
    const ground = new Set(meshesUnder(set.object.getObjectByName('terrain')!));
    // what the kit brought: its markers are empties, so a mesh under one is the site's smoke
    const underMarker = (o: THREE.Object3D): boolean => o.name.startsWith('fx-') || (!!o.parent && underMarker(o.parent));
    const kitMeshes = meshesUnder(set.object).filter((m) => !underMarker(m));
    expect(ground.size).toBeGreaterThan(0);
    for (const mesh of kitMeshes) {
      const raycast = mesh.raycast === THREE.Mesh.prototype.raycast;
      expect([mesh.name, raycast, mesh.castShadow]).toEqual([mesh.name, ground.has(mesh), !ground.has(mesh)]);
    }
    set.dispose();
  });
});
