// Dáin Ironfoot (#262): what content links and what the packed model holds. The Hobbit ch. 17 gives
// his folk their gear (a mail hauberk to the knees, caps of iron, mattocks, forked beards thrust
// into their belts). drawCalls.test.ts checks that the join keeps
// his shape and colours.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { loadCharacter, vertices } from './helpers/model.ts';

const root = path.resolve(import.meta.dirname, '..');
const file = path.join(root, 'assets/characters/dain/dain.glb');

/** Dáin posed by `clip` at `f` of its length, or at rest: his vertices in fractions of his height. */
async function posed(clip?: string, f = 0) {
  const m = await loadCharacter('dain');
  const mixer = new THREE.AnimationMixer(m.scene);
  if (clip) {
    const c = m.clips.find((x) => x.name === clip)!;
    mixer.clipAction(c).play();
    mixer.setTime(c.duration * f);
  }
  const height = m.box.max.y - m.box.min.y;
  const all = vertices(m.scene).map((v) => ({ ...v, p: v.p.clone().setY(v.p.y - m.box.min.y).divideScalar(height) }));
  mixer.stopAllAction();
  const of = (bone: RegExp) => new THREE.Box3().setFromPoints(all.filter((v) => bone.test(v.bone)).map((v) => v.p));
  return { all, of, mattock: of(/^mattock$/), handR: of(/^handR$/), head: of(/^head$/), chest: of(/^chest$/) };
}

/** The parts of the packed file in one material, before the site joins the colours: boxes in fractions of his height. */
async function inMaterial(name: string) {
  const b = fs.readFileSync(file);
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, '');
  gltf.scene.updateMatrixWorld(true);
  const all = new THREE.Box3(), points: THREE.Vector3[] = [], materials: THREE.MeshStandardMaterial[] = [];
  gltf.scene.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    mesh.skeleton.update();
    const material = mesh.material as THREE.MeshStandardMaterial;
    for (let i = 0; i < mesh.geometry.getAttribute('position').count; i++) {
      const p = mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
      all.expandByPoint(p);
      if (material.name === name) { points.push(p); materials.push(material); }
    }
  });
  const height = all.max.y - all.min.y;
  const fractions = points.map((p) => p.clone().setY(p.y - all.min.y).divideScalar(height));
  return { points: fractions, box: new THREE.Box3().setFromPoints(fractions), material: materials[0] };
}

describe('Dáin', () => {
  it('is drawn from his own model', () => {
    const dain = buildContent(path.join(root, 'content')).index.characters.find((c) => c.id === 'dain')!;
    expect(dain.model).toBe('data/models/characters/dain/dain.glb');
  });

  // At Azanulbizar he is a stripling (Appendix A), not the old lord: a track can ask for the placeholder (#260).
  it('is not drawn as the old lord at Azanulbizar', () => {
    const built = buildContent(path.join(root, 'content'));
    const usual = built.index.characters.find((c) => c.id === 'dain')!.model;
    const battle = built.details.find((x) => x.id === 'battle-of-azanulbizar')!;
    expect(battle.tracks.find((t) => t.characterId === 'dain')!.model ?? usual).not.toBe(usual);
    expect(battle.payload.map((f) => f.src)).not.toContain(usual);
  });

  it('is within the budget, with the base six clips and no instrument', async () => {
    const m = await loadCharacter('dain');
    expect(m.clips.map((c) => c.name).sort()).toEqual(['fight', 'hide', 'idle', 'run', 'talk', 'walk']);
    expect(fs.statSync(file).size).toBeLessThanOrEqual(MODEL_BUDGETS.characters);
    expect(vertices(m.scene).filter((v) => v.bone.startsWith('instrument'))).toEqual([]);
  });

  // Cloth and metal: a finish is a draw call, and the battle he stands in has few to spare.
  it('is two draw calls', async () => {
    const m = await loadCharacter('dain');
    let meshes = 0;
    m.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes++; });
    expect(meshes).toBe(2);
  });

  // The same passage has his folk shod with iron. At rest the mattock is at his hand, so the lowest iron is on his feet.
  it('is shod with iron', async () => {
    const { box } = await inMaterial('iron');
    expect(box.min.y).toBeLessThan(0.02);
  });

  // A knee is about a quarter of a dwarf's height up.
  it('wears a hauberk of steel mail to his knees', async () => {
    const { box, material } = await inMaterial('mail');
    expect(material.metalness).toBeGreaterThan(0.3);
    expect(box.min.y).toBeLessThan(0.28);
    expect(box.max.y).toBeGreaterThan(0.7);
  });

  // The belt is a little under half his height up.
  it('has a red-brown beard forked and thrust into his belt', async () => {
    const { points, box, material } = await inMaterial('beard');
    const { r, g, b } = material.color.clone().convertLinearToSRGB();
    expect(r).toBeGreaterThan(g * 1.4);
    expect(g).toBeGreaterThan(b);
    const belt = await inMaterial('dain_belt');
    expect(box.min.y).toBeLessThan(belt.box.max.y);
    expect(box.min.y).toBeGreaterThan(belt.box.min.y - 0.06);
    const ends = points.filter((p) => p.y < belt.box.max.y + 0.06);
    expect(ends.some((p) => p.x > 0.03)).toBe(true);
    expect(ends.some((p) => p.x < -0.03)).toBe(true);
    expect(ends.filter((p) => Math.abs(p.x) < 0.015)).toEqual([]);
  });

  // At rest the mattock lies forward from his hand, so its haft never changes how tall he is made.
  it('is no taller for the mattock he carries', async () => {
    const { mattock, head } = await posed();
    expect(mattock.isEmpty()).toBe(false);
    expect(mattock.max.y).toBeLessThan(head.max.y);
    expect(mattock.min.y).toBeGreaterThan(0.2);
  });

  it.each(['idle', 'talk'])('rests on the mattock in %s: its head on the ground, a hand over the haft', async (clip) => {
    for (const f of [0, 0.3, 0.6]) {
      const { mattock, handR } = await posed(clip, f);
      expect(Math.abs(mattock.min.y), `${f}: head on the ground`).toBeLessThan(0.02);
      expect(handR.intersectsBox(mattock), `${f}: the hand on the haft`).toBe(true);
      expect(handR.getCenter(new THREE.Vector3()).y, `${f}: over its end`).toBeGreaterThan(mattock.max.y - 0.08);
    }
  });

  it.each(['walk', 'run', 'hide'])('carries it over his shoulder in %s, clear of the ground', async (clip) => {
    for (const f of [0, 0.25, 0.5, 0.75]) {
      const { mattock, handR, head, chest } = await posed(clip, f);
      expect(mattock.min.y, `${f}`).toBeGreaterThan(0.2);
      expect(handR.intersectsBox(mattock), `${f}: in the hand`).toBe(true);
      expect(mattock.max.y, `${f}: not raised`).toBeLessThan(head.max.y + 0.03);
      expect(mattock.min.z, `${f}: behind his back`).toBeLessThan(chest.min.z - 0.05);
    }
  });

  it('swings it from overhead to the front in fight, never through the ground', async () => {
    let top = 0, front = -Infinity;
    for (let i = 0; i < 12; i++) {
      const { mattock, head } = await posed('fight', i / 12);
      expect(mattock.min.y, `${i}/12`).toBeGreaterThan(0);
      top = Math.max(top, mattock.max.y - head.max.y);
      front = Math.max(front, mattock.max.z - head.max.z);
    }
    expect(top).toBeGreaterThan(0.02);
    expect(front).toBeGreaterThan(0.2);
  });
});
