// The Great Goblin and Bolg (#263): what content links, and how the packed models are built and
// move on the goblin rig. The Hobbit gives the Great Goblin a huge head, a flat stone to sit on
// and a rush with his mouth open (ch. 4); Bolg leads the goblins at the Five Armies (ch. 17). The
// Great Goblin's seat is measured with everyone else's (seats.test.ts) and their draw calls in
// drawCalls.test.ts.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { GAIT_PACE } from '../src/scene/modelClips.ts';
import type { Model } from '../src/scene/models.ts';
import { loadCharacter, posedBy } from './helpers/model.ts';

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const BASE = ['fight', 'hide', 'idle', 'run', 'talk', 'walk'];

const great = loadCharacter('great-goblin');
const bolg = loadCharacter('bolg');
const BOTH = [['great-goblin', great, [...BASE, 'sit']], ['bolg', bolg, BASE]] as [string, Promise<Model>, string[]][];

const MOMENTS = Array.from({ length: 16 }, (_, i) => i / 16);
const FEET = [/^footL$/, /^footR$/];
const size = (b: THREE.Box3) => b.getSize(new THREE.Vector3());
const centre = (b: THREE.Box3) => b.getCenter(new THREE.Vector3());

describe('what content draws them with', () => {
  it.each([['great-goblin', 'captured-in-goblin-town'], ['bolg', 'battle-of-five-armies']])(
    '%s is drawn from his own model, and %s downloads it', (id, event) => {
      const model = `data/models/characters/${id}/${id}.glb`;
      expect(built.index.characters.find((c) => c.id === id)!.model).toBe(model);
      expect(built.details.find((x) => x.id === event)!.payload.map((p) => p.src)).toContain(model);
    });
});

describe.each(BOTH)('%s', (id, model, clips) => {
  it('is a small download with its clips', async () => {
    expect((await model).clips.map((c) => c.name).sort()).toEqual([...clips].sort());
    expect(fs.statSync(path.join(root, `assets/characters/${id}/${id}.glb`)).size).toBeLessThanOrEqual(MODEL_BUDGETS.characters);
  });

  it('stands on the ground at rest and nothing goes through it, whatever he does', async () => {
    const m = await model;
    for (const clip of clips) {
      for (const f of MOMENTS) {
        expect(Math.min(...posedBy(m, clip, f).all.map((v) => v.p.y)), `${clip} ${f}`).toBeGreaterThan(-0.02);
      }
    }
  });

  // The site makes him as tall at rest as his `scale`: standing at ease must not shrink him.
  it('stands his full height at ease, stooped with his head forward of his hips', async () => {
    const m = await model;
    const rest = posedBy(m), idle = posedBy(m, 'idle');
    expect(idle.of(/^head$/).max.y).toBeGreaterThan(rest.of(/^head$/).max.y - 0.04);
    expect(centre(idle.of(/^head$/)).z - centre(idle.of(/^hips$/)).z).toBeGreaterThan(0.1);
  });

  // The site moves the figure along its track at the gait's own pace (GAIT_PACE): a foot on the
  // ground has to go back as fast, or he skates.
  it.each(['walk', 'run'] as const)('%ss with each foot down in turn, going back at the pace he is moved', async (clip) => {
    const m = await model;
    const seconds = m.clips.find((c) => c.name === clip)!.duration;
    const N = 40;
    for (const foot of FEET) {
      const at = Array.from({ length: N + 1 }, (_, i) => posedBy(m, clip, (i % N) / N).of(foot));
      const speeds: number[] = [];
      let lifted = 0;
      for (let i = 0; i < N; i++) {
        if (at[i].min.y > 0.05) lifted++;
        if (at[i].min.y < 0.012 && at[i + 1].min.y < 0.012) {
          speeds.push((centre(at[i]).z - centre(at[i + 1]).z) / (seconds / N));
        }
      }
      expect(lifted, `${foot}: lifted`).toBeGreaterThan(3);
      expect(speeds.length, `${foot}: down`).toBeGreaterThan(5);
      speeds.sort((a, b) => a - b);
      expect(speeds[Math.floor(speeds.length / 2)] / GAIT_PACE[clip]!, `${foot}`).toBeGreaterThan(0.85);
      expect(speeds[Math.floor(speeds.length / 2)] / GAIT_PACE[clip]!, `${foot}`).toBeLessThan(1.15);
    }
  });

  // A hacking blow: the right hand up by his head, then down in front of him.
  it('hacks as he fights: raised high, then brought down in front', async () => {
    const m = await model;
    const rest = posedBy(m);
    let high = -1, low = 9;
    for (const f of MOMENTS) {
      const p = posedBy(m, 'fight', f);
      const hand = centre(p.of(/^handR$/));
      high = Math.max(high, hand.y - centre(p.of(/^head$/)).y);
      if (hand.z > centre(rest.of(/^handR$/)).z + 0.12) low = Math.min(low, hand.y);
    }
    expect(high, 'above the middle of his head').toBeGreaterThan(0);
    expect(low, 'down in front').toBeLessThan(0.45);
  });
});

describe('the Great Goblin', () => {
  // "A tremendous goblin with a huge head" (ch. 4): big on a big body, in film-like proportions.
  it('has a huge head on a heavy body, long arms and short legs', async () => {
    const { of } = posedBy(await great);
    const head = size(of(/^(head|jaw)$/));
    expect(head.y, 'tall').toBeGreaterThan(0.27);
    expect(head.y, 'not a caricature').toBeLessThan(0.4);
    expect(head.x, 'wide').toBeGreaterThan(0.26);
    expect(size(of(/^(spine|chest)$/)).x, 'a broad body').toBeGreaterThan(0.38);
    expect(of(/^hand[LR]$/).min.y, 'hands down by his knees').toBeLessThan(0.24);
    expect(of(/^thigh[LR]$/).max.y, 'short legs').toBeLessThan(0.45);
  });

  // "He jumped off his seat and himself rushed at Thorin with his mouth open" (ch. 4).
  it('opens his mouth wide as he fights, and moves it as he talks', async () => {
    const m = await great;
    const shut = posedBy(m).turns.get('jaw')!;
    const widest = (clip: string) => Math.max(...MOMENTS.map((f) => posedBy(m, clip, f).turns.get('jaw')!.angleTo(shut)));
    expect(widest('fight')).toBeGreaterThan(THREE.MathUtils.degToRad(25));
    expect(widest('talk')).toBeGreaterThan(THREE.MathUtils.degToRad(10));
  });

  it('sits wide, his hands on his knees', async () => {
    const m = await great;
    for (const f of [0, 0.3, 0.6]) {
      const p = posedBy(m, 'sit', f);
      for (const side of ['L', 'R']) {
        const hand = centre(p.of(new RegExp(`^hand${side}$`)));
        const knee = p.of(new RegExp(`^shin${side}$`));
        expect(knee.distanceToPoint(hand), `${f} ${side}`).toBeLessThan(0.08);
        expect(Math.abs(hand.x), `${f} ${side}: knees apart`).toBeGreaterThan(0.15);
      }
    }
  });

  it('carries no weapon: he rushes with his mouth', async () => {
    const m = await great;
    m.scene.traverse((o) => {
      const material = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (material) expect(material.metalness).toBe(0);
    });
  });
});

describe('Bolg', () => {
  /** The metal of one colour, posed: black mail and cap, or the steel of the blade. */
  const metal = async (test: (c: THREE.Color) => boolean, clip?: string, f = 0) => new THREE.Box3().setFromPoints(
    posedBy(await bolg, clip, f).all.filter((v) => v.metalness > 0 && test(v.color)).map((v) => v.p));
  const luminance = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const black = (c: THREE.Color) => luminance(c) < 0.06;
  const steel = (c: THREE.Color) => luminance(c) > 0.2;

  it('is in black mail from the shoulders to the thighs', async () => {
    const mail = await metal(black);
    expect(mail.isEmpty()).toBe(false);
    expect(mail.min.y).toBeLessThan(0.34);
    expect(mail.max.y).toBeGreaterThan(0.7);
  });

  // "Scimitars of steel" arm his bodyguard (ch. 17).
  it('hacks with a long steel scimitar, over his head and down', async () => {
    const m = await bolg;
    const rest = posedBy(m);
    const blade = await metal(steel);
    expect(size(blade).length(), 'long').toBeGreaterThan(0.3);
    expect(blade.distanceToPoint(centre(rest.of(/^handR$/))), 'in his right hand').toBeLessThan(0.05);
    let top = -9;
    for (const f of MOMENTS) {
      const raised = await metal(steel, 'fight', f);
      top = Math.max(top, raised.max.y - posedBy(m, 'fight', f).of(/^head$/).max.y);
    }
    expect(top).toBeGreaterThan(0.03);
  });
});
