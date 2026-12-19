// The way out of the Mountain shows soft daylight (#480, src/scene/daylight.ts): the kit's flat
// white doorway is drawn as a graded glow, and light falls from it down the stair. On the real
// kit and the real set.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { heightField } from '../src/scene/ground';
import { LIGHTS } from '../src/scene/lighting';
import { loadSet } from '../src/scene/sets';

vi.mock('../src/scene/models', async (original) => {
  const real = await original<typeof import('../src/scene/models')>();
  const b = fs.readFileSync(path.join(import.meta.dirname, '..', 'assets/kits/erebor/treasure-hall.glb'));
  const kit = real.parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
  return { ...real, loadModel: () => kit };
});

async function hall() {
  const set = await loadSet('kits/erebor/treasure-hall.glb');
  const at = (gone: number) => {
    set.update(LIGHTS.feast, 0, [], undefined, new Map([['sink-daylight', gone]]));
    set.object.updateMatrixWorld(true);
  };
  at(0);
  let door: THREE.Mesh | undefined;
  set.object.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && (mesh.material as THREE.Material).name === 'daylight') door = mesh;
  });
  const spill = set.object.getObjectByName('fx-daylight-spill') as THREE.Mesh;
  return { set, at, door: door!, spill };
}

/** Each vertex of a mesh in the set, with its colour and how much of it there is. */
function corners(mesh: THREE.Mesh) {
  const position = mesh.geometry.getAttribute('position'), colour = mesh.geometry.getAttribute('color');
  return Array.from({ length: position.count }, (_, i) => ({
    at: new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld),
    r: colour.getX(i), g: colour.getY(i), b: colour.getZ(i),
    light: (colour.getX(i) + colour.getY(i) + colour.getZ(i)) / 3 * (colour.itemSize === 4 ? colour.getW(i) : 1),
  }));
}

describe('the doorway', () => {
  it('is a graded glow, brightest and warm inside, softer and cooler at its edges and foot', async () => {
    const { door } = await hall();
    const all = corners(door);
    const box = new THREE.Box3().setFromPoints(all.map((v) => v.at));
    const centre = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const inner = all.filter((v) => Math.abs(v.at.z - centre.z) < size.z * 0.2 && v.at.y > centre.y && v.at.y < box.max.y - size.y * 0.1);
    const edge = all.filter((v) => Math.abs(v.at.z - centre.z) > size.z * 0.49);
    const foot = all.filter((v) => v.at.y < box.min.y + 0.01);
    const mean = (some: typeof all) => some.reduce((n, v) => n + v.light, 0) / some.length;
    expect(inner.length).toBeGreaterThan(0);
    expect(mean(inner)).toBeGreaterThan(1.6 * mean(edge));
    expect(mean(inner)).toBeGreaterThan(1.3 * mean(foot));
    for (const v of inner) expect(v.r).toBeGreaterThan(v.b); // warm
    for (const v of edge) expect(v.b).toBeGreaterThan(v.r); // cool
    // no bigger than the kit's own doorway: the stone frame stays as it was
    expect(size.z).toBeLessThanOrEqual(1.69);
    expect(size.y).toBeLessThanOrEqual(1.61);
  });
});

describe('the light that falls from it', () => {
  it('runs from the doorway down the stair, below the top of the arch', async () => {
    const { door, spill } = await hall();
    const opening = new THREE.Box3().setFromObject(door), box = new THREE.Box3().setFromObject(spill);
    expect(box.min.x).toBeGreaterThanOrEqual(opening.min.x - 0.01);
    expect(box.min.x).toBeLessThan(opening.max.x + 0.3);
    expect(box.max.x).toBeGreaterThan(-5);
    expect(box.max.y).toBeLessThanOrEqual(opening.max.y);
    expect(box.min.y).toBeLessThan(opening.min.y - 0.8);
    expect(box.min.z).toBeGreaterThan(opening.min.z - 0.3);
    expect(box.max.z).toBeLessThan(opening.max.z + 0.3);
  });

  it('lies on the treads and never under them, and dies away down the stair', async () => {
    const { set, spill } = await hall();
    const ground = heightField(set.object.getObjectByName('terrain')!, set.object.getObjectByName('walk')!);
    const all = corners(spill);
    const lying = all.filter((v) => Math.abs(v.at.y - ground(v.at.x, v.at.z)!) < 0.04);
    expect(lying.length).toBeGreaterThan(20);
    for (const v of all) expect(v.at.y).toBeGreaterThan((ground(v.at.x, v.at.z) ?? 0) - 0.15);
    const near = Math.max(...lying.filter((v) => v.at.x < -6).map((v) => v.light));
    const far = Math.max(...lying.filter((v) => v.at.x > -4.6).map((v) => v.light));
    expect(near).toBeGreaterThan(0.08);
    expect(far).toBeLessThan(near / 4);
  });

  it('only adds light, in one draw call, casting no shadow and catching no click', async () => {
    const { spill } = await hall();
    const material = spill.material as THREE.MeshBasicMaterial;
    expect(Array.isArray(spill.material)).toBe(false);
    expect(material.blending).toBe(THREE.AdditiveBlending);
    expect(material.depthWrite).toBe(false);
    expect(spill.castShadow).toBe(false);
    const hits: THREE.Intersection[] = [];
    spill.raycast(new THREE.Raycaster(), hits);
    expect(hits).toHaveLength(0);
  });

  it('comes and goes with the doorway', async () => {
    const { at, door, spill } = await hall();
    const material = spill.material as THREE.MeshBasicMaterial;
    expect(spill.visible).toBe(true);
    expect(material.opacity).toBe(1);
    at(1);
    expect(spill.visible).toBe(false);
    expect((door.material as THREE.Material).visible).toBe(false);
    at(0);
    expect(spill.visible).toBe(true);
  });
});
