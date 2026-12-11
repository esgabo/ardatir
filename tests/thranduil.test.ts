// The Elvenking (#258): what content links and what the packed models hold. The Hobbit ch. 8 gives
// him a crown of berries and red leaves, for it was autumn, and a carved staff of oak in his hand.
// The staff is a carried thing, so it is a second model of him (#256). Without it he fights with a
// sword, seen only in `fight`. The chapter gives him golden hair too; what keeps him clear of the
// films' figure is the book's crown, a low wreath of leaves and berries and no tall spikes.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { parseModel } from '../src/scene/models.ts';
import { SIT_HIP } from '../src/scene/seats.ts';
import { vertices } from './helpers/model.ts';

const root = path.resolve(import.meta.dirname, '..');
const MODELS = ['thranduil', 'thranduil-staff'];
const CLIPS = ['fight', 'hide', 'idle', 'run', 'sit', 'talk', 'walk'];
const file = (id: string) => path.join(root, `assets/characters/thranduil/${id}.glb`);

async function load(id: string) {
  const b = fs.readFileSync(file(id));
  return parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
}

/** The model posed by `clip` at `f` of its length, or at rest: vertices in fractions of its height. */
async function posed(id: string, clip?: string, f = 0) {
  const m = await load(id);
  const mixer = new THREE.AnimationMixer(m.scene);
  if (clip) {
    const c = m.clips.find((x) => x.name === clip)!;
    mixer.clipAction(c).play();
    mixer.setTime(c.duration * f);
  }
  m.scene.updateMatrixWorld(true);
  const height = m.box.max.y - m.box.min.y;
  const all = vertices(m.scene).map((v) => ({ ...v, p: v.p.clone().setY(v.p.y - m.box.min.y).divideScalar(height) }));
  const of = (bone: RegExp) => all.filter((v) => bone.test(v.bone)).map((v) => v.p);
  const box = (bone: RegExp) => new THREE.Box3().setFromPoints(of(bone));
  return { all, of, box };
}

describe('the Elvenking', () => {
  it('is linked from content with his bare-handed model', () => {
    const built = buildContent(path.join(root, 'content'));
    const usual = built.index.characters.find((c) => c.id === 'thranduil')!.model;
    expect(usual).toBe('data/models/characters/thranduil/thranduil.glb');
  });

  it.each(MODELS)('%s is within budget, with the base clips and sit', async (id) => {
    expect(fs.statSync(file(id)).size).toBeLessThanOrEqual(MODEL_BUDGETS.characters);
    expect((await load(id)).clips.map((c) => c.name).sort()).toEqual(CLIPS);
  });

  it.each(MODELS)('%s is one draw call', async (id) => {
    let meshes = 0;
    (await load(id)).scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes++; });
    expect(meshes).toBe(1);
  });

  it.each(MODELS)('%s sits with feet on the floor, thighs on the seat and only his cloak behind and below it', async (id) => {
    for (const f of [0, 0.25, 0.6]) {
      const { of, all } = await posed(id, 'sit', f);
      const low = (re: RegExp) => Math.min(...of(re).map((p) => p.y));
      expect(Math.abs(low(/^foot/)), `sit ${f}: soles`).toBeLessThan(0.025);
      const thighs = Math.min(...all.filter((v) => v.bone.startsWith('thigh') && v.w > 0.99).map((v) => v.p.y));
      expect(thighs, `sit ${f}: underside of the thighs`).toBeGreaterThan(SIT_HIP.tallfolk - 0.015);
      expect(thighs, `sit ${f}: underside of the thighs`).toBeLessThan(SIT_HIP.tallfolk + 0.015);
      expect(low(/^(hips|spine|chest|neck|head|hair|thigh|upper_arm|forearm|hand)/), `sit ${f}: over the seat`)
        .toBeGreaterThan(SIT_HIP.tallfolk - 0.04);
      // the cloak falls past the seat, behind him, as Gandalf's does (#286); the model faces +z
      const fallen = of(/^cloak/).filter((p) => p.y < SIT_HIP.tallfolk - 0.04);
      expect(fallen.length, `sit ${f}: the cloak falls`).toBeGreaterThan(0);
      expect(Math.max(...fallen.map((p) => p.z)), `sit ${f}: behind him`).toBeLessThan(-0.04);
      expect(Math.min(...of(/^cloak/).map((p) => p.y)), `sit ${f}: not through the floor`).toBeGreaterThan(-0.01);
    }
  });

  // The crown is how he is told from the other elves at the default framing.
  it('wears a crown of red leaves and berries about his head', async () => {
    const m = await load('thranduil');
    const height = m.box.max.y - m.box.min.y;
    let red = 0;
    m.scene.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      const position = mesh.geometry.getAttribute('position');
      const colour = mesh.geometry.getAttribute('color');
      for (let i = 0; i < position.count; i++) {
        const p = mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
        if ((p.y - m.box.min.y) / height < 0.92) continue;
        if (colour.getX(i) > 2.5 * colour.getY(i) && colour.getX(i) > 2.5 * colour.getZ(i)) red++;
      }
    });
    expect(red).toBeGreaterThan(40);
  });

  it.each(MODELS)('%s wears it low: nothing of it stands tall over his head', async (id) => {
    const m = await load(id);
    let crown = -Infinity;
    let hair = -Infinity;
    m.scene.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      const index = mesh.geometry.getAttribute('skinIndex');
      const colour = mesh.geometry.getAttribute('color');
      for (let i = 0; i < colour.count; i++) {
        if (mesh.skeleton.bones[index.getX(i)].name !== 'head') continue;
        const p = mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
        const [r, g, b] = [colour.getX(i), colour.getY(i), colour.getZ(i)];
        if (r > 2.5 * g && r > 2.5 * b) crown = Math.max(crown, p.y);
        else if (r > 0.5 && g > 0.3 && b < 0.25) hair = Math.max(hair, p.y);
      }
    });
    // no further than 2 cm over the top of his hair
    expect(crown - hair).toBeLessThan(0.02);
  });
});

describe('his looks beside the book and Elrond', () => {
  it.each(MODELS)('%s has the golden hair the book gives him', async (id) => {
    const m = await load(id);
    let hair = 0;
    m.scene.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      const index = mesh.geometry.getAttribute('skinIndex');
      const colour = mesh.geometry.getAttribute('color');
      for (let i = 0; i < colour.count; i++) {
        if (!mesh.skeleton.bones[index.getX(i)].name.startsWith('hair')) continue;
        hair++;
        // linear colour
        expect(colour.getX(i)).toBeGreaterThan(0.5);
        expect(colour.getY(i)).toBeGreaterThan(0.3);
        expect(colour.getZ(i)).toBeLessThan(0.25);
      }
    });
    expect(hair).toBeGreaterThan(0);
  });

  // Both are built on the same joints, and the crown counts in the height the site scales.
  it('holds his head as high as Elrond, crown or no crown', async () => {
    const built = buildContent(path.join(root, 'content'));
    const head = async (id: string) => {
      const b = fs.readFileSync(path.join(root, `assets/characters/${id}/${id}.glb`));
      const m = await parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
      m.scene.updateMatrixWorld(true);
      const at = m.scene.getObjectByName('head')!.getWorldPosition(new THREE.Vector3()).y;
      const scale = built.index.characters.find((c) => c.id === id)!.scale!;
      return ((at - m.box.min.y) / (m.box.max.y - m.box.min.y)) * scale;
    };
    expect(Math.abs((await head('thranduil')) / (await head('elrond')) - 1)).toBeLessThan(0.01);
  });
});

describe('the sword', () => {
  const scale = async (clip: string, f: number) => {
    const m = await load('thranduil');
    const mixer = new THREE.AnimationMixer(m.scene);
    mixer.clipAction(m.clips.find((c) => c.name === clip)!).play();
    mixer.setTime(m.clips.find((c) => c.name === clip)!.duration * f);
    m.scene.updateMatrixWorld(true);
    return m.scene.getObjectByName('sword')!.getWorldScale(new THREE.Vector3()).x;
  };

  it.each(CLIPS)('is seen only in fight: %s', async (clip) => {
    for (const f of [0, 0.5]) expect(await scale(clip, f)).toBeCloseTo(clip === 'fight' ? 1 : 0, 2);
  });

  it('is in his hand through the stroke, and out of the ground', async () => {
    for (const f of [0, 0.125, 0.25, 0.4, 0.6, 0.8]) {
      const { box } = await posed('thranduil', 'fight', f);
      const sword = box(/^sword$/);
      expect(sword.getSize(new THREE.Vector3()).length(), `${f}: a blade`).toBeGreaterThan(0.3);
      expect(sword.min.y, `${f}`).toBeGreaterThan(0);
      expect(box(/^handR$/).expandByScalar(0.03).intersectsBox(sword), `${f}: in his hand`).toBe(true);
    }
  });
});

describe('the staff', () => {
  it.each(['idle', 'talk', 'sit'])('stands on the floor beside him in %s, its head above his shoulder', async (clip) => {
    for (const f of [0, 0.5]) {
      const { box, all } = await posed('thranduil-staff', clip, f);
      const staff = box(/^staff$/);
      expect(Math.abs(staff.min.y), `${clip} ${f}: foot`).toBeLessThan(0.03);
      const shoulder = Math.max(...all.filter((v) => v.bone.startsWith('upper_arm')).map((v) => v.p.y));
      expect(staff.max.y, `${clip} ${f}: head`).toBeGreaterThan(shoulder);
      expect(box(/^handR$/).expandByScalar(0.02).intersectsBox(staff), `${clip} ${f}: in his hand`).toBe(true);
    }
  });

  it.each(['walk', 'run', 'hide', 'fight'])('stays in his hand and out of the ground in %s', async (clip) => {
    for (const f of [0, 0.25, 0.5, 0.75]) {
      const { box } = await posed('thranduil-staff', clip, f);
      const staff = box(/^staff$/);
      expect(staff.min.y, `${clip} ${f}`).toBeGreaterThan(-0.01);
      expect(box(/^handR$/).expandByScalar(0.03).intersectsBox(staff), `${clip} ${f}: in his hand`).toBe(true);
    }
  });

  // A model is scaled from its rest pose: he must be the same king with or without it.
  it('does not change how tall he stands', async () => {
    const [bare, staff] = await Promise.all(MODELS.map(load));
    expect(staff.box.max.y - staff.box.min.y).toBeCloseTo(bare.box.max.y - bare.box.min.y, 2);
  });
});
