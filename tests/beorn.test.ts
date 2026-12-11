// Beorn in his man's shape (#260; The Hobbit ch. 7): what content links and what the packed model
// holds. His seat and his lying clips are measured with everyone else's (seats.test.ts,
// lyingClips.test.ts), and his draw calls in drawCalls.test.ts.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { loadCharacter, vertices } from './helpers/model.ts';

const root = path.resolve(import.meta.dirname, '..');

describe('Beorn', () => {
  it('is drawn from his own model', () => {
    const beorn = buildContent(path.join(root, 'content')).index.characters.find((c) => c.id === 'beorn')!;
    expect(beorn.model).toBe('data/models/characters/beorn/beorn.glb');
  });

  // The battle's words say he comes as a bear (ch. 17), and the bear is #261: until then he is not
  // drawn there as the man.
  it('is not drawn as the man in the battle, where he is a bear', () => {
    const built = buildContent(path.join(root, 'content'));
    const usual = built.index.characters.find((c) => c.id === 'beorn')!.model;
    const battle = built.details.find((x) => x.id === 'battle-of-five-armies')!;
    expect(battle.tracks.find((t) => t.characterId === 'beorn')!.model ?? usual).not.toBe(usual);
    expect(battle.payload.map((f) => f.src)).not.toContain(usual);
  });

  // A huge man: broader across the shoulders and arms for his height than the other tall figure.
  it('is broader for his height than Elrond', async () => {
    const build = async (id: string) => {
      const m = await loadCharacter(id);
      const box = new THREE.Box3().setFromPoints(vertices(m.scene).filter((v) => /^(upper_arm|forearm|chest)/.test(v.bone)).map((v) => v.p));
      return (box.max.x - box.min.x) / (m.box.max.y - m.box.min.y);
    };
    expect(await build('beorn')).toBeGreaterThan(1.2 * (await build('elrond')));
  });
});

// "Leaning on an axe" (ch. 7). A carried thing is a variant of its model (#256): the usual Beorn is
// bare-handed, and a staging picks `beorn-axe.glb` for the meeting.
describe('Beorn with his axe', () => {
  const STANDING = ['idle', 'talk'];
  const CARRIED = ['walk', 'run', 'hide'];

  /** The variant posed by `clip` at `f` of its length: its parts by bone, in fractions of his height. */
  async function posed(clip: string, f: number) {
    const m = await loadCharacter('beorn', 'beorn-axe');
    const c = m.clips.find((x) => x.name === clip)!;
    const mixer = new THREE.AnimationMixer(m.scene);
    mixer.clipAction(c).play();
    mixer.setTime(c.duration * f);
    const height = m.box.max.y - m.box.min.y;
    const all = vertices(m.scene).map((v) => ({ ...v, p: v.p.clone().setY(v.p.y - m.box.min.y).divideScalar(height) }));
    mixer.stopAllAction();
    const of = (bone: string) => new THREE.Box3().setFromPoints(all.filter((v) => v.bone === bone).map((v) => v.p));
    return { axe: of('axe'), handR: of('handR'), head: of('head'), chest: of('chest') };
  }

  it('is a small download with the base six clips, and as tall as he is without it', async () => {
    const [bare, armed] = await Promise.all([loadCharacter('beorn'), loadCharacter('beorn', 'beorn-axe')]);
    expect(armed.clips.map((c) => c.name).sort()).toEqual(['fight', 'hide', 'idle', 'run', 'talk', 'walk']);
    expect(fs.statSync(path.join(root, 'assets/characters/beorn/beorn-axe.glb')).size).toBeLessThanOrEqual(MODEL_BUDGETS.characters);
    expect(armed.box.max.y - armed.box.min.y).toBeCloseTo(bare.box.max.y - bare.box.min.y, 2);
    expect(vertices(bare.scene).some((v) => v.bone === 'axe')).toBe(false);
  });

  it.each(STANDING)('leans on it in %s: its head on the ground, a hand over the haft\'s end', async (clip) => {
    for (const f of [0, 0.3, 0.6]) {
      const { axe, handR } = await posed(clip, f);
      expect(Math.abs(axe.min.y), `${f}: head on the ground`).toBeLessThan(0.02);
      expect(handR.intersectsBox(axe), `${f}: the hand on the haft`).toBe(true);
      expect(handR.getCenter(new THREE.Vector3()).y, `${f}: over its end`).toBeGreaterThan(axe.max.y - 0.07);
    }
  });

  it.each(CARRIED)('carries it clear of the ground in %s, in his hand', async (clip) => {
    for (const f of [0, 0.25, 0.5, 0.75]) {
      const { axe, handR } = await posed(clip, f);
      expect(axe.min.y, `${f}`).toBeGreaterThan(0.2);
      expect(handR.intersectsBox(axe), `${f}: in the hand`).toBe(true);
    }
  });

  // Over the shoulder, not held up: a raised blade walking toward guests reads as a threat. The
  // models face +z.
  it.each(CARRIED)('has it over his shoulder in %s: the head behind him, no higher than his own', async (clip) => {
    for (const f of [0, 0.25, 0.5, 0.75]) {
      const { axe, head, chest } = await posed(clip, f);
      expect(axe.max.y, `${f}: not raised`).toBeLessThan(head.max.y + 0.03);
      expect(axe.min.z, `${f}: behind his back`).toBeLessThan(chest.min.z - 0.05);
    }
  });

  it('never puts it through the ground, the blow included', async () => {
    for (let i = 0; i < 12; i++) expect((await posed('fight', i / 12)).axe.min.y, `${i}/12`).toBeGreaterThan(0);
  });
});
