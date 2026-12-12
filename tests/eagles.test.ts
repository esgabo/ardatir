// The Lord of the Eagles (#265; The Hobbit ch. 6 and 17): what content links, and how the packed
// model is built and moves on the eagle rig. Its draw calls are in drawCalls.test.ts. Everything is
// measured in fractions of its height at rest, as the site scales it, facing +z (posedBy).

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { GAIT_PACE } from '../src/scene/modelClips.ts';
import { loadCharacter, posedBy } from './helpers/model.ts';

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const CLIPS = ['fight', 'fly', 'idle', 'talk', 'walk'];
const MOMENTS = Array.from({ length: 16 }, (_, i) => i / 16);
const lord = loadCharacter('lord-of-the-eagles');
const size = (b: THREE.Box3) => b.getSize(new THREE.Vector3());
const centre = (b: THREE.Box3) => b.getCenter(new THREE.Vector3());

/**
 * How high the back is in flight, where a rider sits, as a fraction of the Lord's height at rest
 * (`SADDLE` in scripts/models/blender/eagles.py; docs/MODELS.md, "Riders"). A staging's `y` for a
 * rider is the eagle's own `y` plus this times his height in tile units, less the rider's seated
 * hip height (`sitY`).
 */
const SADDLE = 0.71;

describe('what content draws him with', () => {
  it.each(['rescued-by-the-eagles', 'battle-of-five-armies'])('is drawn from his own model, and %s downloads it', (event) => {
    const model = 'data/models/characters/lord-of-the-eagles/lord-of-the-eagles.glb';
    expect(built.index.characters.find((c) => c.id === 'lord-of-the-eagles')!.model).toBe(model);
    expect(built.details.find((x) => x.id === event)!.payload.map((p) => p.src)).toContain(model);
  });
});

describe('the Lord of the Eagles', () => {
  it('is a small download with the five clips the issue names', async () => {
    expect((await lord).clips.map((c) => c.name).sort()).toEqual(CLIPS);
    expect(fs.statSync(path.join(root, 'assets/characters/lord-of-the-eagles/lord-of-the-eagles.glb')).size)
      .toBeLessThanOrEqual(MODEL_BUDGETS.characters);
  });

  // He stands, perched, as tall as the site makes him: nothing he does on the ground shrinks him, and
  // nothing goes through the ground, flying included (a takeoff at y = 0 must not bury a wingtip).
  it('stands on the ground at rest and nothing goes through it, whatever he does', async () => {
    const m = await lord;
    expect(Math.min(...posedBy(m).all.map((v) => v.p.y)), 'rest').toBeGreaterThan(-0.02);
    expect(Math.min(...posedBy(m).all.map((v) => v.p.y)), 'rest: feet on it').toBeLessThan(0.02);
    for (const clip of CLIPS) {
      for (const f of MOMENTS) {
        expect(Math.min(...posedBy(m, clip, f).all.map((v) => v.p.y)), `${clip} ${f}`).toBeGreaterThan(-0.02);
      }
    }
  });

  it('keeps his full height when he is perched and idle', async () => {
    const m = await lord;
    const rest = posedBy(m).of(/^head$/), idle = posedBy(m, 'idle').of(/^head$/);
    expect(idle.max.y).toBeGreaterThan(rest.max.y - 0.04);
  });
});

// "Great eagles ... bigger than any" (ch. 6): perched with the wings folded, he is a tall narrow
// shape, a hooked beak at the top and a tail hanging behind; in the air they are a span of three of
// his heights. Silhouette first (docs/ART.md): the shape says eagle before the colour does.
describe('perched', () => {
  it('folds his wings against his flanks: a body, not a span', async () => {
    const { all } = posedBy(await lord);
    const box = new THREE.Box3().setFromPoints(all.map((v) => v.p));
    expect(size(box).x, 'narrow').toBeLessThan(0.55);
    expect(size(box).z, 'with a tail behind him').toBeGreaterThan(0.55);
  });

  it('has a hooked beak: the tip of the upper mandible hangs below its top', async () => {
    const { all } = posedBy(await lord);
    const head = all.filter((v) => v.bone === 'head');
    const tip = head.reduce((a, b) => (b.p.z > a.p.z ? b : a));
    // the top of the beak a hand behind its tip, where the cere meets the face
    const top = Math.max(...head.filter((v) => v.p.z > tip.p.z - 0.12 && v.p.z < tip.p.z - 0.04).map((v) => v.p.y));
    expect(tip.p.y, 'hooked down').toBeLessThan(top - 0.03);
  });

  it('has golden shoulders and head on a darker body: bold blocks of colour', async () => {
    const { all } = posedBy(await lord);
    const lum = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    const mean = (vs: typeof all) => vs.reduce((s, v) => s + lum(v.color), 0) / vs.length;
    const head = all.filter((v) => v.bone === 'head' || v.bone === 'neck');
    const body = all.filter((v) => /^(hips|spine)$/.test(v.bone));
    expect(mean(head)).toBeGreaterThan(1.12 * mean(body));
  });
});

describe('in the air', () => {
  it('spreads wings three times his height from tip to tip, and flaps them', async () => {
    const m = await lord;
    const wings = (f: number) => posedBy(m, 'fly', f).of(/^(arm|fore|hand)[LR]$/);
    const widest = Math.max(...MOMENTS.map((f) => size(wings(f)).x));
    expect(widest, 'tip to tip').toBeGreaterThan(2.4);
    const tips = MOMENTS.map((f) => posedBy(m, 'fly', f).of(/^handL$/).max.y);
    expect(Math.max(...tips) - Math.min(...tips), 'the stroke').toBeGreaterThan(0.35);
  });

  it('is a stroke that loops: the last frame is the first', async () => {
    const m = await lord;
    const [a, b] = [posedBy(m, 'fly', 0).of(/^handL$/), posedBy(m, 'fly', 1).of(/^handL$/)];
    expect(centre(a).distanceTo(centre(b))).toBeLessThan(0.01);
  });

  it('lies level, his neck out ahead and his legs drawn up behind', async () => {
    const m = await lord;
    const rest = posedBy(m), flight = posedBy(m, 'fly', 0.25);
    const [r, f] = [rest, flight].map((p) => centre(p.of(/^(chest)$/)).y - centre(p.of(/^hips$/)).y);
    expect(r, 'perched, the chest is high above the hips').toBeGreaterThan(0.1);
    expect(Math.abs(f), 'flying, they are level').toBeLessThan(0.06);
    expect(centre(flight.of(/^head$/)).z, 'head ahead of the hips').toBeGreaterThan(centre(flight.of(/^hips$/)).z + 0.3);
    expect(flight.of(/^foot[LR]$/).max.y, 'feet drawn up').toBeGreaterThan(0.1);
  });

  // The back is a platform a dwarf can sit on (the issue: "a saddle point at the back"): level,
  // broad, at one height all through the stroke, and clear of the wing roots.
  it('has a back to ride on, at the same height all through the stroke', async () => {
    const m = await lord;
    const tops = MOMENTS.map((f) => {
      const { all } = posedBy(m, 'fly', f);
      const back = all.filter((v) => /^(hips|spine|chest)$/.test(v.bone) && Math.abs(v.p.x) < 0.1);
      return Math.max(...back.map((v) => v.p.y));
    });
    for (const top of tops) expect(top).toBeGreaterThan(SADDLE - 0.04);
    for (const top of tops) expect(top).toBeLessThan(SADDLE + 0.04);
    expect(Math.max(...tops) - Math.min(...tops), 'steady').toBeLessThan(0.06);
  });

  it('has a back broad enough for a dwarf, between the wing roots', async () => {
    const { all } = posedBy(await lord, 'fly', 0.25);
    const back = all.filter((v) => /^(hips|spine|chest)$/.test(v.bone) && v.p.y > SADDLE - 0.1);
    const box = new THREE.Box3().setFromPoints(back.map((v) => v.p));
    expect(size(box).x, 'a dwarf is a third of his height across').toBeGreaterThan(0.3);
    expect(size(box).z, 'and long enough to sit').toBeGreaterThan(0.3);
  });
});

describe('on the ground', () => {
  // The site moves the figure along its track at the gait's own pace (GAIT_PACE): a foot that is
  // down has to go back as fast, or he skates.
  it('walks with each foot down in turn, going back at the pace he is moved', async () => {
    const m = await lord;
    const seconds = m.clips.find((c) => c.name === 'walk')!.duration;
    const N = 40;
    for (const foot of [/^footL$/, /^footR$/]) {
      const at = Array.from({ length: N + 1 }, (_, i) => posedBy(m, 'walk', (i % N) / N).of(foot));
      const speeds: number[] = [];
      let lifted = 0;
      for (let i = 0; i < N; i++) {
        if (at[i].max.y > 0.1) lifted++;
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

  // "Talons": the feet come up and forward to strike, wings out for balance, the beak open.
  it('strikes with his talons: the feet come up in front of his chest, and the beak opens', async () => {
    const m = await lord;
    const rest = posedBy(m);
    let reach = -9, high = 0, wide = 0;
    const shut = rest.turns.get('jaw')!;
    let gape = 0;
    for (const f of MOMENTS) {
      const p = posedBy(m, 'fight', f);
      const feet = p.of(/^foot[LR]$/);
      reach = Math.max(reach, feet.max.z - centre(p.of(/^chest$/)).z);
      high = Math.max(high, feet.max.y);
      wide = Math.max(wide, size(p.of(/^(arm|fore|hand)[LR]$/)).x);
      gape = Math.max(gape, p.turns.get('jaw')!.angleTo(shut));
    }
    expect(reach, 'forward of the chest').toBeGreaterThan(0.2);
    expect(high, 'lifted off the ground').toBeGreaterThan(0.3);
    expect(wide, 'wings out for balance').toBeGreaterThan(1.2);
    expect(gape, 'the beak open').toBeGreaterThan(THREE.MathUtils.degToRad(20));
  });

  it('opens his beak as he talks, and shifts his wings', async () => {
    const m = await lord;
    const shut = posedBy(m).turns.get('jaw')!;
    expect(Math.max(...MOMENTS.map((f) => posedBy(m, 'talk', f).turns.get('jaw')!.angleTo(shut)))).toBeGreaterThan(THREE.MathUtils.degToRad(8));
    const hands = MOMENTS.map((f) => centre(posedBy(m, 'talk', f).of(/^handL$/)));
    expect(Math.max(...hands.map((h) => h.distanceTo(hands[0]))), 'a wing shrug').toBeGreaterThan(0.02);
  });
});
