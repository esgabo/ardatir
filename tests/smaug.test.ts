// Smaug (#266; The Hobbit ch. 12 and 14): what content links, and how the packed model is built and
// moves on the dragon rig. Its draw calls are in drawCalls.test.ts. Everything is measured in
// fractions of his height at rest, as the site scales him, facing +z (posedBy); his left is +x.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { GAIT_PACE } from '../src/scene/modelClips.ts';
import { instantiate } from '../src/scene/models.ts';
import type { PoseAction } from '../src/data/types.ts';
import { loadCharacter, posedBy, type Vertex } from './helpers/model.ts';

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const CLIPS = ['fight', 'fly', 'fly-fire', 'idle', 'sleep', 'talk', 'walk'];
/** The clips he breathes fire in. */
const FIRE = ['fight', 'fly-fire'];
const MOMENTS = Array.from({ length: 16 }, (_, i) => i / 16);
const smaug = loadCharacter('smaug');
const character = () => built.index.characters.find((c) => c.id === 'smaug')!;
const size = (b: THREE.Box3) => b.getSize(new THREE.Vector3());
const centre = (b: THREE.Box3) => b.getCenter(new THREE.Vector3());
const box = (vs: Vertex[]) => new THREE.Box3().setFromPoints(vs.map((v) => v.p));
/** Everything but the fire, which is only there when he breathes it. */
const body = (vs: Vertex[]) => vs.filter((v) => !v.bone.startsWith('flame'));
const HEAD = /^(head|jaw|lid[LR])$/;
const WINGS = /^wing/;
const FEET = [/^pawfl$/, /^pawfr$/, /^pawhl$/, /^pawhr$/];
/** The tile is 14 units across (docs/MODELS.md, "Linking from content"). */
const TILE = 14;
/** Fractions of his height to tile units. */
const units = (of: number) => of * 0.82 * character().scale!;
const hex = (c: THREE.Color) => `#${c.getHexString()}`;

/** Every triangle carried by a bone `keep` takes, posed at rest, in the model's own metres. */
async function triangles(keep: (bone: string) => boolean) {
  const out: { t: THREE.Triangle; colour: string }[] = [];
  const m = await smaug;
  m.scene.updateMatrixWorld(true);
  m.scene.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const g = mesh.geometry, joint = g.getAttribute('skinIndex'), baked = g.getAttribute('color');
    const material = mesh.material as THREE.MeshStandardMaterial;
    const count = g.index?.count ?? g.getAttribute('position').count;
    for (let i = 0; i < count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => g.index?.getX(i + k) ?? i + k);
      if (!keep(mesh.skeleton.bones[joint.getX(a!)]!.name)) continue;
      const at = (v: number) => mesh.getVertexPosition(v, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
      const colour = material.color.clone();
      if (material.vertexColors) colour.multiply(new THREE.Color().fromBufferAttribute(baked as THREE.BufferAttribute, a!));
      out.push({ t: new THREE.Triangle(at(a!), at(b!), at(c!)), colour: hex(colour) });
    }
  });
  return out;
}

describe('what content draws him with', () => {
  it('links him to his own model, and every event he is in downloads it', () => {
    const model = 'data/models/characters/smaug/smaug.glb';
    expect(character().model).toBe(model);
    for (const id of ['smaug-comes-to-erebor', 'bilbo-meets-smaug', 'death-of-smaug']) {
      expect(built.details.find((e) => e.id === id)!.payload.map((p) => p.src), id).toContain(model);
    }
  });

  // Gabriel (#242): he cannot be true to size on a tile, so he fills about a third of the scene. The
  // tile is seen corner on, so that takes about half its width nose to tail (review of #438).
  it('fills about a third of the scene: half the tile long, a little more tip to tip', async () => {
    const m = await smaug;
    const long = units(size(box(body(posedBy(m, 'idle').all))).z);
    expect(long, 'nose to tail').toBeGreaterThan(0.45 * TILE);
    expect(long, 'nose to tail').toBeLessThan(0.52 * TILE);
    const span = Math.max(...MOMENTS.map((f) => units(size(posedBy(m, 'fly', f).of(WINGS)).x)));
    expect(span, 'tip to tip').toBeGreaterThan(0.52 * TILE);
    expect(span, 'tip to tip').toBeLessThan(0.6 * TILE);
  });

  it('dwarfs a hobbit: his head alone is as long as one is tall', async () => {
    expect(units(size(posedBy(await smaug).of(HEAD)).z)).toBeGreaterThan(0.82);
  });
});

describe('the model', () => {
  it('is within the character budget, with a clip for all he does', async () => {
    expect((await smaug).clips.map((c) => c.name).sort()).toEqual(CLIPS);
    expect(fs.statSync(path.join(root, 'assets/characters/smaug/smaug.glb')).size).toBeLessThanOrEqual(MODEL_BUDGETS.characters);
  });

  it('stands on the ground at rest, on four legs', async () => {
    const at = posedBy(await smaug);
    expect(Math.min(...at.all.map((v) => v.p.y))).toBeGreaterThan(-0.02);
    for (const foot of FEET) {
      const paw = at.of(foot);
      expect(paw.min.y, `${foot}`).toBeLessThan(0.03);
    }
    expect(centre(at.of(/^pawfl$/)).x, 'his left is +x').toBeGreaterThan(0.1);
    expect(centre(at.of(/^pawfr$/)).x).toBeLessThan(-0.1);
  });

  it('puts nothing through the ground, whatever he does', async () => {
    const m = await smaug;
    for (const clip of CLIPS) {
      for (const f of MOMENTS) {
        expect(Math.min(...body(posedBy(m, clip, f).all).map((v) => v.p.y)), `${clip} ${f}`).toBeGreaterThan(-0.025);
      }
    }
  });

  // The site cross-fades from one clip to the next by blending the bones (models.ts): halfway
  // between lying and standing nothing may be buried either.
  it('puts nothing through the ground halfway between sleeping and waking', async () => {
    const m = await smaug;
    const mixer = new THREE.AnimationMixer(m.scene);
    for (const name of ['sleep', 'idle']) {
      mixer.clipAction(m.clips.find((c) => c.name === name)!).setEffectiveWeight(0.5).play();
    }
    mixer.setTime(0.01);
    m.scene.updateMatrixWorld(true);
    const height = m.box.max.y - m.box.min.y;
    let low = Infinity;
    m.scene.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      mesh.skeleton.update();
      const v = new THREE.Vector3();
      for (let i = 0; i < mesh.geometry.getAttribute('position').count; i++) {
        low = Math.min(low, mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).y);
      }
    });
    mixer.stopAllAction();
    expect((low - m.box.min.y) / height).toBeGreaterThan(-0.05);
  });
});

// The book (ch. 12 and 14), in our own words: red-gold, with wings like a huge bat's, four legs, a
// long tail, a pale underside crusted with gems and gold, and one bare hollow on the left breast.
describe('his look', () => {
  it('is red-gold: warm on his back and flanks', async () => {
    const hide = posedBy(await smaug).all.filter((v) => /^(spine|chest|neck\d|tail\d)$/.test(v.bone));
    const warm = hide.filter((v) => v.color.r > 1.5 * v.color.b && v.color.r > v.color.g);
    expect(warm.length / hide.length).toBeGreaterThan(0.6);
  });

  it('has wings folded at rest that open wide in the air', async () => {
    const m = await smaug;
    const rest = size(posedBy(m).of(WINGS)).x;
    const open = Math.max(...MOMENTS.map((f) => size(posedBy(m, 'fly', f).of(WINGS)).x));
    expect(open).toBeGreaterThan(2 * rest);
  });

  it('is crusted underneath with gems of several colours and with gold', async () => {
    const at = posedBy(await smaug);
    const under = at.all.filter((v) => /^(spine|chest)$/.test(v.bone));
    const colours = new Set(under.map((v) => hex(v.color)));
    for (const gem of ['#c0203a', '#1f9e5a', '#2f5fd0', '#eaf4ff']) expect(colours, gem).toContain(gem);
    expect(under.some((v) => v.metalness > 0.5 && hex(v.color) === '#e8b530'), 'gold, in metal').toBe(true);
  });

  const BARE = '#7d5a50';
  const JEWELS = ['#c0203a', '#1f9e5a', '#2f5fd0', '#eaf4ff', '#e8b530'];

  /** The bare patch, its middle, the way out of his breast there, and its rim: the corners it shares
   * with the belly round it. */
  async function bareHollow() {
    const at = posedBy(await smaug);
    const bare = at.all.filter((v) => hex(v.color) === BARE);
    const belly = at.all.filter((v) => ['#e4c493', '#d3ac76'].includes(hex(v.color)));
    const rim = bare.filter((v) => belly.some((b) => b.p.distanceTo(v.p) < 1e-3));
    const mean = (vs: Vertex[]) => vs.reduce((sum, v) => sum.add(v.p), new THREE.Vector3()).divideScalar(vs.length);
    const middle = mean(rim.length ? rim : bare);
    const out = new THREE.Vector3(), ab = new THREE.Vector3(), ac = new THREE.Vector3();
    for (const { t, colour } of await triangles(() => true)) {
      if (colour === BARE) out.add(ab.subVectors(t.b, t.a).cross(ac.subVectors(t.c, t.a)));
    }
    out.normalize();
    return { at, bare, rim, middle, out };
  }

  it('has one bare patch, on the left of his breast: small, dull, and with no jewel in it', async () => {
    const { at, bare, middle } = await bareHollow();
    expect(bare.length).toBeGreaterThan(0);
    for (const v of bare) expect(v.p.x, 'on the left').toBeGreaterThan(0.01);
    const across = units(Math.max(size(box(bare)).x, size(box(bare)).y, size(box(bare)).z));
    expect(across, 'big enough to see').toBeGreaterThan(0.25);
    expect(across, 'and small enough to miss').toBeLessThan(0.55);
    const hsl = bare[0]!.color.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
    expect(hsl.s, 'dull').toBeLessThan(0.3);
    expect(hsl.l, 'darker than the belly round it').toBeLessThan(0.45);
    const jewels = at.all.filter((v) => JEWELS.includes(hex(v.color)));
    for (const j of jewels) expect(units(j.p.distanceTo(middle)), hex(j.color)).toBeGreaterThan(0.12);
  });

  it('is a hollow: its floor lies under the belly that rims it', async () => {
    const { bare, rim, middle, out } = await bareHollow();
    expect(rim.length, 'closed against the belly').toBeGreaterThan(5);
    const deepest = Math.min(...bare.map((v) => v.p.clone().sub(middle).dot(out)));
    expect(units(deepest)).toBeLessThan(-0.05);
  });

  it('is a gap in the crust: gems and gold lie close all round it', async () => {
    const { at, middle, out } = await bareHollow();
    const across = new THREE.Vector3(0, 1, 0).cross(out).normalize();
    const up = out.clone().cross(across);
    const quarters = new Set<string>();
    for (const v of at.all) {
      if (!JEWELS.includes(hex(v.color))) continue;
      const d = v.p.clone().sub(middle);
      if (units(d.length()) < 0.5) quarters.add(`${d.dot(across) > 0} ${d.dot(up) > 0}`);
    }
    expect([...quarters].sort()).toEqual(['false false', 'false true', 'true false', 'true true']);
  });

  it('shows that patch to a viewer in front of him on his left: nothing stands before it', async () => {
    const m = await smaug;
    const at = posedBy(m);
    const middle = centre(box(at.all.filter((v) => hex(v.color) === BARE)));
    const towards = new THREE.Vector3(0.75, 0.2, 0.65).normalize();
    // A foreleg or a wing before the patch would be a vertex near the sight line, out past it.
    const before = at.all.filter((v) => /^(upper|lower|paw|wing)/.test(v.bone)).filter((v) => {
      const d = v.p.clone().sub(middle);
      const along = d.dot(towards);
      return along > 0.02 && d.addScaledVector(towards, -along).length() < 0.05;
    });
    expect(before.map((v) => v.bone)).toEqual([]);
  });
});

describe('asleep on the gold', () => {
  // He lies facing as he stands (unlike a person's head-behind clip, docs/MODELS.md), so dozing off
  // and waking never spin him round.
  it('lies coiled and low, his head laid back beside him', async () => {
    const m = await smaug;
    const up = posedBy(m, 'idle'), down = posedBy(m, 'sleep');
    expect(box(body(down.all)).max.y, 'low').toBeLessThan(0.8 * box(body(up.all)).max.y);
    expect(down.of(HEAD).min.y, 'head on the ground').toBeLessThan(0.05);
    expect(down.of(HEAD).max.y).toBeLessThan(0.36);
    expect(centre(down.of(HEAD)).distanceTo(centre(down.of(/^tail5$/))), 'nose by his tail').toBeLessThan(0.8);
    expect(down.turns.get('body')!.angleTo(up.turns.get('body')!), 'not spun round').toBeLessThan(0.5);
    const s = size(box(body(down.all)));
    expect(s.z, 'curled: shorter than he stands').toBeLessThan(0.75 * size(box(body(up.all))).z);
    expect(units(Math.max(s.x, s.z)), 'and still huge').toBeGreaterThan(2.8);
  });

  it('keeps one eye a slit: that lid is shut less than the other', async () => {
    const m = await smaug;
    const open = posedBy(m).turns, asleep = posedBy(m, 'sleep').turns;
    const shut = (lid: string) => asleep.get(lid)!.angleTo(open.get(lid)!);
    expect(shut('lidR')).toBeGreaterThan(THREE.MathUtils.degToRad(40));
    expect(shut('lidL')).toBeGreaterThan(THREE.MathUtils.degToRad(20));
    expect(shut('lidR') - shut('lidL')).toBeGreaterThan(THREE.MathUtils.degToRad(8));
  });

  it('breathes, and the breath loops', async () => {
    const m = await smaug;
    const top = (f: number) => posedBy(m, 'sleep', f).of(/^chest$/).max.y;
    const heights = MOMENTS.map(top);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.01);
    expect(top(1)).toBeCloseTo(top(0), 2);
  });
});

describe('talking', () => {
  it('raises his head and works his jaw', async () => {
    const m = await smaug;
    const idle = posedBy(m, 'idle');
    const high = Math.max(...MOMENTS.map((f) => centre(posedBy(m, 'talk', f).of(/^head$/)).y));
    expect(high).toBeGreaterThan(centre(idle.of(/^head$/)).y + 0.05);
    const shut = posedBy(m).turns.get('jaw')!;
    const gape = Math.max(...MOMENTS.map((f) => posedBy(m, 'talk', f).turns.get('jaw')!.angleTo(shut)));
    expect(gape).toBeGreaterThan(THREE.MathUtils.degToRad(10));
  });
});

describe('crawling', () => {
  it('sets each foot down in turn, going back at the pace he is moved', async () => {
    const m = await smaug;
    const seconds = m.clips.find((c) => c.name === 'walk')!.duration;
    const N = 40;
    for (const foot of FEET) {
      const at = Array.from({ length: N + 1 }, (_, i) => posedBy(m, 'walk', (i % N) / N).of(foot));
      const speeds: number[] = [];
      let lifted = 0;
      for (let i = 0; i < N; i++) {
        if (at[i].min.y > 0.03) lifted++;
        if (at[i].min.y < 0.012 && at[i + 1].min.y < 0.012) {
          speeds.push((centre(at[i]).z - centre(at[i + 1]).z) / (seconds / N));
        }
      }
      expect(lifted, `${foot}: lifted`).toBeGreaterThan(3);
      expect(speeds.length, `${foot}: down`).toBeGreaterThan(5);
      speeds.sort((a, b) => a - b);
      const pace = speeds[Math.floor(speeds.length / 2)] / GAIT_PACE.walk!;
      expect(pace, `${foot}`).toBeGreaterThan(0.85);
      expect(pace, `${foot}`).toBeLessThan(1.15);
    }
  });

  it('goes low: his belly nearer the ground than when he stands', async () => {
    const m = await smaug;
    const belly = (clip: string) => posedBy(m, clip).of(/^spine$/).min.y;
    expect(belly('walk')).toBeLessThan(belly('idle') - 0.05);
  });
});

describe('in the air', () => {
  it('beats his wings in a stroke that loops', async () => {
    const m = await smaug;
    const tip = (f: number) => posedBy(m, 'fly', f).of(/^wingfinger1L$/);
    const tops = MOMENTS.map((f) => tip(f).max.y);
    expect(Math.max(...tops) - Math.min(...tops)).toBeGreaterThan(0.5);
    expect(centre(tip(0)).distanceTo(centre(tip(1)))).toBeLessThan(0.01);
  });

  it('flies level, neck out ahead and legs drawn up', async () => {
    const at = posedBy(await smaug, 'fly', 0.25);
    expect(centre(at.of(/^head$/)).z).toBeGreaterThan(centre(at.of(/^chest$/)).z + 0.6);
    expect(Math.abs(centre(at.of(/^head$/)).y - centre(at.of(/^chest$/)).y)).toBeLessThan(0.45);
    for (const foot of FEET) expect(at.of(foot).min.y, `${foot}`).toBeGreaterThan(0.15);
  });
});

describe('his fire', () => {
  const flame = (vs: Vertex[]) => vs.filter((v) => v.bone.startsWith('flame'));

  it.each(CLIPS.filter((c) => !FIRE.includes(c)))('is not there in %s', async (clip) => {
    const m = await smaug;
    for (const f of [0, 0.3, 0.7]) {
      const fire = flame(posedBy(m, clip, f).all);
      expect(fire.length).toBeGreaterThan(0);
      expect(Math.max(...size(box(fire)).toArray()), `${f}`).toBeLessThan(0.01);
    }
  });

  it('leaps from his open mouth in fight, far ahead of him', async () => {
    const m = await smaug;
    const reach = MOMENTS.map((f) => {
      const at = posedBy(m, 'fight', f);
      const fire = box(flame(at.all));
      return { long: size(fire).z, past: fire.max.z - at.of(/^head$/).max.z, gap: fire.distanceToPoint(centre(at.of(/^jaw$/))) };
    });
    const most = reach.reduce((a, b) => (b.long > a.long ? b : a));
    expect(units(most.long), 'long').toBeGreaterThan(1.8);
    expect(units(most.past), 'beyond his snout').toBeGreaterThan(1.2);
    expect(units(most.gap), 'from the mouth').toBeLessThan(0.3);
    expect(Math.min(...reach.map((r) => r.long)), 'and drawn in again').toBeLessThan(0.05);
  });

  // In flight (#440) the staging says when he breathes, by its keyframes, so the fire is out the
  // whole clip through; and the wings keep the stroke of `fly`, to fade from one to the other.
  describe('in flight', () => {
    it('is out the whole time: long, from his open mouth, ahead of him', async () => {
      const m = await smaug;
      const shut = posedBy(m).turns.get('jaw')!;
      for (const f of MOMENTS) {
        const at = posedBy(m, 'fly-fire', f);
        const fire = box(flame(at.all));
        expect(units(size(fire).length()), `long at ${f}`).toBeGreaterThan(1.8);
        expect(units(fire.max.z - at.of(/^head$/).max.z), `beyond his snout at ${f}`).toBeGreaterThan(1);
        expect(units(fire.distanceToPoint(centre(at.of(/^jaw$/)))), `from the mouth at ${f}`).toBeLessThan(0.3);
        expect(at.turns.get('jaw')!.angleTo(shut), `jaws wide at ${f}`).toBeGreaterThan(THREE.MathUtils.degToRad(25));
      }
    });

    it('pours down on what he flies over', async () => {
      const at = posedBy(await smaug, 'fly-fire', 0.25);
      const fire = box(flame(at.all));
      expect(centre(fire).y).toBeLessThan(centre(at.of(/^head$/)).y - 0.15);
    });

    it('beats his wings as in fly, stroke for stroke, legs drawn up', async () => {
      const m = await smaug;
      const length = (name: string) => m.clips.find((c) => c.name === name)!.duration;
      expect(length('fly-fire')).toBeCloseTo(length('fly'), 5);
      for (const f of MOMENTS) {
        const plain = posedBy(m, 'fly', f), fiery = posedBy(m, 'fly-fire', f);
        for (const side of ['L', 'R']) {
          const tip = new RegExp(`^wingfinger1${side}$`);
          expect(centre(fiery.of(tip)).distanceTo(centre(plain.of(tip))), `wing ${side} at ${f}`).toBeLessThan(0.08);
        }
        for (const foot of FEET) expect(fiery.of(foot).min.y, `${foot} at ${f}`).toBeGreaterThan(0.15);
      }
    });

    it('breathes a fire that flickers and loops', async () => {
      const m = await smaug;
      const end = (f: number) => centre(box(flame(posedBy(m, 'fly-fire', f).all)));
      expect(Math.max(...MOMENTS.map((f) => end(f).x)) - Math.min(...MOMENTS.map((f) => end(f).x))).toBeGreaterThan(0.01);
      expect(end(1).distanceTo(end(0))).toBeLessThan(0.02);
    });
  });

  // The site cross-fades from one clip to the next by blending the bones (actionMix), and a fire
  // half faded in is drawn: every clip that hides it must still hold it at the mouth (#440).
  it('stays at his mouth, and no longer than it is, all through a fade', async () => {
    const instance = instantiate(await smaug, units(1));
    const parts: { mesh: THREE.SkinnedMesh; fire: number[]; jaw: number[] }[] = [];
    instance.object.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      const index = mesh.geometry.getAttribute('skinIndex'), weight = mesh.geometry.getAttribute('skinWeight');
      const part = { mesh, fire: [] as number[], jaw: [] as number[] };
      for (let i = 0; i < weight.count; i++) {
        const k = [0, 1, 2, 3].reduce((a, b) => (weight.getComponent(i, b) > weight.getComponent(i, a) ? b : a));
        const bone = mesh.skeleton.bones[index.getComponent(i, k)]!.name;
        if (bone.startsWith('flame')) part.fire.push(i);
        if (bone === 'jaw') part.jaw.push(i);
      }
      parts.push(part);
    });
    const at = (mesh: THREE.SkinnedMesh, i: number) => mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
    const length = new Map((await smaug).clips.map((c) => [c.name, c.duration]));
    /** How near the mouth the fire starts and how far from it it gets, in tile units. */
    const posed = (...layers: [clip: string, phase: number, w: number][]) => {
      instance.play(layers.map(([clip, f, w]) => ({ action: clip as PoseAction, seconds: f * length.get(clip)!, w })));
      instance.object.updateMatrixWorld(true);
      for (const { mesh } of parts) mesh.skeleton.update();
      const jaw = new THREE.Box3().setFromPoints(parts.flatMap((p) => p.jaw.map((i) => at(p.mesh, i))));
      const mouth = centre(jaw);
      const fire = parts.flatMap((p) => p.fire.map((i) => at(p.mesh, i)));
      return { near: Math.min(...fire.map((v) => jaw.distanceToPoint(v))), far: Math.max(...fire.map((v) => v.distanceTo(mouth))) };
    };
    const full = Math.max(...MOMENTS.map((f) => posed(['fly-fire', f, 1]).far));
    let worst = { far: 0, near: 0, where: '' };
    const hold = (where: string, { near, far }: { near: number; far: number }) => {
      if (far > worst.far) worst = { ...worst, far, where };
      worst.near = Math.max(worst.near, near);
    };
    const eighths = MOMENTS.filter((_, i) => i % 2 === 0);
    const others = CLIPS.filter((c) => c !== 'fly-fire');
    for (const [a, b] of [...others.map((c) => ['fly-fire', c]), ...others.filter((c) => c !== 'fight').map((c) => ['fight', c])]) {
      for (const fa of eighths) {
        for (const fb of eighths) {
          for (const w of [0.1, 0.5, 0.9]) hold(`${a} ${fa} at ${w} with ${b} ${fb}`, posed([a!, fa, w], [b!, fb, 1 - w]));
        }
      }
    }
    // and between the keys of `fight` itself, where its fire comes and goes
    for (let i = 0; i < 400; i++) hold(`fight ${i / 400}`, posed(['fight', i / 400, 1]));
    expect(worst.far, `longest, ${worst.where}`).toBeLessThan(full + 0.3);
    expect(worst.near, 'from the mouth').toBeLessThan(0.3);
    instance.dispose();
  }, 30_000);

  // GLTFLoader gives a mesh one material, but three allows a list: that must not stop a figure loading.
  it('is told apart even on a mesh with a list of materials', () => {
    const material = (name: string) => Object.assign(new THREE.MeshStandardMaterial(), { name });
    const scene = new THREE.Group();
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    scene.add(new THREE.Mesh(geometry, [material('glow-fire-core'), material('glow-fire-outer')]));
    scene.add(new THREE.Mesh(geometry, [material('baked'), material('glow-fire-outer')]));
    const instance = instantiate({ scene, clips: [], box: new THREE.Box3().setFromObject(scene) }, 1);
    const shadows: boolean[] = [];
    instance.object.traverse((o) => { if ((o as THREE.Mesh).isMesh) shadows.push((o as THREE.Mesh).castShadow); });
    expect(shadows).toEqual([false, true]);
    instance.dispose();
  });

  it('shines by itself and casts no shadow', async () => {
    const instance = instantiate(await smaug, 2);
    const meshes: THREE.Mesh[] = [];
    instance.object.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
    const fire = meshes.filter((m) => (m.material as THREE.Material).name.startsWith('glow-fire'));
    expect(fire.length).toBeGreaterThan(0);
    for (const m of fire) {
      expect((m.material as THREE.MeshStandardMaterial).emissive.getHex()).toBeGreaterThan(0);
      expect(m.castShadow).toBe(false);
    }
    for (const m of meshes.filter((x) => !fire.includes(x))) expect(m.castShadow).toBe(true);
    instance.dispose();
  });

  // three.js computes a skinned mesh's culling sphere once, from the pose it is first drawn in,
  // and until he breathes the flames are scaled to nothing: a shot that did not hold that one
  // point lost the whole burst (#312).
  it('is drawn wherever it is seen, however he was posed when first drawn', async () => {
    const instance = instantiate(await smaug, 2);
    const fire: THREE.SkinnedMesh[] = [];
    instance.object.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh && (m.material as THREE.Material).name.startsWith('glow-fire')) fire.push(m);
    });
    expect(fire.length).toBeGreaterThan(0);
    const pose = (clip: PoseAction, seconds: number) => {
      instance.play([{ action: clip, seconds, w: 1 }]);
      instance.object.updateMatrixWorld(true);
      for (const m of fire) m.skeleton.update();
    };
    pose('sleep', 0);
    for (const m of fire) m.computeBoundingSphere();
    const duration = (await smaug).clips.find((c) => c.name === 'fight')!.duration;
    let tip = new THREE.Vector3(), at = 0;
    for (const f of MOMENTS) {
      pose('fight', f * duration);
      for (const m of fire) {
        const p = new THREE.Vector3();
        for (let i = 0; i < m.geometry.attributes.position!.count; i++) {
          m.applyBoneTransform(i, p.fromBufferAttribute(m.geometry.attributes.position!, i)).applyMatrix4(m.matrixWorld);
          if (p.z > tip.z) { tip = p.clone(); at = f; }
        }
      }
    }
    pose('fight', at * duration);
    // A shot that holds only the far end of the flame.
    const camera = new THREE.OrthographicCamera(-0.05, 0.05, 0.05, -0.05, 0.1, 100);
    camera.position.set(tip.x + 10, tip.y, tip.z);
    camera.lookAt(tip);
    camera.updateMatrixWorld(true);
    const view = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // what the renderer draws
    expect(fire.some((m) => !m.frustumCulled || view.intersectsObject(m))).toBe(true);
    instance.dispose();
  });
});

describe('his head', () => {
  // A brow or a frill spike that only comes near the skull hangs in the air when seen close.
  it('has every brow and frill spike rooted in his skull or jaw', async () => {
    const all = await triangles((bone) => bone === 'head');
    const skin = all.filter((f) => f.colour === '#a4301c' || f.colour === '#d3ac76').map((f) => f.t);
    const pieces = connected(all.filter((f) => f.colour === '#dc942c').map((f) => f.t));
    expect(pieces.length, 'two brows and six frill spikes').toBe(8);
    const near = new THREE.Vector3(), normal = new THREE.Vector3();
    /** How far under the skin `v` is (negative: above it), by the face nearest to it. */
    const depth = (v: THREE.Vector3) => {
      let best = Infinity, under = 0;
      for (const t of skin) {
        const d = v.distanceTo(t.closestPointToPoint(v, near));
        if (d < best) { best = d; under = v.clone().sub(near).dot(t.getNormal(normal)) < 0 ? d : -d; }
      }
      return under;
    };
    for (const piece of pieces) {
      const c = piece.reduce((s, v) => s.add(v), new THREE.Vector3()).divideScalar(piece.length);
      expect.soft(Math.max(...piece.map(depth)), `the piece at ${c.toArray().map((n) => n.toFixed(2))}`).toBeGreaterThan(0);
    }
  });
});

/** The corners of each piece of `triangles` that hangs together. */
function connected(triangles: THREE.Triangle[]): THREE.Vector3[][] {
  const key = (v: THREE.Vector3) => v.toArray().map((n) => n.toFixed(3)).join();
  const parent = new Map<string, string>(), at = new Map<string, THREE.Vector3>();
  const find = (k: string): string => (parent.get(k) === k ? k : find(parent.get(k)!));
  for (const t of triangles) {
    const keys = [t.a, t.b, t.c].map((v) => {
      const k = key(v);
      if (!parent.has(k)) { parent.set(k, k); at.set(k, v); }
      return k;
    });
    for (const k of keys.slice(1)) parent.set(find(k), find(keys[0]!));
  }
  const pieces = new Map<string, THREE.Vector3[]>();
  for (const [k, v] of at) pieces.set(find(k), [...(pieces.get(find(k)) ?? []), v]);
  return [...pieces.values()];
}
