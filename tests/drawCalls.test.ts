// A model's flat colours are drawn together (src/scene/bake.ts, #188): checked on the models the
// site ships, against the same files read without the merge. Whatever is merged must still be the
// same triangles, in the same places, with the same colour and finish at every corner.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { describe, expect, it } from 'vitest';
import { bakeColours } from '../src/scene/bake.ts';
import { parseModel } from '../src/scene/models.ts';

const assets = path.join(import.meta.dirname, '../assets');
const glbs = (dir: string): string[] => fs.readdirSync(path.join(assets, dir), { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.glb') && f !== 'crowd/crowd.glb').map((f) => `${dir}/${f}`).sort(); // the crowd file is read as packed (crowd.ts)

const bytes = (file: string): ArrayBuffer => {
  const b = fs.readFileSync(path.join(assets, file));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
/** The file as three.js reads it, nothing merged. */
async function asPacked(file: string): Promise<THREE.Object3D> {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes(file), '');
  gltf.scene.updateMatrixWorld(true);
  return gltf.scene;
}

function meshes(root: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); });
  return out;
}

/** The name of the nearest named ancestor: the node the kit or character gave it. */
function nodeName(o: THREE.Object3D): string {
  for (let p = o.parent; p; p = p.parent) if (p.name) return p.name;
  return '';
}

/**
 * Every triangle of the model as one string: its node, its corners in the world, their normals and
 * skin weights, the colour each corner shows (material × vertex colour) and the finish. Sorted, so
 * the order triangles are stored in does not matter.
 */
function triangles(root: THREE.Object3D): string[] {
  const out: string[] = [];
  const r = (v: number) => v.toFixed(5);
  const v = new THREE.Vector3();
  for (const mesh of meshes(root)) {
    const material = mesh.material as THREE.MeshStandardMaterial;
    const g = mesh.geometry;
    const index = g.index!;
    const { position, normal, color, skinIndex, skinWeight } = g.attributes;
    const finish = [material.roughness, material.metalness, material.side, material.flatShading, material.transparent,
      material.opacity, material.emissive.getHex(), material.emissiveIntensity, mesh.castShadow, mesh.receiveShadow].join('/');
    const corner = (i: number) => {
      v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      const parts = [r(v.x), r(v.y), r(v.z), r(normal.getX(i)), r(normal.getY(i)), r(normal.getZ(i))];
      const baked = material.vertexColors && color;
      parts.push(r(material.color.r * (baked ? color.getX(i) : 1)), r(material.color.g * (baked ? color.getY(i) : 1)),
        r(material.color.b * (baked ? color.getZ(i) : 1)));
      if (skinIndex) {
        for (let k = 0; k < 4; k++) {
          const w = skinWeight.getComponent(i, k);
          if (w > 0) parts.push(`${(mesh as THREE.SkinnedMesh).skeleton.bones[skinIndex.getComponent(i, k)].name}:${r(w)}`);
        }
      }
      return parts.join(',');
    };
    for (let i = 0; i < index.count; i += 3) {
      out.push(`${nodeName(mesh)}|${finish}|${corner(index.getX(i))}|${corner(index.getX(i + 1))}|${corner(index.getX(i + 2))}`);
    }
  }
  return out.sort();
}

const shipped = [...glbs('characters'), ...glbs('kits'), ...glbs('props')];

describe('bakeColours', () => {
  it('finds the shipped models', () => {
    expect(shipped.length).toBeGreaterThan(20);
  });

  it.each(shipped)('leaves %s looking the same', async (file) => {
    const before = await asPacked(file);
    const { scene: after } = await parseModel(bytes(file));
    after.updateMatrixWorld(true);
    const [was, is] = [triangles(before), triangles(after)];
    expect(is.length).toBe(was.length);
    // Not toEqual on the arrays: a diff of two hundred thousand lines helps nobody.
    expect(is.findIndex((line, i) => line !== was[i])).toBe(-1);
  });

  it.each([...glbs('characters'), ...glbs('props')])('draws %s in one call a finish', async (file) => {
    const finishes = new Set(meshes(await asPacked(file)).map((m) => {
      const material = m.material as THREE.MeshStandardMaterial;
      // As `bake.ts` joins them: a `glow-*` material is left on its own, and a shine is a finish.
      if (material.name.startsWith('glow-')) return material.name;
      return `${material.roughness}/${material.metalness}/${material.emissive.getHex()}/${material.emissiveIntensity}`;
    }));
    const { scene } = await parseModel(bytes(file));
    expect(meshes(scene).length).toBe(finishes.size);
  });

  // Thirteen of them share a scene, so each is two calls, cloth and metal, with the instrument in
  // them (hidden outside `play`, and costing nothing: #356). What is added to a variant's hands has
  // finishes of its own: the parchment, the sword's three, the branch's flame.
  const COMPANY = ['thorin', 'balin', 'dwalin', 'fili', 'kili', 'dori', 'nori', 'ori', 'oin', 'gloin', 'bifur', 'bofur', 'bombur'];
  const [CLOTH, METAL] = ['0.85/0.00', '0.35/0.70'];
  const finishesOf = async (file: string) => {
    const { scene } = await parseModel(bytes(file));
    return meshes(scene).map((m) => {
      const material = m.material as THREE.MeshStandardMaterial;
      return `${material.roughness.toFixed(2)}/${material.metalness.toFixed(2)}`;
    }).sort();
  };

  it.each(COMPANY)('draws %s in two calls, cloth and metal', async (id) => {
    expect(await finishesOf(`characters/${id}/${id}.glb`)).toEqual([METAL, CLOTH]);
  });

  // The goblins (#263): the Great Goblin is all hide, skin and bone, one finish; Bolg's black mail
  // and steel are a second.
  it.each([
    ['great-goblin', [CLOTH]],
    ['bolg', ['0.55/0.45', CLOTH]],
  ])('draws %s in no more calls than he needs', async (id, finishes) => {
    expect(await finishesOf(`characters/${id}/${id}.glb`)).toEqual(finishes);
  });

  // The Lord of the Eagles (#265): every feather, the beak, the legs and the talons are colours of
  // one matte finish, so he is one call however many feathers there are.
  it('draws the Lord of the Eagles in one call', async () => {
    expect(await finishesOf('characters/lord-of-the-eagles/lord-of-the-eagles.glb')).toEqual([CLOTH]);
  });

  // Smaug (#266): hide and gold, his shining eyes, and the two colours of his fire, which `glow-`
  // keeps apart from everything (the flame is scaled to nothing outside `fight`, but still drawn).
  it('draws Smaug in five calls', async () => {
    const { scene } = await parseModel(bytes('characters/smaug/smaug.glb'));
    expect(meshes(scene).map((m) => (m.material as THREE.Material).name).sort())
      .toEqual(['baked', 'eye', 'glow-fire-core', 'glow-fire-outer', 'gold']);
  });

  // The birds (#267): every feather, bill and leg a colour of the one matte finish.
  it.each(['thrush', 'roac'])('draws %s in one call', async (id) => {
    expect(await finishesOf(`characters/${id}/${id}.glb`)).toEqual([CLOTH]);
  });

  it.each([
    ['thorin-branch', [METAL, '0.60/0.00', CLOTH]],
    ['thorin-map', [METAL, CLOTH, '0.90/0.00']],
    ['thorin-orcrist', ['0.20/0.50', '0.35/0.50', METAL, '0.80/0.00', CLOTH]],
  ])('adds to %s only what it holds', async (id, finishes) => {
    expect(await finishesOf(`characters/thorin/${id}.glb`)).toEqual(finishes);
  });

  it('keeps what a kit is driven by: lamps, covers, doors and the ground', async () => {
    const file = 'kits/shire/bag-end.glb';
    const before = await asPacked(file);
    const { scene: after } = await parseModel(bytes(file));
    const names = (root: THREE.Object3D) => {
      const out: string[] = [];
      root.traverse((o) => { if (o.name && !(o as THREE.Mesh).isMesh) out.push(o.name); });
      return out.sort();
    };
    expect(names(after)).toEqual(names(before));
    const used = (root: THREE.Object3D) => [...new Set(meshes(root).map((m) => (m.material as THREE.Material).name)
      .filter((n) => n.startsWith('glow-')))].sort();
    expect(used(after)).toEqual(used(before)); // each lamp's material is dimmed on its own
    // A cover fades, and a fading part is sorted on its own: left as it is.
    const under = (root: THREE.Object3D, name: string) => meshes(root.getObjectByName(name)!).map((m) => (m.material as THREE.Material).name);
    for (const name of ['cover-hill', 'cover-vaults', 'terrain']) expect(under(after, name)).toEqual(under(before, name));
    expect(meshes(after).length).toBeLessThan(meshes(before).length / 2);
  });

  // A part that burns or sinks is tinted, moved and faded by name (#254): the fixture kit
  // (scripts/models/make-test-kit.ts) has two colours of one finish under each part, which the
  // merge would otherwise join, and the same two on a well that is nothing's part.
  it('leaves burning and sinking parts separate, and joins the rest of the kit', async () => {
    const b = fs.readFileSync(path.join(import.meta.dirname, 'fixtures/kits/burning-test.glb'));
    const { scene } = await parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
    const colours = (name: string) => meshes(scene.getObjectByName(name)!).map((m) => (m.material as THREE.Material).name).sort();
    expect(colours('burn-house')).toEqual(['glow-fire-flame', 'roof', 'wall']);
    expect(colours('sink-pier')).toEqual(['plank', 'post', 'wall']);
    expect(colours('burn-tree')).toEqual(['needle']);
    expect(colours('well')).toEqual(['baked']);
  });

  it('leaves a lone part and its colour alone', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'oak', color: '#336699' }));
    const root = new THREE.Group().add(mesh);
    bakeColours(root);
    expect(root.children).toEqual([mesh]);
    const material = mesh.material as THREE.MeshStandardMaterial;
    expect([material.name, material.color.getHexString(), material.vertexColors]).toEqual(['oak', '336699', false]);
  });

  it('joins parts in the order they were drawn, so the same face wins where two meet', () => {
    const parts = ['#ff0000', '#00ff00', '#0000ff'].map((c) => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ color: c })));
    const root = new THREE.Group().add(parts[2], parts[0], parts[1]); // not the order their materials were made in
    bakeColours(root);
    const [merged] = meshes(root);
    const colour = merged.geometry.getAttribute('color');
    const at = (i: number) => new THREE.Color(colour.getX(i), colour.getY(i), colour.getZ(i)).getHexString();
    const each = colour.count / 3;
    expect([at(0), at(each), at(each * 2)]).toEqual(['ff0000', '00ff00', '0000ff']);
  });

  // No shipped model joins a painted part yet (each node has one), so it is checked by itself.
  it('keeps a painted part\'s own colours, times its material\'s', () => {
    const tint = new THREE.Color(0.5, 0.25, 1);
    const paint = new THREE.BoxGeometry();
    const own = new Float32Array(paint.getAttribute('position').count * 4);
    for (let i = 0; i < own.length; i += 4) own.set([0.8, 0.4, 0.2, 1], i);
    paint.setAttribute('color', new THREE.BufferAttribute(own, 4));
    const plain = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
    const painted = new THREE.Mesh(paint, new THREE.MeshStandardMaterial({ color: tint, vertexColors: true }));
    const root = new THREE.Group().add(plain, painted);
    bakeColours(root);
    expect(meshes(root)).toHaveLength(1);
    const colour = meshes(root)[0].geometry.getAttribute('color');
    expect(colour.itemSize).toBe(3);
    const corner = colour.count - 1; // the painted box was drawn second
    expect([colour.getX(corner), colour.getY(corner), colour.getZ(corner)].map((v) => +v.toFixed(4))).toEqual([0.4, 0.1, 0.2]);
    expect([colour.getX(0), colour.getY(0), colour.getZ(0)]).toEqual([1, 1, 1]);
  });

  // three.js draws in the order materials were made, and the later one wins where two faces share a
  // plane: Bag End's plaster lies in the Hill's own face, and the Hill must stay on top of it.
  it('leaves a joined part\'s place in the drawing order: before what was made after it', () => {
    const part = (material: THREE.MeshStandardMaterial) => new THREE.Mesh(new THREE.BoxGeometry(), material);
    const plaster = new THREE.MeshStandardMaterial({ color: '#eeddcc', roughness: 0.85 });
    const wood = new THREE.MeshStandardMaterial({ color: '#775533', roughness: 0.85 });
    const hill = new THREE.MeshStandardMaterial({ name: 'painted', roughness: 0.95 });
    const rooms = new THREE.Group().add(part(plaster), part(wood));
    const outside = part(hill);
    bakeColours(new THREE.Group().add(rooms, outside));
    const [joined] = meshes(rooms);
    expect((joined.material as THREE.Material).id).toBeLessThan((outside.material as THREE.Material).id);
    expect((outside.material as THREE.Material).name).toBe('painted');
  });

  // A Blender object with one material comes out as a mesh carrying the object's own name (#199).
  it.each(['terrain', 'cover-roof', 'burn-roof', 'sink-pier', 'door-front', 'fx-fire'])('never joins %s, found by its own name, to a sibling', (name) => {
    const make = () => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    for (const first of [true, false]) {
      const [driven, sibling] = first ? [make(), make()] : [make(), make()].reverse();
      driven.name = name;
      const root = new THREE.Group().add(sibling, driven);
      bakeColours(root);
      expect(meshes(root)).toEqual([sibling, driven]);
    }
  });

  // A fading part is sorted on its own: joined, three.js would sort the lot as one (#199).
  it.each([{ transparent: true }, { opacity: 0.5 }])('leaves a see-through material as exported (%o)', (through) => {
    const parts = [0, 1].map(() => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(through)));
    const root = new THREE.Group().add(...parts);
    bakeColours(root);
    expect(meshes(root)).toEqual(parts);
  });

  it('does not join what is placed differently', () => {
    const make = () => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const [a, b] = [make(), make()];
    b.position.x = 2;
    const root = new THREE.Group().add(a, b);
    bakeColours(root);
    expect(meshes(root)).toEqual([a, b]);
  });
});
