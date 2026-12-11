// The lowest point of a posed model, cheaply: a few of its vertices, the outermost of each bone's
// share in fourteen directions, skinned where they are now. For a fall into a lying clip
// (sleep.ts), which must neither sink into what it lies on nor hang over it.

import * as THREE from 'three';

/** The six faces and eight corners of a cube. */
const DIRECTIONS = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1]
  .filter((z) => [x, y, z].filter(Boolean).length % 2 === 1)
  .map((z) => new THREE.Vector3(x, y, z).normalize())));

/** Found once a geometry: every figure's copy of a model shares it. */
const cache = new WeakMap<THREE.BufferGeometry, number[]>();

function contacts(geometry: THREE.BufferGeometry): number[] {
  let found = cache.get(geometry);
  if (found) return found;
  const position = geometry.getAttribute('position'), index = geometry.getAttribute('skinIndex'), weight = geometry.getAttribute('skinWeight');
  const best = new Map<number, { far: number; at: number }[]>();
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    let k = 0;
    for (let n = 1; n < 4; n++) if (weight.getComponent(i, n) > weight.getComponent(i, k)) k = n;
    const bone = index.getComponent(i, k);
    let mine = best.get(bone);
    if (!mine) best.set(bone, (mine = DIRECTIONS.map(() => ({ far: -Infinity, at: i }))));
    v.fromBufferAttribute(position, i);
    DIRECTIONS.forEach((d, j) => {
      const far = v.dot(d);
      if (far > mine[j].far) mine[j] = { far, at: i };
    });
  }
  cache.set(geometry, (found = [...new Set([...best.values()].flatMap((ends) => ends.map((e) => e.at)))]));
  return found;
}

/**
 * The height of the lowest point of `body`'s skinned meshes as they are posed now, in the frame
 * `body` stands in (its parent's). Undefined for a figure with nothing skinned.
 */
export function lowestPoint(body: THREE.Object3D): number | undefined {
  body.parent?.updateWorldMatrix(true, false);
  body.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  let low = Infinity;
  body.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    for (const i of contacts(mesh.geometry)) {
      mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
      body.parent?.worldToLocal(v);
      low = Math.min(low, v.y);
    }
  });
  return Number.isFinite(low) ? low : undefined;
}
