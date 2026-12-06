// The seated clips and the instruments (#107), measured on the packed models the site loads:
// where a seated body touches its seat, and instruments that are seen only while played.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FIGURE_HEIGHT } from '../src/scene/figure.ts';
import { parseModel, type Model } from '../src/scene/models.ts';
import { SIT_HIP, sitY } from '../src/scene/seats.ts';

const DWARVES = ['thorin', 'balin', 'dwalin', 'fili', 'kili', 'dori', 'nori', 'ori', 'oin', 'gloin', 'bifur', 'bofur', 'bombur'];
/** Óin and Glóin have no instrument named in The Hobbit, ch. 1: they sing. */
const SINGERS = ['oin', 'gloin'];
const BOWED = ['fili', 'kili', 'dwalin', 'balin'];

const load = (id: string): Promise<Model> => {
  const b = fs.readFileSync(path.join(import.meta.dirname, `../assets/characters/${id}/${id}.glb`));
  return parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
};

/** The model posed by one clip at `f` of its length (or at rest), world matrices up to date. */
function posed(model: Model, clip?: string, f = 0): THREE.Object3D {
  const mixer = new THREE.AnimationMixer(model.scene);
  mixer.stopAllAction();
  if (clip) {
    const c = model.clips.find((x) => x.name === clip);
    if (!c) throw new Error(`no "${clip}" clip`);
    mixer.clipAction(c).play();
    mixer.setTime(c.duration * f);
  }
  model.scene.updateMatrixWorld(true);
  return model.scene;
}

/** Every skinned vertex, where it is now, with the bone that carries most of it. */
function vertices(scene: THREE.Object3D): { p: THREE.Vector3; bone: string; w: number }[] {
  const out: { p: THREE.Vector3; bone: string; w: number }[] = [];
  scene.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    mesh.skeleton.update();
    const index = mesh.geometry.getAttribute('skinIndex'), weight = mesh.geometry.getAttribute('skinWeight');
    for (let i = 0; i < mesh.geometry.getAttribute('position').count; i++) {
      let best = 0;
      for (let k = 1; k < 4; k++) if (weight.getComponent(i, k) > weight.getComponent(i, best)) best = k;
      const p = mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
      out.push({ p, bone: mesh.skeleton.bones[index.getComponent(i, best)].name, w: weight.getComponent(i, best) });
    }
  });
  return out;
}

const isInstrument = (bone: string) => bone.startsWith('instrument');

/** The model's height as the site scales it (the rest pose's bounds), and its floor. */
const stature = (m: Model) => ({ floor: m.box.min.y, height: m.box.max.y - m.box.min.y });

/** In the sit pose: how high the soles and the underside of the thighs are, as fractions of the figure's height. */
async function seated(id: string, clip: string, f: number) {
  const m = await load(id);
  const { floor, height } = stature(m);
  const vs = vertices(posed(m, clip, f)).filter((v) => !isInstrument(v.bone));
  const lowest = (of: typeof vs) => (Math.min(...of.map((v) => v.p.y)) - floor) / height;
  return {
    soles: lowest(vs.filter((v) => v.bone.startsWith('foot') || v.bone.startsWith('toe'))),
    // the thigh limbs themselves, not the hems that only partly follow them
    seat: lowest(vs.filter((v) => v.bone.startsWith('thigh') && v.w > 0.99)),
  };
}

describe('sitting', () => {
  const cases: [string, keyof typeof SIT_HIP, string[]][] = [['bilbo', 'hobbit', ['sit']], ...DWARVES.map(
    (d) => [d, 'dwarf', ['sit', 'play']] as [string, keyof typeof SIT_HIP, string[]])];

  it.each(cases)('%s sits with feet on the floor and the thighs at SIT_HIP', async (id, body, clips) => {
    for (const clip of clips) {
      for (const f of [0, 0.25, 0.6]) {
        const s = await seated(id, clip, f);
        expect(Math.abs(s.soles), `${clip} ${f}: soles`).toBeLessThan(0.025);
        expect(s.seat, `${clip} ${f}: underside of the thighs`).toBeGreaterThan(SIT_HIP[body] - 0.015);
        expect(s.seat, `${clip} ${f}: underside of the thighs`).toBeLessThan(SIT_HIP[body] + 0.015);
      }
    }
  });

  // What is not a leg stays on top of the seat: a tunic or a coat that hangs through it shows
  // under a chair.
  it.each(cases)('%s hangs nothing through the seat', async (id, body, clips) => {
    const m = await load(id);
    const { floor, height } = stature(m);
    for (const clip of clips) {
      const over = vertices(posed(m, clip)).filter((v) => !/^(shin|foot|instrument)/.test(v.bone));
      expect((Math.min(...over.map((v) => v.p.y)) - floor) / height, clip).toBeGreaterThan(SIT_HIP[body] - 0.04);
    }
  });

  it('a keyframe\'s y puts that underside on the seat: seat height less SIT_HIP at the figure\'s size', () => {
    expect(sitY(0.22, 'dwarf', 1.28)).toBeCloseTo(0.22 - SIT_HIP.dwarf * FIGURE_HEIGHT * 1.28);
    expect(sitY(0.22, 'hobbit', 1)).toBeCloseTo(0.22 - SIT_HIP.hobbit * FIGURE_HEIGHT);
    // Bag End's chairs are about a dwarf's seat, and high for a hobbit.
    expect(Math.abs(sitY(0.22, 'dwarf', 1.28))).toBeLessThan(0.03);
    expect(sitY(0.22, 'hobbit', 1)).toBeGreaterThan(0.03);
  });
});

describe('the instruments', () => {
  /** The scale of every instrument bone while `clip` plays at `f`. */
  async function scales(id: string, clip: string | undefined, f = 0): Promise<Record<string, number>> {
    const scene = posed(await load(id), clip, f);
    const out: Record<string, number> = {};
    scene.traverse((o) => { if ((o as THREE.Bone).isBone && isInstrument(o.name)) out[o.name] = o.getWorldScale(new THREE.Vector3()).length() / Math.sqrt(3); });
    return out;
  }

  it.each(DWARVES.filter((d) => !SINGERS.includes(d)))('%s has an instrument, seen only while playing', async (id) => {
    const names = BOWED.includes(id) ? ['instrument', 'instrumentbow'] : ['instrument'];
    for (const clip of (await load(id)).clips.map((c) => c.name)) {
      for (const f of [0, 0.5]) {
        const s = await scales(id, clip, f);
        expect(Object.keys(s).sort(), clip).toEqual(names);
        for (const [bone, scale] of Object.entries(s)) expect(scale, `${clip} ${f}: ${bone}`).toBeCloseTo(clip === 'play' ? 1 : 0, 2);
      }
    }
    expect(vertices(posed(await load(id))).some((v) => isInstrument(v.bone))).toBe(true);
  });

  it.each(SINGERS)('%s sings: no instrument', async (id) => {
    expect(await scales(id, 'play')).toEqual({});
  });

  // A model is scaled from its rest pose, where the instruments are still full size.
  it.each(DWARVES)('%s is no taller for carrying one', async (id) => {
    const m = await load(id);
    const body = vertices(posed(m)).filter((v) => !isInstrument(v.bone)).map((v) => v.p.y);
    expect(m.box.max.y).toBeCloseTo(Math.max(...body), 2);
    expect(m.box.min.y).toBeCloseTo(Math.min(...body), 2);
  });
});

describe('the clips', () => {
  const OLD = ['fight', 'hide', 'idle', 'run', 'talk', 'walk'];
  it.each(DWARVES)('%s has its old clips, sit and play', async (id) => {
    expect((await load(id)).clips.map((c) => c.name).sort()).toEqual([...OLD, 'play', 'sit'].sort());
  });
  it('Bilbo at home has his old clips and sit', async () => {
    expect((await load('bilbo')).clips.map((c) => c.name).sort()).toEqual([...OLD, 'sit'].sort());
  });

  // Hands move to the instrument, or a singer's chest and head: playing is not just sitting.
  it.each(DWARVES)('%s moves while playing', async (id) => {
    const m = await load(id);
    const bone = SINGERS.includes(id) ? ['chest', 'head'] : ['handL', 'handR'];
    const at = (f: number) => {
      const scene = posed(m, 'play', f);
      return bone.flatMap((n) => scene.getObjectByName(n)!.quaternion.toArray());
    };
    const poses = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9].map(at);
    const moved = Math.max(...poses.flatMap((p) => p.map((v, i) => Math.abs(v - poses[0][i]))));
    expect(moved).toBeGreaterThan(0.02);
  });
});
