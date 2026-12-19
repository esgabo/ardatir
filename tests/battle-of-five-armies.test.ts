// "The Battle of Five Armies" (#304), read as the site reads it: who is where at each passage (the
// scene's order, docs/ART.md "Lessons from the Unexpected Party"). It opens where the parley (#302)
// left everybody; the sky darkens and Gandalf cries out as the goblins and wargs run in from the far
// end of the valley; elves, men and Dáin's dwarves turn on them while Bilbo puts on the Ring on
// Ravenhill; the wall comes down and the thirteen come out in golden armour; Bilbo, unseen, sees the
// eagles and a stone strikes him; Thorin goes down with Fíli and Kíli over him; Beorn comes as a
// bear, bears Thorin out and crushes Bolg; and the price lies on the field. The wounded and the dead
// lie still, with no blood. Also that nobody named stands in a crowd, and that the shot holds what
// each passage names on a monitor and a phone.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { LANGS, type EventDetail, type Track } from '../src/data/types.ts';
import { sampleArmy } from '../src/scene/armies.ts';
import { dressedArmies, everyone, shapeOf } from './helpers/crowd.ts';
import { heightField } from '../src/scene/ground.ts';
import { lightAt } from '../src/scene/lighting.ts';
import { parseModel } from '../src/scene/models.ts';
import { modelAt, onTile, poseHeight, samplePose, unseenAt } from '../src/timeline.ts';
import { expectInFrame, expectOnPhone, expectReadable } from './helpers/scene.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'battle-of-five-armies') as EventDetail;
const factions = new Map(built.index.factions.map((f) => [f.id, f]));

const COMPANY = ['thorin', 'balin', 'dwalin', 'fili', 'kili', 'dori', 'nori', 'ori', 'oin', 'gloin', 'bifur', 'bofur', 'bombur'];
// The tile's own numbers (scripts/models/blender/erebor_gate.py, docs/MODELS.md).
const CROWN = 1.35;
const WALL_Z = -4.1;
const RAVEN = { x0: -6.2, x1: -3.9, z0: 0.9, z1: 3.0 };

const SAMPLES = Array.from({ length: 2001 }, (_, i) => i / 2000);
const during = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t <= to);
const first = (is: (t: number) => boolean, from = 0) => SAMPLES.find((t) => t >= from && is(t)) ?? NaN;
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const track = (id: string) => scene.tracks.find((t) => t.characterId === id) as Track;
const at = (id: string, t: number) => samplePose(track(id), t);
const wears = (id: string, t: number) => modelAt(track(id), t) ?? track(id).model;
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const unseen = (t: number) => unseenAt(track('bilbo'), t, scene.durationSeconds);

/** The army of a faction, and where it is. */
const host = (faction: string) => scene.armies!.find((a) => a.faction === faction)!;
const where = (faction: string, t: number) => sampleArmy(host(faction), t);

let ground: (x: number, z: number) => number;
const feet = (id: string, t: number) => poseHeight(at(id, t), ground);
const lift = (id: string, t: number) => feet(id, t) - ground(at(id, t).x, at(id, t).z);

beforeAll(async () => {
  const bytes = fs.readFileSync(path.join(root, 'assets/kits/erebor/front-gate.glb'));
  const tile = new THREE.Group();
  tile.add((await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene);
  tile.updateMatrixWorld(true);
  const read = heightField(tile);
  ground = (x, z) => read(x, z) ?? 0;
});

describe('the Battle of Five Armies', () => {
  it('starts with the company on the wall and the three camps where the parley left them', () => {
    for (const id of COMPANY.filter((c) => c !== 'bombur')) expect(lift(id, 0), id).toBeCloseTo(CROWN, 2);
    const parley = built.details.find((d) => d.id === 'the-parley-at-the-gate')!;
    for (const id of ['bard', 'thranduil', 'gandalf', 'dain', 'bilbo', ...COMPANY]) {
      const end = samplePose(parley.tracks.find((t) => t.characterId === id)!, 1);
      expect(apart(at(id, 0), end), `${id} is where the parley left them`).toBeLessThan(0.05);
    }
  });

  it('wears the company in golden armour and no other model of them', () => {
    for (const id of COMPANY) {
      for (const t of during(0, 1)) expect(wears(id, t), `${id} at ${t}`).toBe(`data/models/characters/${id}/${id}-armour.glb`);
    }
  });

  it('darkens the sky before the goblins and wargs run in from the far end', () => {
    const light = (t: number) => { const l = lightAt(scene.light!, t)!; return l.sunIntensity + l.hemiIntensity; };
    const dark = first((t) => light(t) < light(0) * 0.7);
    expect(dark).toBeGreaterThan(0.05);
    expect(dark).toBeLessThan(passage('alliance'));
    for (const foe of ['goblins-of-the-misty-mountains', 'wargs']) {
      expect(onTile(where(foe, 0)), `${foe} not there as it opens`).toBe(false);
      const come = first((t) => onTile(where(foe, t)));
      expect(come, `${foe} come before the alliance`).toBeLessThan(passage('alliance'));
      const settled = where(foe, passage('alliance'));
      expect(settled.x, `${foe} are at the western end`).toBeLessThan(-2);
    }
    const cry = first((t) => at('gandalf', t).action === 'talk');
    expect(cry).toBeGreaterThan(0.05);
    expect(cry).toBeLessThan(passage('alliance'));
  });

  it('turns elves, men and Dáin’s dwarves on the goblins, elves to the west and the dwarves to the east', () => {
    const t = passage('charge');
    const elves = where('elves-of-mirkwood', t), men = where('men-of-lake-town', t), dwarves = where('dwarves-of-the-iron-hills', t);
    expect(elves.x).toBeLessThan(men.x);
    expect(men.x).toBeLessThan(dwarves.x);
    for (const [id, of] of [['thranduil', elves], ['bard', men], ['dain', dwarves]] as const) {
      expect(apart(at(id, t), of), `${id} by his host`).toBeLessThan(2.5);
    }
  });

  it('has Bilbo put the Ring on up on Ravenhill, in a close shot, and stay unseen', () => {
    const on = first((t) => unseen(t) > 0.5);
    expect(on).toBeGreaterThan(passage('alliance'));
    expect(on).toBeLessThan(passage('charge'));
    const p = at('bilbo', on);
    expect(p.x).toBeGreaterThan(RAVEN.x0);
    expect(p.x).toBeLessThan(RAVEN.x1);
    expect(p.z).toBeGreaterThan(RAVEN.z0);
    expect(p.z).toBeLessThan(RAVEN.z1);
    for (const t of [on, on + 0.01]) {
      expectInFrame(scene, t, ['bilbo']);
      expectOnPhone(scene, t, ['bilbo']);
    }
    expect(framingWidth(on)).toBeLessThanOrEqual(5);
    for (const t of during(on + 0.01, 1)) expect(unseen(t), `unseen at ${t}`).toBeGreaterThan(0.9);
  });

  it('brings the wall down before the thirteen come out through the gap, Thorin first', () => {
    const t0 = passage('charge');
    for (const id of COMPANY) {
      // off the wall before it falls
      expect(lift(id, t0), `${id} is down from the wall`).toBeLessThan(0.1);
      expect(at(id, t0).z, `${id} is inside the Gate`).toBeLessThan(WALL_Z - 0.8);
    }
    const out = (id: string) => first((t) => at(id, t).z > WALL_Z, t0);
    for (const id of COMPANY) {
      const t = out(id);
      expect(t, `${id} comes out`).toBeGreaterThan(t0 + 0.05);
      expect(t, `${id} comes out in the charge`).toBeLessThan(passage('eagles'));
      expect(at(id, t).x, `${id} by the gap`).toBeGreaterThan(2.3);
      expect(at(id, t).x, `${id} by the gap`).toBeLessThan(4.7);
      if (id !== 'thorin') expect(t, `${id} behind Thorin`).toBeGreaterThanOrEqual(out('thorin'));
    }
  });

  it('lets Bilbo see the eagles come out of the west, and then a stone strikes him down', () => {
    const come = first((t) => onTile(where('eagles-of-the-misty-mountains', t)));
    expect(come).toBeGreaterThan(passage('eagles'));
    const then = where('eagles-of-the-misty-mountains', come);
    const later = where('eagles-of-the-misty-mountains', come + 0.03);
    expect(then.x).toBeLessThan(-6);
    expect(later.x).toBeGreaterThan(then.x);
    const struck = first((t) => at('bilbo', t).action === 'lie');
    expect(struck).toBeGreaterThan(come);
    expect(struck).toBeLessThan(passage('beorn'));
    for (const t of during(struck, 1)) expect(at('bilbo', t).action, `${t}`).toBe('lie');
    expect(scene.sound!.some((s) => s.cue === 'thud' && Math.abs(s.t - struck) < 0.01)).toBe(true);
  });

  it('has Thorin go down before Beorn comes, and Fíli and Kíli fall beside him', () => {
    const down = first((t) => at('thorin', t).action === 'lie');
    expect(down).toBeGreaterThan(passage('eagles'));
    expect(down).toBeLessThan(passage('beorn'));
    for (const id of ['fili', 'kili']) {
      const fell = first((t) => at(id, t).action === 'lie');
      expect(fell, `${id} stands over him first`).toBeGreaterThan(down);
      expect(apart(at(id, fell), at('thorin', down)), `${id} beside him`).toBeLessThan(1.5);
      for (const t of during(fell, 1)) expect(at(id, t).action, `${id} at ${t}`).toBe('lie');
    }
  });

  it('brings the bear up the valley, carries Thorin out on its back, and sets him down', () => {
    const come = first((t) => onTile(at('beorn', t)));
    expect(come).toBeGreaterThan(passage('eagles'));
    expect(at('beorn', come).z, 'from the south').toBeGreaterThan(5);
    const up = first((t) => lift('thorin', t) > 1, passage('beorn'));
    const off = first((t) => lift('thorin', t) < 0.1, up);
    expect(up).toBeGreaterThan(passage('beorn'));
    expect(off).toBeGreaterThan(up + 0.01);
    for (const t of during(up + 0.0005, off - 0.001)) {
      expect(apart(at('thorin', t), at('beorn', t)), `on the bear at ${t}`).toBeLessThan(0.4);
      expect(lift('thorin', t), `on its back at ${t}`).toBeGreaterThan(1.2);
      expect(lift('thorin', t), `on its back at ${t}`).toBeLessThan(1.6);
    }
    expect(apart(at('thorin', off), at('thorin', up)), 'out of the fight').toBeGreaterThan(1.5);
  });

  it('has the bear crush Bolg in one stroke, and the enemy flee the way they came', () => {
    const bolg = first((t) => at('bolg', t).action === 'lie');
    expect(bolg).toBeGreaterThan(passage('beorn'));
    expect(bolg).toBeLessThan(passage('cost'));
    const stroke = track('beorn').keyframes.filter((k) => k.action === 'fight' && k.once);
    expect(stroke).toHaveLength(1);
    expect(bolg).toBeGreaterThan(stroke[0]!.t);
    expect(bolg).toBeLessThan(stroke[0]!.t + 0.03);
    expect(apart(at('beorn', bolg), at('bolg', bolg))).toBeLessThan(2.6);
    for (const foe of ['goblins-of-the-misty-mountains', 'wargs']) {
      expect(onTile(where(foe, passage('cost'))), `${foe} fled`).toBe(false);
      expect(where(foe, bolg + 0.01).x, `${foe} going west`).toBeLessThan(where(foe, bolg - 0.03).x + 0.01);
    }
  });

  it('ends on Thorin laid with Balin by him and Fíli and Kíli where they fell', () => {
    const t = 1;
    for (const id of ['thorin', 'fili', 'kili']) expect(at(id, t).action, id).toBe('lie');
    expect(apart(at('balin', t), at('thorin', t))).toBeLessThan(1);
    for (const s of during(passage('cost') + 0.02, 1)) {
      expectInFrame(scene, s, ['thorin', 'balin', 'fili', 'kili']);
      expectOnPhone(scene, s, ['thorin', 'balin', 'fili', 'kili']);
    }
  });

  it('holds what each passage names, on a monitor and a phone', () => {
    const moments: [number, string[]][] = [
      [0, ['thorin', 'dain', 'bard', 'thranduil', 'gandalf']],
      [0.205, ['bolg']],
      [0.25, ['thranduil', 'bard', 'dain']],
      [0.46, ['thorin', 'fili', 'kili', 'balin', 'dwalin']],
      [first((t) => at('bilbo', t).action === 'lie'), ['bilbo']],
      [first((t) => at('thorin', t).action === 'lie') + 0.005, ['thorin', 'fili', 'kili']],
      [first((t) => lift('thorin', t) > 1, passage('beorn')) + 0.008, ['beorn', 'thorin']],
      [first((t) => at('bolg', t).action === 'lie'), ['beorn', 'bolg']],
    ];
    for (const [t, ids] of moments) {
      expectInFrame(scene, t, ids);
      expectOnPhone(scene, t, ids);
    }
  });

  it('has no crowd figure inside anybody named', () => {
    const seed = [...scene.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 97;
    const made = dressedArmies(scene.armies!, factions, new THREE.Group(), seed, { banners: true, seconds: scene.durationSeconds });
    const wrong = new Map<string, string>();
    for (let i = 0; i <= 400; i++) {
      const t = i / 400;
      made.update(t, 0);
      const crowd = scene.armies!.flatMap((a, k) => {
        const p = sampleArmy(a, t);
        return p.down > 0 || factions.get(a.faction)!.kind === 'eagle' ? [] : made.figures(k).map((f) => ({ a, shape: shapeOf(f) }));
      });
      for (const named of scene.tracks) {
        const p = samplePose(named, t);
        if (!onTile(p) || named.characterId === 'lord-of-the-eagles' || lift(named.characterId, t) > 0.6) continue;
        for (const { a, shape } of crowd) {
          if (!shape) continue;
          if (Math.hypot(shape.x - p.x, shape.z - p.z) < shape.radius + 0.12 && !wrong.has(`${named.characterId}/${a.faction}`)) wrong.set(`${named.characterId}/${a.faction}`, `${named.characterId} in ${a.faction} at ${t}`);
        }
      }
    }
    expect([...wrong.values()], [...wrong.values()].join('; ')).toEqual([]);
    expect(everyone(made, scene.armies!.length).length).toBeGreaterThan(40);
  });

  it('keeps every host out of the river while it stands', () => {
    const RIVER = [[2.35, -7], [1.8, -5], [1.8, -4], [2.9, -2.7], [2.4, -1.2], [1.5, 0.5], [-0.3, 2.4], [-1.4, 4.4], [-1.4, 7]] as const;
    const off = (x: number, z: number) => Math.min(...RIVER.slice(1).map(([bx, bz], i) => {
      const [ax, az] = RIVER[i]!;
      const u = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
      return Math.hypot(x - ax - u * (bx - ax), z - az - u * (bz - az));
    }));
    for (const a of scene.armies!.filter((x) => factions.get(x.faction)!.kind !== 'eagle')) {
      for (const t of SAMPLES.filter((_, i) => i % 10 === 0)) {
        const p = sampleArmy(a, t);
        if (p.moving || !onTile(p)) continue;
        expect(off(p.x, p.z), `${a.faction} at ${t}`).toBeGreaterThan(0.6);
      }
    }
  });

  it('reads muted, in every language', () => {
    expectReadable(scene);
    expect(LANGS).toContain('es');
  });
});

/** The ground the shot holds across on a monitor, at t. */
function framingWidth(t: number): number {
  const keys = scene.camera!;
  const next = keys.findIndex((k) => k.t > t);
  if (next === -1) return keys.at(-1)!.width;
  return Math.max(keys[Math.max(0, next - 1)]!.width, keys[next]!.width);
}
