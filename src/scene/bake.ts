// A model's flat colours, drawn together (docs/MODELS.md, "Draw calls"; #188).
//
// A model out of Blender has one material per colour, and three.js draws each material on its own:
// a dwarf is one mesh in up to fifteen draw calls, Bag End in sixty, and every one is drawn again
// into the shadow map. Parts that differ only in colour are one part with the colour written on its
// corners: the same triangles, lit by the same shader. Done once, when a model is loaded.
//
// Only parts of the same finish (roughness, metalness, sides and the rest) are joined, so no shader
// of ours has to follow three.js's. Left alone, because the site drives them by name: `glow-*`
// materials (dimmed one by one), `cover-*` nodes (they fade, and fading parts are sorted one by
// one), `burn-*` and `sink-*` nodes (charred, moved and faded, #254) and `terrain`. `walk` is
// joined within itself, being found by its node's name. A mesh the site finds by its own name (one
// of those, a `door*` or an `fx-*`) is never joined to its siblings, and nothing textured or
// see-through is joined at all.

import * as THREE from 'three';

const KEPT_NODE = /^(terrain$|cover-|burn-|sink-)/;
/** Found by name in `sets.ts` and `diorama.ts`: an object of one material is a mesh of that name. */
const KEPT_MESH = /^(terrain$|walk$|cover-|burn-|sink-|door|fx-)/;
const KEPT_MATERIAL = 'glow-';

type Part = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

/** How a material answers the light: everything about it but its colour. */
function finish(material: THREE.MeshStandardMaterial): string {
  const { uuid, name, color, vertexColors, ...rest } = material.toJSON() as unknown as Record<string, unknown>;
  return JSON.stringify(rest);
}

/** What parts must share to be one; undefined for a part that stays as it is. */
function groupOf(o: THREE.Object3D): string | undefined {
  const mesh = o as Part;
  if (!mesh.isMesh || mesh.children.length || (mesh as unknown as THREE.InstancedMesh).isInstancedMesh) return;
  if (KEPT_MESH.test(mesh.name)) return;
  const { material, geometry } = mesh;
  if (Array.isArray(material) || !material.isMeshStandardMaterial || material.name.startsWith(KEPT_MATERIAL)) return;
  if (material.transparent || material.opacity < 1) return; // sorted part by part
  if (Object.values(material).some((v) => (v as THREE.Texture | undefined)?.isTexture)) return;
  if (!geometry.index || Object.keys(geometry.morphAttributes).length) return;
  const colour = geometry.getAttribute('color');
  if (material.vertexColors && colour?.itemSize === 4) {
    for (let i = 0; i < colour.count; i++) if (colour.getW(i) !== 1) return; // see-through corners
  }
  const skinned = mesh as unknown as THREE.SkinnedMesh;
  return JSON.stringify([
    finish(material),
    mesh.position, mesh.quaternion.toArray(), mesh.scale,
    mesh.castShadow, mesh.receiveShadow, mesh.visible, mesh.renderOrder, mesh.frustumCulled, mesh.layers.mask,
    Object.entries(geometry.attributes).filter(([n]) => n !== 'color').map(([n, a]) => `${n}:${a.itemSize}`).sort(),
    skinned.isSkinnedMesh ? [skinned.skeleton.bones.map((b) => b.uuid), skinned.bindMatrix.elements, skinned.bindMode] : null,
  ]);
}

/** The parts' triangles in one geometry, each corner carrying the colour its material showed. */
function join(parts: readonly Part[]): THREE.BufferGeometry {
  const count = (p: Part) => p.geometry.getAttribute('position').count;
  const total = parts.reduce((n, p) => n + count(p), 0);
  const joined = new THREE.BufferGeometry();

  // As floats: what the graphics processor would have made of the packed integers anyway.
  for (const name of Object.keys(parts[0].geometry.attributes)) {
    if (name === 'color') continue;
    const size = parts[0].geometry.getAttribute(name).itemSize;
    const array = new Float32Array(total * size);
    let at = 0;
    for (const p of parts) {
      const from = p.geometry.getAttribute(name);
      for (let i = 0; i < from.count; i++) for (let k = 0; k < size; k++) array[at++] = from.getComponent(i, k);
    }
    joined.setAttribute(name, new THREE.BufferAttribute(array, size));
  }

  const colours = new Float32Array(total * 3);
  const indices: number[] = [];
  let first = 0;
  for (const p of parts) {
    const { color } = p.material;
    const painted = p.material.vertexColors ? p.geometry.getAttribute('color') : undefined;
    for (let i = 0; i < count(p); i++) {
      colours.set([
        color.r * (painted ? painted.getX(i) : 1),
        color.g * (painted ? painted.getY(i) : 1),
        color.b * (painted ? painted.getZ(i) : 1),
      ], (first + i) * 3);
    }
    const index = p.geometry.index!;
    for (let i = 0; i < index.count; i++) indices.push(first + index.getX(i));
    first += count(p);
  }
  joined.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  joined.setIndex(indices); // three.js picks 16 or 32 bits
  return joined;
}

/** The one mesh that stands in for `parts`. */
function standIn(parts: readonly Part[], material: THREE.MeshStandardMaterial): THREE.Mesh {
  const [first] = parts;
  const geometry = join(parts);
  const skinned = first as unknown as THREE.SkinnedMesh;
  let mesh: THREE.Mesh;
  if (skinned.isSkinnedMesh) {
    const own = new THREE.SkinnedMesh(geometry, material);
    own.bindMode = skinned.bindMode;
    own.bind(skinned.skeleton, skinned.bindMatrix);
    mesh = own;
  } else {
    mesh = new THREE.Mesh(geometry, material);
  }
  mesh.name = first.name;
  mesh.position.copy(first.position);
  mesh.quaternion.copy(first.quaternion);
  mesh.scale.copy(first.scale);
  const { castShadow, receiveShadow, visible, renderOrder, frustumCulled } = first;
  Object.assign(mesh, { castShadow, receiveShadow, visible, renderOrder, frustumCulled });
  mesh.layers.mask = first.layers.mask;
  return mesh;
}

/**
 * Make the model's materials again, oldest first, a joined one in the place of its oldest part.
 * three.js draws in the order materials were made, and where two faces share a plane the one drawn
 * later is seen: Bag End's plaster lies in the Hill's own face, which must stay on top of it.
 */
function keepDrawingOrder(root: THREE.Object3D, placeOf: ReadonlyMap<THREE.Material, number>): void {
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !Array.isArray(mesh.material)) meshes.push(mesh);
  });
  const place = (m: THREE.Material) => placeOf.get(m) ?? m.id;
  const used = [...new Set(meshes.map((m) => m.material as THREE.Material))].sort((a, b) => place(a) - place(b));
  const again = new Map(used.map((m) => [m, m.clone()]));
  for (const mesh of meshes) mesh.material = again.get(mesh.material as THREE.Material)!;
}

/**
 * Draw a loaded model's parts of one finish together, in place. Only parts of the same node are
 * joined, so every named thing stays where and what it was.
 */
export function bakeColours(root: THREE.Object3D): void {
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const placeOf = new Map<THREE.Material, number>();
  const material = (of: THREE.MeshStandardMaterial) => {
    const key = finish(of);
    let m = materials.get(key);
    if (!m) {
      m = of.clone();
      m.name = 'baked';
      m.color.setRGB(1, 1, 1);
      m.vertexColors = true;
      materials.set(key, m);
    }
    placeOf.set(m, Math.min(of.id, placeOf.get(m) ?? Infinity));
    return m;
  };
  const walk = (node: THREE.Object3D) => {
    if (KEPT_NODE.test(node.name)) return;
    const groups = new Map<string, Part[]>();
    for (const child of node.children) {
      const key = groupOf(child);
      if (!key) continue;
      const group = groups.get(key);
      if (group) group.push(child as Part); else groups.set(key, [child as Part]);
    }
    for (const parts of groups.values()) {
      if (parts.length < 2) continue;
      // In the order three.js drew them, so where two faces meet the same one is still on top.
      parts.sort((a, b) => a.material.id - b.material.id || a.id - b.id);
      const joined = standIn(parts, material(parts[0].material));
      node.add(joined);
      node.remove(...parts);
    }
    for (const child of node.children) walk(child);
  };
  walk(root);
  keepDrawingOrder(root, placeOf);
}
