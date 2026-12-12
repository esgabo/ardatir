// A painted part's vertex colours (#292, review of PR 408): Blender stores a byte colour layer as sRGB and
// the exporter converts it to linear, so writing already-linear colours into one darkened them twice and
// the canopy rendered as black blocks. `kit.Painted` writes float colours now; this reads the packed kit.
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { parseModel } from '../src/scene/models.ts';

const root = path.resolve(import.meta.dirname, '..');
const channels = async (name: string) => {
  const bytes = fs.readFileSync(path.join(root, 'assets/kits/mirkwood/mirkwood.glb'));
  const { scene } = await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  const sum = [0, 0, 0]; let n = 0, max = 0;
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    let inside = false;
    for (let p: THREE.Object3D | null = mesh; p; p = p.parent) if (p.name === name) inside = true;
    if (!inside) return;
    const c = mesh.geometry.getAttribute('color');
    expect(c, `${name} has vertex colours`).toBeDefined();
    for (let i = 0; i < c.count; i++) { for (let k = 0; k < 3; k++) { const v = c.getComponent(i, k); sum[k] += v; max = Math.max(max, v); } n++; }
  });
  return { mean: sum.map((s) => s / n), max, n };
};

describe('the Mirkwood kit’s painted parts keep their colours', () => {
  // The crowns are mirk_leaf #2a4126 and a deeper leaf: linear green about 0.05, never the 0.004 of a double conversion.
  for (const name of ['crowns', 'cover-canopy']) {
    it(`${name}: leaf green in the packed vertex colours, in range`, async () => {
      const { mean, max, n } = await channels(name);
      expect(n, `${name} has vertices`).toBeGreaterThan(100);
      expect(max).toBeLessThanOrEqual(1);
      expect(mean[1], `${name} mean green (linear)`).toBeGreaterThan(0.025);
      expect(mean[1]).toBeLessThan(0.12);
      expect(mean[1], 'green leads red and blue').toBeGreaterThan(mean[0]);
    });
  }
});
