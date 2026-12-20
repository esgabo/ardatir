// "Back in Rivendell" (#285), read as the site reads it: who is where at each passage (the scene's
// order, docs/ART.md "Lessons from the Unexpected Party"), the ponies they lead in, and
// what is thought only once there is something to answer. Pure samplers on the real staging.

import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { Beast, EventDetail } from '../src/data/types.ts';
import { sampleArmy } from '../src/scene/armies.ts';
import { groundHeight } from '../src/scene/diorama.ts';
import { PHONE_ASPECT, PHONE_CHROME, framingAt, onScreen } from '../src/scene/framing.ts';
import { distanceToSegment } from '../src/data/geometry.ts';
import { onTile, samplePose } from '../src/timeline.ts';
import { expectInFrame, expectOnPhone, expectReadable, expectSeated } from './helpers/scene.ts';
import { loadSolids } from './helpers/walls.ts';

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'return-to-rivendell') as EventDetail;

const track = (id: string) => scene.tracks.find((t) => t.characterId === id)!;
const at = (id: string, t: number) => samplePose(track(id), t);
const beasts = () => scene.beasts ?? [];
const beastAt = (b: Beast, t: number) => samplePose({ characterId: b.id, keyframes: b.keyframes }, t);
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const endOf = (id: string) => scene.narration[scene.narration.findIndex((n) => n.id === id) + 1]?.t ?? 1;
const SAMPLES = Array.from({ length: 2001 }, (_, i) => i / 2000);
const between = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t <= to);
const first = (is: (t: number) => boolean) => SAMPLES.find(is) ?? NaN;
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const thought = (id: string, re: RegExp) => first((t) => re.test(at(id, t).thought?.en ?? ''));
/** The paved way (`PATH` in scripts/models/blender/rivendell.py), a metre wide. */
const PATH = [[7.2, 5.7], [5.2, 4.4], [3.3, 3.1], [1.5, 1.9], [0.2, 0.7], [-1.5, -0.3], [-2.9, -1.0], [-3.7, -0.95]] as [number, number][];
const fromPath = (p: { x: number; z: number }) => Math.min(...PATH.slice(1).map((b, i) => distanceToSegment(p.x, p.z, PATH[i], b)));
/** The bench Bilbo dozes on (scripts/models/blender/rivendell.py). */
const BENCH = { x: -0.2, z: 3.1 };

describe('the order of the scene', () => {
  it('arrive: Bilbo and Gandalf come down into the valley leading their tired ponies', () => {
    for (const id of ['bilbo', 'gandalf']) {
      const from = at(id, 0);
      expect(from.x + from.z, `${id} starts out on the path`).toBeGreaterThan(8);
      expect(between(0, endOf('arrive')).some((t) => at(id, t).moving), id).toBe(true);
    }
    expect(beasts()).toHaveLength(3);
    for (const b of beasts()) {
      expect(b.rider, b.id).toBeUndefined();
      const walks = between(0, endOf('arrive')).filter((t) => beastAt(b, t).moving);
      expect(walks.length, b.id).toBeGreaterThan(0);
      for (const t of walks) {
        const near = Math.min(apart(beastAt(b, t), at('bilbo', t)), apart(beastAt(b, t), at('gandalf', t)));
        expect(near, `${b.id} is led at ${t}`).toBeLessThan(2.2);
      }
    }
  });

  it('arrive: the ponies are walked, at a walking pace', () => {
    // a hobbit is 0.82 tall on the tile and 1.05 m in the books (docs/MODELS.md)
    const speeds = beasts().flatMap((b) => b.keyframes.slice(1).flatMap((to, i) => {
      const from = b.keyframes[i];
      const gone = apart(from, to);
      return gone < 1e-3 ? [] : [{ id: b.id, speed: (gone * (1.05 / 0.82)) / ((to.t - from.t) * scene.durationSeconds) }];
    }));
    expect(speeds).toHaveLength(3);
    for (const { id, speed } of speeds) {
      expect(speed, id).toBeGreaterThanOrEqual(1);
      expect(speed, id).toBeLessThanOrEqual(1.6);
    }
  });

  it('arrive: Elrond greets them in thought only once they have reached him (lesson 3)', () => {
    const t = thought('elrond', /travellers are back/);
    for (const id of ['bilbo', 'gandalf']) expect(apart(at(id, t), at('elrond', t)), id).toBeLessThan(3);
  });

  it('once halted, the ponies stand on the grass beside the paved way', () => {
    for (const b of beasts()) {
      for (const t of between(endOf('arrive'), 1)) expect(fromPath(beastAt(b, t)), `${b.id} at ${t}`).toBeGreaterThan(0.9);
    }
  });

  it('tales: Bilbo sits on the bench and tells it, with Elrond close by to hear', () => {
    expectSeated(scene, ['bilbo'], passage('tales'), passage('home'), { body: 'hobbit', height: 0.345 });
    for (const t of between(passage('tales') + 0.04, endOf('tales'))) {
      expect(at('bilbo', t).action, `${t}`).toBe('sit');
      expect(apart(at('bilbo', t), BENCH), `${t}`).toBeLessThan(0.5);
    }
    expect(apart(at('elrond', endOf('tales') - 0.005), BENCH)).toBeLessThan(2);
    expect(thought('bilbo', /dragon said/)).toBeGreaterThanOrEqual(passage('tales'));
    expect(thought('elrond', /long tale/)).toBeGreaterThan(thought('bilbo', /dragon said/));
  });

  it('drowsy and news: Gandalf and Elrond talk apart, and Bilbo dozes within earshot', () => {
    for (const t of between((passage('drowsy') + endOf('drowsy')) / 2, endOf('news'))) {
      expect(at('bilbo', t).action, `${t}`).toBe('sit');
      for (const id of ['gandalf', 'elrond']) {
        expect(apart(at(id, t), BENCH), `${id} at ${t}`).toBeGreaterThan(2.4);
        expect(at(id, t).moving, `${id} at ${t}`).toBe(false);
      }
      expect(apart(at('gandalf', t), at('elrond', t)), `${t}`).toBeLessThan(1.6);
    }
    expect(between(passage('news'), endOf('news')).some((t) => at('gandalf', t).action === 'talk')).toBe(true);
  });

  it('news: Bilbo hears of the Necromancer after Gandalf speaks of him (lesson 3)', () => {
    expect(thought('gandalf', /Necromancer/)).toBeGreaterThanOrEqual(passage('news'));
    expect(thought('bilbo', /Necromancer/)).toBeGreaterThan(thought('gandalf', /Necromancer/));
    expect(thought('bilbo', /Necromancer/)).toBeLessThan(endOf('news'));
  });

  it('home: Bilbo gets up and sets off toward the west edge', () => {
    expect(thought('bilbo', /my own chair/)).toBeGreaterThanOrEqual(passage('home'));
    expect(between(passage('home'), 1).some((t) => at('bilbo', t).moving)).toBe(true);
    expect(at('bilbo', 1).x).toBeLessThan(-3.5);
  });
});

describe('what is seen', () => {
  const NAMED: Record<string, string[]> = {
    arrive: ['bilbo', 'gandalf'], tales: ['bilbo', 'elrond'], drowsy: ['bilbo', 'gandalf', 'elrond'],
    news: ['bilbo', 'gandalf'], home: ['bilbo'],
  };

  it('names every passage', () => expect(Object.keys(NAMED)).toEqual(scene.narration.map((n) => n.id)));

  it.each(Object.entries(NAMED))('%s: whoever it names is in frame, and whole on a phone', (id, ids) => {
    for (const t of [passage(id), (passage(id) + endOf(id)) / 2]) {
      expectInFrame(scene, t, ids);
      expectOnPhone(scene, t, ids);
    }
  });

  it('Bilbo is followed as he walks away', () => {
    for (const t of between(passage('home'), 1)) {
      expectInFrame(scene, t, ['bilbo']);
      expectOnPhone(scene, t, ['bilbo']);
    }
  });

  it('every shot is written for a phone', () => {
    expect(scene.camera!.length).toBeGreaterThan(0);
    for (const k of scene.camera!) expect(k.portrait, `camera at ${k.t}`).toBeDefined();
  });

  it('everyone is on the tile throughout', () => {
    for (const id of ['bilbo', 'gandalf', 'elrond']) for (const t of between(0, 1)) expect(onTile(at(id, t)), `${id} at ${t}`).toBe(true);
  });
});

describe('what is heard and read', () => {
  // Nobody in the scene can be seen to pour or to clatter a plate, so nothing is heard (lesson 2).
  it('has no sound cue of its own', () => expect(scene.sound ?? []).toEqual([]));
  it('can be read muted', () => expectReadable(scene));
});

describe('the elves (#349)', () => {
  const elves = scene.armies ?? [];
  const elfAt = (i: number, t: number) => sampleArmy(elves[i], t);
  const each = elves.map((_, i) => i);
  /** The trees round the lawn that the kit grows (`garden()` in scripts/models/blender/rivendell.py), where they stand. */
  const TREES = [[-3.0, 2.3], [-1.9, -3.3], [1.1, -3.0], [2.8, -1.9], [3.1, 5.7], [4.3, 1.8], [4.5, -1.2], [5.8, -2.6], [6.3, -0.4], [6.3, 1.9]];
  /** The moments the narration speaks of them. */
  const MOMENTS = { arrive: [passage('arrive'), (passage('arrive') + endOf('arrive')) / 2], tales: [passage('tales') + 0.03, (passage('tales') + endOf('tales')) / 2] };
  /** Toward the camera: every diorama is seen from the +x +y +z corner. */
  const EYE = new THREE.Vector3(1, 1, 1).normalize();
  const turnedFrom = (i: number, t: number, to: { x: number; z: number }) => {
    const p = elfAt(i, t);
    const d = Math.atan2(to.x - p.x, to.z - p.z) - p.heading;
    return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
  };

  it('are there, unarmed, each on their own', () => {
    expect(elves.length).toBeGreaterThanOrEqual(6);
    for (const a of elves) {
      expect(a.faction).toBe('elves-of-rivendell');
      expect(a.size).toBe('one');
      expect(a.unarmed).toBe(true);
      for (const k of a.keyframes) expect(k.action ?? 'idle').toMatch(/^(idle|walk)$/);
    }
    expect(built.index.factions.find((f) => f.id === 'elves-of-rivendell')?.kind).toBe('elf');
  });

  it('are under the trees as the travellers come', () => {
    const under = each.filter((i) => TREES.some(([x, z]) => apart(elfAt(i, 0), { x, z }) < 1.8));
    expect(under.length).toBeGreaterThanOrEqual(5);
  });

  it.each(Object.entries(MOMENTS))('%s: several are in view, on a desktop and whole on a phone, and not behind the kit', async (_, moments) => {
    const { tile } = await loadSolids(scene.set!);
    const ray = new THREE.Raycaster();
    for (const t of moments) {
      const shot = framingAt(scene.camera, t)!;
      const seen = each.map((i) => elfAt(i, t)).filter((p) => {
        // A monitor shows more than the square the shot promises; these are not named figures.
        if (!onScreen(shot, p.x, p.z, 1.6, 0.3) || !onScreen(shot, p.x, p.z, PHONE_ASPECT, 0.3, PHONE_CHROME)) return false;
        ray.set(new THREE.Vector3(p.x, groundHeight(tile, p.x, p.z) + 1.35, p.z), EYE);
        return ray.intersectObjects([tile], true).length === 0;
      });
      expect(seen.length, `at t = ${t.toFixed(3)}: ${seen.map((p) => `${p.x.toFixed(1)},${p.z.toFixed(1)}`).join(' ')}`).toBeGreaterThanOrEqual(4);
    }
  });

  it('every elf on screen has a clear head, on a desktop and on a phone, all through the scene', async () => {
    const { tile } = await loadSolids(scene.set!);
    const ray = new THREE.Raycaster();
    // Across the face as the camera sees it, and from chin to crown: an elf stands about 1.55 tall.
    const face = [1.25, 1.35, 1.45].flatMap((up) => [-0.08, 0, 0.08].map((aside) => [up, aside / Math.SQRT2]));
    const hidden = new Map<string, boolean>();
    const behind = (x: number, z: number) => {
      const key = `${x.toFixed(2)},${z.toFixed(2)}`;
      if (!hidden.has(key)) {
        const ground = groundHeight(tile, x, z);
        hidden.set(key, face.some(([up, a]) => {
          ray.set(new THREE.Vector3(x + a, ground + up, z - a), EYE);
          return ray.intersectObjects([tile], true).length > 0;
        }));
      }
      return hidden.get(key)!;
    };
    const wrong = new Map<number, string>();
    for (const t of between(0, 1).filter((_, n) => n % 10 === 0)) {
      const shot = framingAt(scene.camera, t)!;
      for (const i of each) {
        const p = elfAt(i, t);
        if (!onScreen(shot, p.x, p.z, 1.6) && !onScreen(shot, p.x, p.z, PHONE_ASPECT)) continue;
        if (behind(p.x, p.z) && !wrong.has(i)) wrong.set(i, `elf ${i} at (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) from t = ${t.toFixed(3)}`);
      }
    }
    expect([...wrong.values()]).toEqual([]);
  });

  it('drowsy and news: they leave the two to talk, turned to one another', () => {
    for (const t of [passage('news'), endOf('news') - 0.005]) {
      const facing = each.filter((i) => turnedFrom(i, t, at('bilbo', t)) < 0.6);
      expect(facing.length, `still staring at the bench at ${t}`).toBeLessThanOrEqual(2);
    }
  });

  it('home: they turn to watch Bilbo go', () => {
    for (const t of [0.93, 1]) for (const i of each) expect(turnedFrom(i, t, at('bilbo', t)), `elf ${i} at ${t}`).toBeLessThan(0.6);
  });

  it('sing to the travellers as they come, and then turn to the teller', () => {
    for (const t of [0.02, 0.09]) for (const i of each) expect(turnedFrom(i, t, at('bilbo', t)), `elf ${i} at ${t}`).toBeLessThan(1.1);
    const t = endOf('tales') - 0.01;
    // Four draw in toward the bench, three of them close; the others hear it from further round the
    // lawn, turned the same way.
    expect(each.filter((i) => apart(elfAt(i, t), at('bilbo', t)) < 3.2).length).toBeGreaterThanOrEqual(3);
    for (const i of each) expect(turnedFrom(i, t, at('bilbo', t)), `elf ${i}`).toBeLessThan(0.6);
  });

  it('are loose, not drawn up', () => {
    for (const t of [0, endOf('tales') - 0.01]) {
      const spots = each.map((i) => elfAt(i, t));
      const nearest = spots.map((p, i) => Math.min(...spots.filter((_, j) => j !== i).map((q) => apart(p, q))));
      expect(Math.max(...nearest) - Math.min(...nearest), `uneven at ${t}`).toBeGreaterThan(0.4);
      // Not all on one line: some stand well off any line through two others.
      const off = spots.flatMap((a) => spots.filter((b) => b !== a).map((b) => Math.max(...spots.map((p) => distanceToSegment(p.x, p.z, [a.x, a.z], [b.x, b.z])))));
      expect(Math.min(...off), `spread at ${t}`).toBeGreaterThan(1.2);
    }
  });

  it('walk, never run', () => {
    for (const a of elves) a.keyframes.slice(1).forEach((to, j) => {
      const from = a.keyframes[j];
      const gone = apart(from, to);
      if (gone < 1e-3) return;
      const speed = (gone * (1.05 / 0.82)) / ((to.t - from.t) * scene.durationSeconds);
      expect(speed, `to t = ${to.t}`).toBeGreaterThanOrEqual(1);
      expect(speed, `to t = ${to.t}`).toBeLessThanOrEqual(1.6);
    });
  });

  it('never stand in one another, the company or the ponies', () => {
    for (const t of SAMPLES) {
      const spots = each.map((i) => elfAt(i, t));
      spots.forEach((p, i) => {
        for (let j = i + 1; j < spots.length; j++) expect(apart(p, spots[j]), `elves ${i} and ${j} at ${t}`).toBeGreaterThan(0.6);
        for (const id of ['bilbo', 'gandalf', 'elrond']) expect(apart(p, at(id, t)), `elf ${i} and ${id} at ${t}`).toBeGreaterThan(0.6);
        for (const b of beasts()) expect(apart(p, beastAt(b, t)), `elf ${i} and ${b.id} at ${t}`).toBeGreaterThan(0.85);
      });
    }
  });

  it('never stand in what the kit built', async () => {
    const solids = await loadSolids(scene.set!);
    for (const t of between(0, 1).filter((_, n) => n % 10 === 0)) for (const i of each) {
      const p = elfAt(i, t);
      const ground = groundHeight(solids.tile, p.x, p.z);
      expect(solids.reach(p.x, p.z, ground + 0.2, ground + 1.55, 0.25, new Map()), `elf ${i} at t = ${t} (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`).toBeUndefined();
      expect(p.z, `elf ${i} is on the lawn, not down the bank`).toBeGreaterThan(-3.8);
    }
  });

  it('never stand between the camera and whoever a passage names', () => {
    for (const t of between(0, 1).filter((_, n) => n % 10 === 0)) {
      for (const id of ['bilbo', 'gandalf', 'elrond']) {
        const who = at(id, t);
        for (const i of each) {
          const p = elfAt(i, t);
          // Seen from the +x +z corner: how far the elf is nearer the eye, and how far to the side.
          const nearer = (p.x - who.x + p.z - who.z) / Math.SQRT2, aside = (p.x - who.x - (p.z - who.z)) / Math.SQRT2;
          expect(nearer > 0.2 && nearer < 2 && Math.abs(aside) < 0.4, `elf ${i} hides ${id} at t = ${t}`).toBe(false);
        }
      }
    }
  });
});
