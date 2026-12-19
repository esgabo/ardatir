// Beorn in his man's shape (#260; The Hobbit ch. 7): what content links and what the packed model
// holds. His seat and his lying clips are measured with everyone else's (seats.test.ts,
// lyingClips.test.ts), and his draw calls in drawCalls.test.ts.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { headingAt, onTile, samplePose } from '../src/timeline.ts';
import { dressedArmies, shapeOf } from './helpers/crowd.ts';
import { loadCharacter, vertices } from './helpers/model.ts';

const root = path.resolve(import.meta.dirname, '..');

describe('Beorn', () => {
  it('is drawn from his own model', () => {
    const beorn = buildContent(path.join(root, 'content')).index.characters.find((c) => c.id === 'beorn')!;
    expect(beorn.model).toBe('data/models/characters/beorn/beorn.glb');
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

// "In the shape of a huge bear" (ch. 17): a second model of him on the quadruped rig (#261), picked
// by the battle's track. The site makes every model of his as tall as the man at rest, so the bear
// stands with its head up and its hump a little under that.
describe('Beorn as a bear', () => {
  const PAWS = ['fl', 'fr', 'hl', 'hr'] as const;
  const bear = loadCharacter('beorn', 'beorn-bear');

  /** The bear posed by `clip` at `seconds`: each vertex in fractions of its rest height, from the ground. */
  async function at(clip: string, seconds: number) {
    const m = await bear;
    const mixer = new THREE.AnimationMixer(m.scene);
    mixer.clipAction(m.clips.find((x) => x.name === clip)!).play();
    mixer.setTime(seconds);
    const height = m.box.max.y - m.box.min.y;
    const all = vertices(m.scene).map((v) => ({ ...v, p: v.p.clone().setY(v.p.y - m.box.min.y).divideScalar(height) }));
    mixer.stopAllAction();
    const of = (bones: RegExp) => new THREE.Box3().setFromPoints(all.filter((v) => bones.test(v.bone)).map((v) => v.p));
    return { all, of };
  }
  const duration = async (clip: string) => (await bear).clips.find((x) => x.name === clip)!.duration;
  /** `n` moments of a clip, short of its end (setTime wraps the end to the start). */
  const moments = async (clip: string, n: number) => {
    const d = await duration(clip);
    return Array.from({ length: n }, (_, i) => (i / n) * d);
  };

  it('is drawn in the battle, and the man is not downloaded for it', () => {
    const built = buildContent(path.join(root, 'content'));
    const battle = built.details.find((x) => x.id === 'battle-of-five-armies')!;
    expect(battle.tracks.find((t) => t.characterId === 'beorn')!.model).toBe('data/models/characters/beorn/beorn-bear.glb');
    const srcs = battle.payload.map((f) => f.src);
    expect(srcs).toContain('data/models/characters/beorn/beorn-bear.glb');
    expect(srcs).not.toContain('data/models/characters/beorn/beorn.glb');
  });

  it('is a small download with its four clips', async () => {
    expect((await bear).clips.map((c) => c.name).sort()).toEqual(['fight', 'idle', 'run', 'walk']);
    expect(fs.statSync(path.join(root, 'assets/characters/beorn/beorn-bear.glb')).size).toBeLessThanOrEqual(MODEL_BUDGETS.characters);
  });

  it('stands on four paws, longer than it is tall, its hump under its raised head', async () => {
    const { all, of } = await at('idle', 0);
    for (const paw of PAWS) expect(Math.abs(of(new RegExp(`^paw${paw}$`)).min.y), paw).toBeLessThan(0.02);
    const middle = (bones: RegExp) => of(bones).getCenter(new THREE.Vector3()).z;
    expect(middle(/^pawf/) - middle(/^pawh/), 'fore paws well ahead of the hind').toBeGreaterThan(0.5);
    const whole = new THREE.Box3().setFromPoints(all.map((v) => v.p));
    expect(whole.max.z - whole.min.z).toBeGreaterThan(1.25);
    const hump = of(/^(spine|chest)$/).max.y;
    expect(hump).toBeGreaterThan(0.76);
    expect(hump).toBeLessThan(0.88);
    expect(of(/^head$/).max.y).toBeGreaterThan(hump);
  });

  // So that the change reads: the russet of the man's tunic on its chest, his skin on its muzzle.
  it('shares the man\'s colours', async () => {
    const colours = async (m: Awaited<typeof bear>) => {
      const out = new Set<string>();
      m.scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const c = mesh.geometry.getAttribute('color'), tint = (mesh.material as THREE.MeshStandardMaterial).color;
        if (!c) out.add(tint.getHexString());
        else for (let i = 0; i < c.count; i++) out.add(new THREE.Color(c.getX(i), c.getY(i), c.getZ(i)).multiply(tint).getHexString());
      });
      return out;
    };
    const [man, beast] = [await colours(await loadCharacter('beorn')), await colours(await bear)];
    const shared = [...beast].filter((c) => man.has(c));
    expect(shared, 'tunic').toContain('8a4a30');
    expect(shared, 'skin').toContain('c8946c');
  });

  it.each(['idle', 'walk', 'run', 'fight'])('%s loops, and never goes through the ground', async (clip) => {
    const d = await duration(clip);
    const [first, last] = [await at(clip, 0), await at(clip, d - 1e-4)];
    expect(Math.max(...first.all.map((v, i) => v.p.distanceTo(last.all[i].p)))).toBeLessThan(0.01);
    for (const s of await moments(clip, 24)) {
      const { all } = await at(clip, s);
      expect(Math.min(...all.map((v) => v.p.y)), `${s.toFixed(2)} s`).toBeGreaterThan(-0.03);
    }
  });

  // The site moves the figure and plays the cycle at GAIT_PACE heights a second: a paw on the
  // ground has to go back under the body at that pace, or it skates.
  it.each([['walk', 0.8, 2], ['run', 2.0, 0]] as const)('%s: each paw in turn, planted without skating', async (clip, pace, down) => {
    const n = 60, d = await duration(clip);
    const frames: THREE.Box3[][] = [];
    for (const s of await moments(clip, n)) {
      const { of } = await at(clip, s);
      frames.push(PAWS.map((p) => of(new RegExp(`^paw${p}$`))));
    }
    PAWS.forEach((paw, k) => {
      const planted = (i: number) => frames[i][k].min.y < 0.012;
      const speeds = [];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        if (!planted(i) || !planted(j)) continue;
        speeds.push((frames[i][k].getCenter(new THREE.Vector3()).z - frames[j][k].getCenter(new THREE.Vector3()).z) / (d / n));
      }
      expect(speeds.length, `${paw} is down for part of the cycle`).toBeGreaterThan(n * 0.15);
      const mean = speeds.reduce((a, b) => a + b, 0) / speeds.length;
      expect(mean, `${paw} ground speed`).toBeGreaterThan(0.85 * pace);
      expect(mean, `${paw} ground speed`).toBeLessThan(1.15 * pace);
      expect(Math.max(...frames.map((f) => f[k].min.y)), `${paw} is picked up`).toBeGreaterThan(0.05);
    });
    for (const f of frames) expect(f.filter((paw) => paw.min.y < 0.02).length).toBeGreaterThanOrEqual(down);
  });

  it('rears up to strike in fight, on its hind paws', async () => {
    let fore = 0, head = 0;
    for (const s of await moments('fight', 24)) {
      const { of } = await at('fight', s);
      fore = Math.max(fore, of(/^pawf/).min.y);
      head = Math.max(head, of(/^head$/).max.y);
      for (const paw of ['hl', 'hr']) expect(Math.abs(of(new RegExp(`^paw${paw}$`)).min.y), `${paw} at ${s.toFixed(2)}`).toBeLessThan(0.03);
    }
    expect(fore, 'both fore paws off the ground').toBeGreaterThan(0.4);
    expect(head, 'taller than he stands').toBeGreaterThan(1.2);
  });

  // The build counts a figure as a disc, but a bear is two and a half units long: from the moment
  // he is on the tile, his whole length keeps off everybody named and every crowd figure.
  it('runs through nobody in the battle, from the moment he arrives', async () => {
    const built = buildContent(path.join(root, 'content'));
    const battle = built.details.find((x) => x.id === 'battle-of-five-armies')!;
    const factions = new Map(built.index.factions.map((f) => [f.id, f]));
    const scale = (id: string) => built.index.characters.find((c) => c.id === id)!.scale ?? 1;
    const m = await bear;
    const k = (0.82 * scale('beorn')) / (m.box.max.y - m.box.min.y);
    const [back, front, half] = [m.box.min.z * k, m.box.max.z * k, m.box.max.x * k];
    const tall = (m.box.max.y - m.box.min.y) * k;
    const me = battle.tracks.find((t) => t.characterId === 'beorn')!;
    // Thorin is carried on his back, and Bolg is struck down by him: those two are meant.
    const MEANT = ['beorn', 'thorin', 'bolg'];
    const others = battle.tracks.filter((t) => !MEANT.includes(t.characterId));
    const armies = battle.armies!;
    const seed = [...battle.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 97;
    const made = dressedArmies(armies, factions, new THREE.Group(), seed, { banners: true, seconds: battle.durationSeconds });
    const come = Array.from({ length: 2001 }, (_, i) => i / 2000).find((t) => onTile(samplePose(me, t)))!;
    expect(come).toBeLessThan(0.8);
    const wrong = new Map<string, string>();
    for (let i = 0; i <= 800; i++) {
      const t = come + ((1 - come) * i) / 800;
      const pose = samplePose(me, t), h = headingAt(me, t, battle.durationSeconds!);
      /** How far a point of the ground is from his spine. */
      const from = (x: number, z: number) => {
        const dx = x - pose.x, dz = z - pose.z;
        const u = Math.min(front, Math.max(back, dx * Math.sin(h) + dz * Math.cos(h)));
        return Math.hypot(dx - u * Math.sin(h), dz - u * Math.cos(h));
      };
      for (const o of others) {
        const q = samplePose(o, t);
        // an eagle on the wing over his head is not in his way
        if (!onTile(q) || (q.action === 'fly' && (q.y ?? 0) >= tall)) continue;
        // his half-width, and the other's body
        if (from(q.x, q.z) <= half + 0.2 * scale(o.characterId) && !wrong.has(o.characterId)) wrong.set(o.characterId, `${o.characterId} at ${t.toFixed(3)}: ${from(q.x, q.z).toFixed(2)}`);
      }
      made.update(t, 0);
      armies.forEach((a, n) => {
        // the eagles are over his head
        if (factions.get(a.faction)!.kind === 'eagle' || wrong.has(a.faction)) return;
        for (const f of made.figures(n)) {
          const s = shapeOf(f);
          if (s && from(s.x, s.z) <= half + s.radius) wrong.set(a.faction, `${a.faction} at ${t.toFixed(3)}: (${s.x.toFixed(2)}, ${s.z.toFixed(2)}) ${from(s.x, s.z).toFixed(2)} < ${(half + s.radius).toFixed(2)}`);
        }
      });
    }
    expect([...wrong.values()], `half-width ${half.toFixed(2)}; ${[...wrong.values()].join('; ')}`).toEqual([]);
  }, 90_000);

  // A move plays `walk` unless it is to a `run`, so a bear that drifts while he fights never rears.
  // The blow is one clip done `once`, on every clock, with Bolg under it as it falls.
  it('runs into the battle, and strikes Bolg down standing', () => {
    const battle = buildContent(path.join(root, 'content')).details.find((x) => x.id === 'battle-of-five-armies')!;
    const [me, bolg] = ['beorn', 'bolg'].map((id) => battle.tracks.find((t) => t.characterId === id)!);
    expect(samplePose(me!, 0.73)).toMatchObject({ action: 'run', moving: true });
    const i = me!.keyframes.findIndex((k) => k.once);
    const [from, to] = [me!.keyframes[i]!.t, me!.keyframes[i + 1]!.t];
    for (const f of [0.05, 0.5, 0.95]) {
      expect(samplePose(me!, from + (to - from) * f), `${f}`).toMatchObject({ action: 'fight', moving: false });
    }
    const falls = bolg!.keyframes.find((k) => k.action === 'lie')!.t;
    expect(falls).toBeGreaterThan(from);
    expect(falls).toBeLessThan(to);
    const [a, b] = [samplePose(me!, falls), samplePose(bolg!, falls)];
    expect(Math.hypot(a.x - b.x, a.z - b.z), 'within reach').toBeLessThan(1.5);
  });
});
