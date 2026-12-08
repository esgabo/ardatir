// The height of a tile's ground under any (x, z) (docs/DESIGN.md §9.2). The terrain's triangles
// are read once and filed by the cells of a grid they cover, so asking is a handful of triangles:
// every figure asks every frame, and a ray against a kit's 3200 triangles costs milliseconds a
// frame on a phone. The answer is a downward ray's: the highest face there.

import * as THREE from 'three';

/** The side of a cell, in tile units: a few of a kit's triangles to each. */
const CELL = 0.5;

export type HeightField = (x: number, z: number) => number | undefined;

/**
 * Read `grounds` (each a mesh, or a node with meshes under it, as a packed kit's `terrain` is) into
 * one lookup in world space. It does not follow them afterwards: the ground does not move.
 */
export function heightField(...grounds: THREE.Object3D[]): HeightField {
  const cells = new Map<string, number[][]>();
  const corner = new THREE.Vector3();
  const read = (o: THREE.Object3D) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const position = mesh.geometry.getAttribute('position');
    const index = mesh.geometry.index;
    const count = index ? index.count : position.count;
    for (let i = 0; i < count; i += 3) {
      const t: number[] = []; // ax, ay, az, bx, by, bz, cx, cy, cz
      for (let k = 0; k < 3; k++) {
        corner.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld);
        t.push(corner.x, corner.y, corner.z);
      }
      const span = (at: number) => [
        Math.floor(Math.min(t[at], t[at + 3], t[at + 6]) / CELL),
        Math.floor(Math.max(t[at], t[at + 3], t[at + 6]) / CELL),
      ];
      const [x0, x1] = span(0), [z0, z1] = span(2);
      for (let x = x0; x <= x1; x++) {
        for (let z = z0; z <= z1; z++) {
          const key = `${x},${z}`;
          const cell = cells.get(key);
          if (cell) cell.push(t); else cells.set(key, [t]);
        }
      }
    }
  };
  for (const ground of grounds) {
    ground.updateWorldMatrix(true, true);
    ground.traverse(read);
  }

  return (x, z) => {
    let best: number | undefined;
    for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) {
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(d) < 1e-12) continue; // seen edge on from above
      const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
      const v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
      if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      const y = u * ay + v * by + (1 - u - v) * cy;
      if (best === undefined || y > best) best = y;
    }
    return best;
  };
}
