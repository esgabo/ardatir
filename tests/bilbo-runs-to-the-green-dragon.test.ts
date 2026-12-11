// "Bilbo Runs to the Green Dragon" (#283), read as the site reads it: who is where at each passage
// (the scene's order, docs/ART.md "Lessons from the Unexpected Party"), the ponies that bring the
// company in and take it out, and what is heard and thought only once there is something to hear
// or answer. Pure samplers on the real staging.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { Beast, EventDetail, Lang } from '../src/data/types.ts';
import { LANGS } from '../src/data/types.ts';
import { EventClock } from '../src/eventClock.ts';
import { distanceToSegment } from '../src/data/geometry.ts';
import { groundHeight } from '../src/scene/diorama.ts';
import { parseModel } from '../src/scene/models.ts';
import { framingAt, HALF_HEIGHT, PHONE_ASPECT, zoomForShot } from '../src/scene/framing.ts';
import { FIGURE_HEIGHT, sitY } from '../src/scene/seats.ts';
import { doorOpen } from '../src/scene/sets.ts';
import { onTile, samplePose } from '../src/timeline.ts';
import { expectInFrame, expectNoCrowding, expectOnPhone, expectReadable } from './helpers/scene.ts';
import { halfWidth } from './helpers/width.ts';

type Segment = [{ x: number; z: number }, { x: number; z: number }];

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'bilbo-runs-to-the-green-dragon') as EventDetail;
const scaleOf = (id: string) => built.index.characters.find((c) => c.id === id)!.scale ?? 1;

const track = (id: string) => scene.tracks.find((t) => t.characterId === id)!;
const at = (id: string, t: number) => samplePose(track(id), t);
const beasts = () => scene.beasts ?? [];
const beast = (id: string): Beast => beasts().find((b) => b.id === id)!;
const beastAt = (id: string, t: number) => samplePose({ characterId: id, keyframes: beast(id).keyframes }, t);
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const endOf = (id: string) => scene.narration[scene.narration.findIndex((n) => n.id === id) + 1]?.t ?? 1;

const SAMPLES = Array.from({ length: 2001 }, (_, i) => i / 2000);
const between = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t <= to);
const first = (is: (t: number) => boolean) => SAMPLES.find(is) ?? NaN;
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
/**
 * `front` stands between the camera and `behind`. The diorama is looked down on from the +x +z
 * corner: (x + z) is nearness and (x − z) is across the screen. From that height a figure covers
 * what is about a unit and a half behind it, and no further.
 */
const hides = (front: { x: number; z: number }, behind: { x: number; z: number }) => {
  const nearer = (front.x + front.z - behind.x - behind.z) / Math.SQRT2;
  const across = Math.abs((front.x - front.z) - (behind.x - behind.z)) / Math.SQRT2;
  return nearer > 0 && nearer < 1.5 && across < 0.45;
};

const DWARVES = ['thorin', 'balin', 'dwalin', 'fili', 'kili', 'dori', 'nori', 'ori', 'oin', 'gloin', 'bifur', 'bofur', 'bombur'];
/** The round door of Bag End, and the front door of the inn (scripts/models/blender/bywater.py). */
const BAG_END = { x: -5.5, z: -1.85 };
const INN_DOOR = { x: 2.25, z: 0.4 };

/** When `id` is up on its pony. */
const mounts = (id: string) => track(id).keyframes.find((k) => k.mounted)!.t;
/** When the whole company stands still at the inn, for the burglar to get up. */
const halted = () => first((t) => t > passage('away') && beasts().every((b) => !beastAt(b.id, t).moving));
const setsOff = () => first((t) => t > mounts('bilbo') && beastAt(beasts()[0].id, t).moving);

describe('the order of the scene', () => {
  it('morning: Bilbo comes out of his own round door, and there is nobody else to be seen', () => {
    const t = passage('morning') + 0.05;
    expect(apart(at('bilbo', t), BAG_END)).toBeLessThan(1);
    // Balin is at the inn all along, out of this shot.
    for (const id of [...DWARVES.filter((d) => d !== 'balin'), 'gandalf']) for (const s of between(0, endOf('morning'))) {
      expect(onTile(at(id, s)), `${id} at ${s}`).toBe(false);
    }
  });

  it('relief: Bilbo stands at his door, and Gandalf is not yet there', () => {
    for (const t of between(passage('relief'), endOf('relief'))) {
      expect(at('bilbo', t).moving, `${t}`).toBe(false);
      expect(apart(at('bilbo', t), BAG_END)).toBeLessThan(1);
    }
    expect(apart(at('gandalf', passage('relief')), at('bilbo', passage('relief')))).toBeGreaterThan(2);
  });

  it('note: Gandalf has come up to the door as it begins, and they stand together', () => {
    const t = passage('note');
    expect(at('gandalf', t).moving).toBe(false);
    expect(apart(at('gandalf', t), at('bilbo', t))).toBeLessThan(1);
    expect(hides(at('gandalf', t), at('bilbo', t)), 'and Bilbo is not behind him').toBe(false);
  });

  it('eleven: both are still at the door, and none of the company is seen', () => {
    for (const t of between(passage('eleven'), endOf('eleven'))) {
      expect(apart(at('bilbo', t), BAG_END), `${t}`).toBeLessThan(1);
      for (const id of DWARVES.filter((d) => d !== 'balin')) expect(onTile(at(id, t)), `${id} at ${t}`).toBe(false);
    }
  });

  it('run: Bilbo runs from his door to the inn, and Gandalf stays behind', () => {
    const run = between(passage('run'), endOf('run'));
    expect(run.some((t) => at('bilbo', t).action === 'run')).toBe(true);
    expect(apart(at('bilbo', passage('run')), BAG_END)).toBeLessThan(1);
    expect(apart(at('bilbo', endOf('run')), INN_DOOR)).toBeLessThan(1.2);
    for (const t of run) expect(apart(at('gandalf', t), BAG_END), `${t}`).toBeLessThan(1.2);
  });

  it('away: Balin watches at the inn door, and is there before Bilbo is', () => {
    for (const t of between(0, passage('away'))) if (onTile(at('balin', t))) {
      expect(apart(at('balin', t), INN_DOOR), `${t}`).toBeLessThan(1);
    }
    expect(onTile(at('balin', passage('run')))).toBe(true);
    expect(apart(at('balin', passage('away')), at('bilbo', passage('away')))).toBeLessThan(1);
  });

  it('away: the others ride up after Bilbo, with a little pony that nobody is on', () => {
    const t = halted();
    expect(t).toBeLessThan(0.93);
    expect(apart(at('bilbo', passage('away')), INN_DOOR)).toBeLessThan(1.2);
    for (const id of DWARVES.filter((d) => d !== 'balin')) {
      expect(at(id, t).mounted, `${id} rides`).toBe(true);
      expect(apart(at(id, t), INN_DOOR), `${id} has ridden up`).toBeLessThan(4);
    }
    const little = beast('pony-little');
    expect(little.rider).toBe('bilbo');
    expect(little.scale).toBeLessThan(1);
    expect(mounts('bilbo')).toBeGreaterThan(t);
    expect(at('bilbo', t).mounted).toBeFalsy();
    expect(apart(beastAt('pony-little', t), INN_DOOR)).toBeLessThan(2.2);
  });

  it('away: the two empty ponies stand out in the yard, with nothing in front of them', () => {
    const t = halted();
    for (const id of ['pony-little', 'pony-balin']) {
      const hiding = beasts().filter((b) => b.id !== id && hides(beastAt(b.id, t), beastAt(id, t))).map((b) => b.id);
      expect(hiding, id).toEqual([]);
    }
  });

  it('away: there is a pony for each of the fourteen, and Balin and Bilbo get up on theirs', () => {
    expect(beasts()).toHaveLength(14);
    expect(beasts().map((b) => b.rider).sort()).toEqual([...DWARVES, 'bilbo'].sort());
    for (const id of ['balin', 'bilbo']) {
      expect(mounts(id), id).toBeGreaterThan(halted());
      expect(setsOff(), id).toBeGreaterThan(mounts(id));
      for (const t of between(mounts(id), 1)) {
        expect(apart(at(id, t), beastAt(beasts().find((b) => b.rider === id)!.id, t)), `${id} at ${t}`).toBeLessThan(0.01);
      }
    }
  });

  it('away: Bilbo gets Dwalin\'s spare hood and cloak as he mounts, from the pony beside his own', () => {
    expect(track('bilbo').becomes).toHaveLength(1);
    expect(track('bilbo').becomes![0].model).toContain('bilbo-travel');
    expect(Math.abs(track('bilbo').becomes![0].t - mounts('bilbo'))).toBeLessThan(0.01);
    expect(apart(at('dwalin', mounts('bilbo')), at('bilbo', mounts('bilbo')))).toBeLessThan(1.3);
  });

  // Ch. 2: he catches up with them on the road, on a white horse, once they have been riding a
  // while, which is past the end of this scene.
  it('away: Gandalf stays at Bag End, and they set out without him', () => {
    for (const t of between(passage('away'), 1)) {
      expect(apart(at('gandalf', t), BAG_END), `${t}`).toBeLessThan(1.2);
      expect(at('gandalf', t).moving, `${t}`).toBe(false);
    }
  });

  it('away: they ride out east, together', () => {
    expect(beasts().length).toBeGreaterThan(0);
    for (const b of beasts()) expect(beastAt(b.id, 1).x, b.id).toBeGreaterThan(beastAt(b.id, setsOff()).x);
    expect(onTile(at('bilbo', 1))).toBe(true);
  });
});

/**
 * What shows of a rider above their pony, about three fifths of their standing height, in tile
 * units; and the pixels a height draws as on a 390×844 phone.
 */
const riding = (id: string) => 0.6 * FIGURE_HEIGHT * scaleOf(id);
const phonePixels = (t: number, height: number) =>
  (844 / (2 * HALF_HEIGHT)) * zoomForShot(framingAt(scene.camera, t)!, PHONE_ASPECT) * height * Math.sqrt(2 / 3);

describe('what is seen', () => {
  const NAMED: Record<string, string[]> = {
    morning: ['bilbo'], relief: ['bilbo'], note: ['bilbo', 'gandalf'], eleven: ['bilbo'], run: ['bilbo'], away: ['balin', 'bilbo'],
  };

  it('names every passage', () => expect(Object.keys(NAMED)).toEqual(scene.narration.map((n) => n.id)));

  it.each(Object.entries(NAMED))('%s: whoever it names is in frame, and whole on a phone', (id, ids) => {
    expectInFrame(scene, passage(id), ids);
    expectOnPhone(scene, passage(id), ids);
  });

  it('the whole company is in frame as it halts, and when Bilbo is up', () => {
    for (const t of [halted(), mounts('bilbo')]) {
      expectInFrame(scene, t, [...DWARVES, 'bilbo']);
      expectOnPhone(scene, t, [...DWARVES, 'bilbo']);
    }
  });

  it('draws the riders well over 20 px tall on a phone, as they halt, mount and end', () => {
    for (const t of [halted(), mounts('balin'), mounts('bilbo'), 1]) for (const id of ['thorin', 'bilbo']) {
      expect(phonePixels(t, riding(id)), `${id} at ${t}`).toBeGreaterThanOrEqual(26);
    }
  });

  it('Bilbo is followed down the lane, and out along it', () => {
    for (const t of [...between(passage('run'), passage('away')), ...between(setsOff(), 1)]) {
      expectInFrame(scene, t, ['bilbo']);
      expectOnPhone(scene, t, ['bilbo']);
    }
  });
});

describe('the garden gate', () => {
  // The gate at the foot of Bag End's path, read from the kit: its posts and the leaf swung open.
  // Nobody walks through either with any of their width (docs/ART.md, item 2; #309): Bilbo ran
  // into the east post on his way to the inn, and then Gandalf's robe went through both.
  const GATE_BOX = { x0: -5.7, x1: -4.6, z0: -0.6, z1: 0.15 };
  /** Higher than the flowers and the stones, no higher than the posts. */
  const RAIL = { from: 0.2, to: 0.6 };

  async function gate(): Promise<Segment[]> {
    const b = fs.readFileSync(path.join(root, 'assets/kits/shire/green-dragon.glb'));
    const tile = (await parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)).scene;
    tile.updateMatrixWorld(true);
    const edges: Segment[] = [];
    tile.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const position = mesh.geometry.getAttribute('position'), index = mesh.geometry.index!;
      for (let i = 0; i < index.count; i += 3) {
        const v = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, index.getX(i + k)).applyMatrix4(mesh.matrixWorld));
        const inBox = v.every((p) => p.x > GATE_BOX.x0 && p.x < GATE_BOX.x1 && p.z > GATE_BOX.z0 && p.z < GATE_BOX.z1);
        const ground = groundHeight(tile, v[0].x, v[0].z);
        if (inBox && v.some((p) => p.y - ground > RAIL.from && p.y - ground < RAIL.to)) {
          for (let k = 0; k < 3; k++) edges.push([v[k], v[(k + 1) % 3]]);
        }
      }
    });
    return edges;
  }

  it('nobody walks through a post or the open leaf', async () => {
    const edges = await gate();
    expect(edges.length).toBeGreaterThan(0);
    let through = 0;
    for (const tr of scene.tracks) {
      const near = Array.from({ length: 8001 }, (_, i) => ({ t: i / 8000, p: samplePose(tr, i / 8000) })).filter(({ p }) =>
        onTile(p) && p.moving && p.x > GATE_BOX.x0 && p.x < GATE_BOX.x1 && p.z > GATE_BOX.z0 && p.z < GATE_BOX.z1);
      if (!near.length) continue;
      through++;
      const half = await halfWidth(tr.characterId, scaleOf(tr.characterId), RAIL.to);
      for (const { t, p } of near) {
        const gap = Math.min(...edges.map(([a, b]) => distanceToSegment(p.x, p.z, [a.x, a.z], [b.x, b.z])));
        expect(gap, `${tr.characterId}, ${half.toFixed(2)} to a side, at ${t}`).toBeGreaterThan(half);
      }
    }
    expect(through, 'Bilbo and Gandalf use the gate').toBe(2);
  });

  it("Bilbo's run holds its stride through the gate", () => {
    const clock = new EventClock(scene, null);
    const keys = track('bilbo').keyframes.filter((k) => k.t >= 0.685 && k.t <= 0.7221);
    const speeds = keys.slice(1).map((to, i) => apart(keys[i], to) / (clock.secondsAt(to.t) - clock.secondsAt(keys[i].t)));
    expect(speeds.length).toBeGreaterThan(0);
    expect(Math.max(...speeds) / Math.min(...speeds)).toBeLessThan(1.1);
  });
});

describe('the ponies', () => {
  const METRES = 1.05 / 0.82;
  const clocks = [
    { name: 'muted', clock: new EventClock(scene, null) },
    ...LANGS.filter((l: Lang) => scene.audioFiles[l]).map((l) => ({ name: l as string, clock: new EventClock(scene, l) })),
  ];

  it('walk, 1.0 to 1.6 m/s, in every passage, muted or heard', () => {
    const wrong: string[] = [];
    let legs = 0;
    for (const b of beasts()) b.keyframes.slice(1).forEach((to, i) => {
      const from = b.keyframes[i];
      if (apart(from, to) < 1e-3 || !(onTile(from) || onTile(to))) return;
      const cuts = [from.t, ...scene.narration.map((n) => n.t).filter((t) => t > from.t && t < to.t), to.t];
      cuts.slice(1).forEach((end, c) => clocks.forEach(({ name, clock }) => {
        const speed = (apart(from, to) * (end - cuts[c]) / (to.t - from.t) * METRES) / (clock.secondsAt(end) - clock.secondsAt(cuts[c]));
        legs++;
        if (!(speed >= 1 && speed <= 1.6)) wrong.push(`${b.id} at ${cuts[c]} (${name}): ${speed.toFixed(2)} m/s`);
      }));
    });
    expect(legs).toBeGreaterThan(0);
    expect(wrong).toEqual([]);
  });

  it('carry their riders on their backs', () => {
    expect(beasts().length).toBeGreaterThan(0);
    for (const b of beasts()) {
      const rider = b.rider!;
      const saddle = 0.69 * (b.scale ?? 1);
      const y = sitY(saddle, rider === 'bilbo' ? 'hobbit' : 'dwarf', scaleOf(rider));
      const up = track(rider).keyframes.filter((f) => f.mounted);
      expect(up.length, `${rider} is up`).toBeGreaterThan(0);
      for (const k of up) expect(k.y, rider).toBeCloseTo(y, 2);
    }
  });

  it('stand clear of everyone on foot', () => {
    expect(beasts().length).toBeGreaterThan(0);
    expectNoCrowding(scene);
  });
});

describe('what is heard and thought', () => {
  const doors = scene.sound ?? [];

  it('is only the doors, each with somebody seen at it (lesson 2)', () => {
    expect(doors.length).toBeGreaterThan(0);
    for (const s of doors) {
      expect(s.cue).toBe('door');
      const near = Math.min(...scene.tracks.map((tr) => apart(samplePose(tr, s.t), BAG_END)));
      expect(doorOpen(near), `the door at ${s.t}`).toBeGreaterThan(0);
    }
  });

  const thought = (id: string, re: RegExp) => first((t) => re.test(at(id, t).thought?.en ?? ''));

  it('comes after what it answers (lesson 3)', () => {
    // each is there, and none before the thing it speaks of
    expect(thought('bilbo', /gone/i)).toBeGreaterThan(passage('relief'));
    expect(thought('balin', /came/i)).toBeGreaterThanOrEqual(passage('away'));
    expect(thought('bilbo', /handkerchief/i)).toBeLessThan(first((t) => at('bilbo', t).action === 'run'));
    expect(thought('bilbo', /I came/)).toBeGreaterThanOrEqual(passage('away'));
  });

  it('can be read muted', () => expectReadable(scene));
});
