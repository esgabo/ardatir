// The seated clips and the instruments (#107), measured on the packed models the site loads:
// where a seated body touches its seat, and instruments that are seen only while played.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FIGURE_HEIGHT } from '../src/scene/figure.ts';
import { parseModel, type Model } from '../src/scene/models.ts';
import { SIT_HIP, seatBody, sitY } from '../src/scene/seats.ts';
import { vertices } from './helpers/model.ts';

const DWARVES = ['thorin', 'balin', 'dwalin', 'fili', 'kili', 'dori', 'nori', 'ori', 'oin', 'gloin', 'bifur', 'bofur', 'bombur'];
/** Óin and Glóin have no instrument named in The Hobbit, ch. 1: they sing. */
const SINGERS = ['oin', 'gloin'];
const BOWED = ['fili', 'kili', 'dwalin', 'balin'];
/** They sit on stumps round their fire (Roast Mutton, ch. 2). */
const TROLLS = ['william', 'bert', 'tom'];

const loadFile = (id: string, file: string): Promise<Model> => {
  const b = fs.readFileSync(path.join(import.meta.dirname, `../assets/characters/${id}/${file}.glb`));
  return parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
};
/** A character's model, or one of its variants (`bilbo/bilbo-grieving`). */
const load = (id: string): Promise<Model> => {
  const [dir, file = dir] = id.split('/');
  return loadFile(dir!, file!);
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
    (d) => [d, 'dwarf', ['sit', 'play']] as [string, keyof typeof SIT_HIP, string[]]),
    ['beorn', 'tallfolk', ['sit']], ['bard', 'tallfolk', ['sit']], ['the-master', 'tallfolk', ['sit']], ['gollum', 'gollum', ['sit']], ['great-goblin', 'goblin', ['sit']],
  ...TROLLS.map((d) => [d, 'troll', ['sit']] as [string, keyof typeof SIT_HIP, string[]])];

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

  // Grieving, he draws his feet up onto the stone he sits on, so none of him hangs down it (#305).
  it('bilbo-grieving sits with his soles on the seat beside him, not below it', async () => {
    for (const f of [0, 0.25, 0.6]) {
      const s = await seated('bilbo/bilbo-grieving', 'sit', f);
      expect(s.soles, `sit ${f}: soles`).toBeGreaterThan(SIT_HIP.hobbit - 0.025);
      expect(s.soles, `sit ${f}: soles`).toBeLessThan(SIT_HIP.hobbit + 0.03);
      expect(s.seat, `sit ${f}: underside of the thighs`).toBeGreaterThan(SIT_HIP.hobbit - 0.015);
    }
  });

  // What is not a leg stays on top of the seat: a tunic or a coat that hangs through it shows
  // under a chair.
  // The trolls aren't asked: their stumps and boulder are solid to the ground, so a loincloth
  // hem that drops past the seat is inside the wood and unseen.
  it.each([...cases.filter(([, body]) => body !== 'troll'), ['bilbo/bilbo-grieving', 'hobbit', ['sit']] as (typeof cases)[number]])('%s hangs nothing through the seat', async (id, body, clips) => {
    const m = await load(id);
    const { floor, height } = stature(m);
    for (const clip of clips) {
      const over = vertices(posed(m, clip)).filter((v) => !/^(shin|foot|instrument)/.test(v.bone));
      expect((Math.min(...over.map((v) => v.p.y)) - floor) / height, clip).toBeGreaterThan(SIT_HIP[body] - 0.04);
    }
  });

  // A robed man has no thigh limb to measure, and his robe and cloak fall past the seat as cloth
  // does: so the hip joint itself, a thigh above the seat, with all above the waist clear of it.
  it('gandalf sits with feet on the floor and his hips a thigh above SIT_HIP (#286)', async () => {
    for (const f of [0, 0.25, 0.6]) {
      const m = await load('gandalf');
      const { floor, height } = stature(m);
      const root = posed(m, 'sit', f);
      const vs = vertices(root);
      const low = (re: RegExp) => (Math.min(...vs.filter((v) => re.test(v.bone)).map((v) => v.p.y)) - floor) / height;
      const hip = (root.getObjectByName('thighL')!.getWorldPosition(new THREE.Vector3()).y - floor) / height;
      expect(Math.abs(low(/^foot/)), `sit ${f}: soles`).toBeLessThan(0.025);
      expect(hip, `sit ${f}: hip joint`).toBeGreaterThan(SIT_HIP.tallfolk + 0.02);
      expect(hip, `sit ${f}: hip joint`).toBeLessThan(SIT_HIP.tallfolk + 0.06);
      expect(low(/^(spine|chest|neck|head|beard|upper_arm|forearm|handL)/), `sit ${f}: above the waist`).toBeGreaterThan(SIT_HIP.tallfolk);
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

describe('Gandalf\'s robe (#286)', () => {
  // Weighted to the thighs alone, the hem ran straight on past bent knees: an open cone on the
  // sleeper, and a tube out in front of a seated man.
  it.each(['sit', 'sleep'])('follows the shins in %s: no hem reaches further from his knees than his boots', async (clip) => {
    const m = await load('gandalf');
    const root = posed(m, clip);
    const vs = vertices(root);
    const knee = root.getObjectByName('shinL')!.getWorldPosition(new THREE.Vector3());
    const ankle = root.getObjectByName('footL')!.getWorldPosition(new THREE.Vector3());
    const along = ankle.clone().sub(knee).normalize();
    // How far each reaches down the shin, past the knee: the robe's hem, and the boots.
    const reach = (of: typeof vs) => Math.max(...of.map((v) => v.p.clone().sub(knee).dot(along)));
    const robe = vs.filter((v) => /^(thigh|shin)L$/.test(v.bone));
    const boots = vs.filter((v) => v.bone === 'footL');
    expect(robe.length).toBeGreaterThan(0);
    expect(boots.length).toBeGreaterThan(0);
    expect(reach(robe)).toBeLessThan(reach(boots) + 0.02);
    // And the hem lies round the shin, not beside it.
    const off = (p: THREE.Vector3) => p.clone().sub(knee).sub(along.clone().multiplyScalar(p.clone().sub(knee).dot(along))).length();
    const down = robe.filter((v) => v.p.clone().sub(knee).dot(along) > 0.6 * knee.distanceTo(ankle));
    expect(down.length, 'the robe comes down over the shins').toBeGreaterThan(0);
    // Seated, the back of a robe falls straight from the lap: only what is beside or before him counts.
    const hem = clip === 'sit' ? down.filter((v) => v.p.z > knee.z - 0.1) : down;
    expect(hem.length).toBeGreaterThan(0);
    expect(Math.max(...hem.map((v) => off(v.p)))).toBeLessThan(0.34);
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

  // Bard's yew bow and its string are bones of their own (#259), full size only in `fight`.
  it('Bard\'s bow is seen only while he draws it; the Master has none', async () => {
    const bows = async (id: string, clip?: string, f = 0) => {
      const out: Record<string, number> = {};
      posed(await load(id), clip, f).traverse((o) => { if ((o as THREE.Bone).isBone && o.name.startsWith('bow')) out[o.name] = o.getWorldScale(new THREE.Vector3()).length() / Math.sqrt(3); });
      return out;
    };
    for (const clip of (await load('bard')).clips.map((c) => c.name)) {
      for (const f of [0, 0.5]) {
        const s = await bows('bard', clip, f);
        expect(Object.keys(s).sort(), clip).toEqual(['bow', 'bow_arrow', 'bow_string']);
        for (const [bone, scale] of Object.entries(s)) expect(scale, `${clip} ${f}: ${bone}`).toBeCloseTo(clip === 'fight' ? 1 : 0, 2);
      }
    }
    expect(await bows('the-master')).toEqual({});
  });

  // The arrow is nocked on the string, flies at the loose and is nocked again before the next draw
  // (#259); there is one black arrow, and once loosed it is gone for good (#299).
  it.each([['bard', true], ['bard-black-arrow', false]])('%s: the arrow is on the string while he draws and gone from the loose', async (file, another) => {
    const arrow = async (f: number) => {
      let k = -1;
      posed(await loadFile('bard', file), 'fight', f).traverse((o) => { if ((o as THREE.Bone).isBone && o.name === 'bow_arrow') k = o.getWorldScale(new THREE.Vector3()).length() / Math.sqrt(3); });
      return k;
    };
    for (const f of [0.02, 0.3, 0.6, 0.77, ...another ? [0.95] : []]) expect(await arrow(f), `nocked at ${f}`).toBeCloseTo(1, 2);
    for (const f of [0.82, 0.86, ...another ? [] : [0.95, 0.99]]) expect(await arrow(f), `loosed at ${f}`).toBeCloseTo(0, 2);
  });

  // At full draw the drawing elbow is behind the shoulder at its height, not up beside his head (review of PR 371).
  it('Bard\'s drawing elbow stays near the height of his shoulder at full draw', async () => {
    const m = await load('bard');
    for (const f of [0.55, 0.65, 0.75]) {
      const scene = posed(m, 'fight', f);
      const at = (name: string) => { let y = NaN; scene.traverse((o) => { if (o.name === name) y = o.getWorldPosition(new THREE.Vector3()).y; }); return y; };
      const { height } = stature(m);
      expect(Math.abs(at('forearmR') - at('upper_armR')) / height, `elbow vs shoulder at ${f}`).toBeLessThan(0.07);
      expect(at('head') - at('forearmR'), `elbow below the head at ${f}`).toBeGreaterThan(0.05);
    }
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
    expect((await load(id)).clips.map((c) => c.name).sort()).toEqual([...OLD, 'lie', 'play', 'sit', 'sleep'].sort());
  });
  it('Beorn has the base six, sit, sleep and lie (#260)', async () => {
    expect((await load('beorn')).clips.map((c) => c.name).sort()).toEqual([...OLD, 'lie', 'sit', 'sleep'].sort());
  });
  it.each(['bard', 'the-master'])('%s has the base six and sit (#259)', async (id) => {
    expect((await load(id)).clips.map((c) => c.name).sort()).toEqual([...OLD, 'sit'].sort());
  });
  it('Gandalf has the base six, sit, sleep and lie (#286)', async () => {
    expect((await load('gandalf')).clips.map((c) => c.name).sort()).toEqual([...OLD, 'lie', 'sit', 'sleep'].sort());
  });
  it('the Great Goblin has the base six, lie and sit (#263)', async () => {
    expect((await load('great-goblin')).clips.map((c) => c.name).sort()).toEqual([...OLD, 'lie', 'sit'].sort());
  });
  it('Bilbo at home has his old clips and sit', async () => {
    expect((await load('bilbo')).clips.map((c) => c.name).sort()).toEqual([...OLD, 'lie', 'sit', 'sleep'].sort());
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

describe('who has a seat to ride on (#291)', () => {
  it('wizards, men and elves sit on the tallfolk rig; a dragon has no seat', () => {
    for (const k of ['wizard', 'man', 'elf']) expect(seatBody(k)).toBe('tallfolk');
    expect(seatBody('hobbit')).toBe('hobbit');
    expect(seatBody('dragon')).toBeUndefined();
  });
});
