// Bilbo with the Ring on (#251): drawn faint, on materials of his own, because every figure of one
// model shares the file's. Measured on the Bilbo the site ships and on the placeholder.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createFigure } from '../src/scene/figure.ts';
import { instantiate, parseModel } from '../src/scene/models.ts';
import { createVeil, UNSEEN } from '../src/scene/unseen.ts';

const bilbo = async () => {
  const b = fs.readFileSync(path.join(import.meta.dirname, '../assets/characters/bilbo/bilbo.glb'));
  return parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
};
const meshes = (root: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); });
  return out;
};
const material = (m: THREE.Mesh) => m.material as THREE.MeshStandardMaterial;

describe('the veil of the Ring', () => {
  it('fades one figure and not another that shares its model', async () => {
    const model = await bilbo();
    const a = instantiate(model, 0.82), b = instantiate(model, 0.82);
    const shared = meshes(b.object).map(material);
    createVeil(a.object).set(1);
    for (const mesh of meshes(a.object)) {
      expect(material(mesh).opacity).toBeCloseTo(UNSEEN.opacity);
      expect(material(mesh).transparent).toBe(true);
    }
    meshes(b.object).forEach((mesh, i) => {
      expect(material(mesh)).toBe(shared[i]);
      expect(material(mesh).opacity).toBe(1);
      expect(material(mesh).transparent).toBe(false);
      expect(mesh.castShadow).toBe(true);
    });
  });

  it('tints cool, casts no sun shadow, and draws after the contact disc, in one pass a mesh', async () => {
    const a = instantiate(await bilbo(), 0.82);
    const own = meshes(a.object).map((m) => material(m).color);
    createVeil(a.object).set(1);
    for (const [i, mesh] of meshes(a.object).entries()) {
      const m = material(mesh);
      // Cooler than it was: blue is kept better than red.
      expect(m.color.b / own[i].b).toBeGreaterThan(m.color.r / own[i].r);
      expect(m.emissive.getHexString()).toBe(new THREE.Color(UNSEEN.glow).getHexString());
      expect(m.emissiveIntensity).toBeCloseTo(UNSEEN.glowStrength);
      expect(m.depthWrite).toBe(true);
      expect(m.forceSinglePass).toBe(true);
      expect(mesh.castShadow).toBe(false);
      expect(mesh.renderOrder).toBeGreaterThan(1);
    }
  });

  it('is part way there part way, and gives the figure back its own materials at 0', async () => {
    const a = instantiate(await bilbo(), 0.82);
    const was = meshes(a.object).map((m) => ({ material: m.material, order: m.renderOrder }));
    const veil = createVeil(a.object);
    veil.set(0.5);
    expect(material(meshes(a.object)[0]).opacity).toBeCloseTo((1 + UNSEEN.opacity) / 2);
    veil.set(0);
    meshes(a.object).forEach((m, i) => {
      expect(m.material).toBe(was[i].material);
      expect(m.renderOrder).toBe(was[i].order);
      expect(m.castShadow).toBe(true);
    });
  });

  it('keeps the order the figure\'s materials were drawn in, and frees its copies', async () => {
    const a = instantiate(await bilbo(), 0.82);
    const order = () => meshes(a.object).map(material).map((m) => m.id);
    const rank = (ids: number[]) => ids.map((id) => [...ids].sort((x, y) => x - y).indexOf(id));
    const before = order();
    const veil = createVeil(a.object);
    veil.set(1);
    expect(rank(order())).toEqual(rank(before));
    let freed = 0;
    for (const m of new Set(meshes(a.object).map(material))) m.addEventListener('dispose', () => { freed++; });
    const copies = new Set(meshes(a.object).map(material)).size;
    veil.dispose();
    expect(freed).toBe(copies);
    expect(order()).toEqual(before);
  });

  it('veils the placeholder figure too, but not its selection ring', () => {
    const fig = createFigure({ id: 'x', color: '#c9a46a', scale: 1 } as never);
    const placeholder = fig.getObjectByName('placeholder')!;
    createVeil(placeholder).set(1);
    expect(meshes(placeholder).every((m) => material(m).opacity < 1)).toBe(true);
    expect(((fig.getObjectByName('selection') as THREE.Mesh).material as THREE.Material).opacity).toBe(0.9);
  });
});
