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
import { atArmsReach } from './helpers/apart.ts';
import { dressedArmies, everyone, shapeOf } from './helpers/crowd.ts';
import { framingAt, HALF_HEIGHT, PHONE_ASPECT, PHONE_CHROME, SET_LOOK, zoomForShot, onScreen } from '../src/scene/framing.ts';
import { heightField } from '../src/scene/ground.ts';
import { lightAt } from '../src/scene/lighting.ts';
import { parseModel } from '../src/scene/models.ts';
import { FIGURE_HEIGHT } from '../src/scene/seats.ts';
import { headingAt, modelAt, onTile, poseHeight, samplePose, unseenAt } from '../src/timeline.ts';
import { loadCharacter, posedBy } from './helpers/model.ts';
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

/** The army of a faction, and where it is: its first band, for a faction drawn in more than one. */
const host = (faction: string) => scene.armies!.find((a) => a.faction === faction)!;
const where = (faction: string, t: number) => sampleArmy(host(faction), t);
/** Every band of the goblins and wargs; the lone goblins who fall are not bands. */
const bands = () => scene.armies!.filter((a) => FOES.includes(a.faction) && a.size !== 'one');
const fallers = () => scene.armies!.filter((a) => a.size === 'one');

/** Half a dwarf across the shoulders, and how near a foe must be to be at hand. */
const BODY = 0.3, REACH = 1;
/** The widest of the company, half across as drawn (dori and bombur, tests/helpers/width.ts), and where a leg stands aside (dwarf_rig.py's knees). */
const WIDEST = 0.29, LEG = 0.105;
const FOES = ['goblins-of-the-misty-mountains', 'wargs'];

/** The tile as the kit built it, for the wall and the rocks. */
const kit = new THREE.Group();
/** Every army dressed as the site draws it, and the figures of a faction at t. */
const dressed = () => {
  const seed = [...scene.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 97;
  const made = dressedArmies(scene.armies!, factions, new THREE.Group(), seed, { banners: true, seconds: scene.durationSeconds });
  return (t: number, factionIds: string[]) => {
    made.update(t, 0);
    // the fallen are no foe at hand, and lie where nobody stands on them (below)
    return scene.armies!.flatMap((a, k) => (factionIds.includes(a.faction) && !sampleArmy(a, t).down ? made.figures(k).flatMap((f) => shapeOf(f) ?? []) : []));
  };
};

let ground: (x: number, z: number) => number;
const feet = (id: string, t: number) => poseHeight(at(id, t), ground);
const lift = (id: string, t: number) => feet(id, t) - ground(at(id, t).x, at(id, t).z);

beforeAll(async () => {
  const bytes = fs.readFileSync(path.join(root, 'assets/kits/erebor/front-gate.glb'));
  kit.add((await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene);
  kit.updateMatrixWorld(true);
  const read = heightField(kit);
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
    for (const band of bands()) {
      const foe = band.faction;
      expect(onTile(sampleArmy(band, 0)), `${foe} not there as it opens`).toBe(false);
      const come = first((t) => onTile(sampleArmy(band, t)));
      expect(come, `${foe} come before the alliance`).toBeLessThan(passage('alliance'));
      expect(sampleArmy(band, passage('alliance')).x, `${foe} are at the western end`).toBeLessThan(-2);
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
      if (id !== 'thorin') expect(t, `${id} behind Thorin`).toBeGreaterThanOrEqual(out('thorin'));
    }
  });

  it('takes the company past the fallen stones, not through them', () => {
    const heap = heightField(kit.getObjectByName('sink-rubble')!);
    const through = COMPANY.flatMap((id) => {
      // stones over the ankle under either leg, while they are on the move
      const inside = during(passage('charge'), 1).filter((t) => {
        const p = at(id, t);
        return p.moving && [-LEG, 0, LEG].some((d) => (heap(p.x + d, p.z) ?? -Infinity) - feet(id, t) > 0.08);
      });
      return inside.length ? [`${id} ${inside[0]}-${inside.at(-1)}`] : [];
    });
    expect(through).toEqual([]);
  });

  it('takes nobody through the standing ends of the wall: out and in only by the gap', () => {
    const box = (name: string) => new THREE.Box3().setFromObject(kit.getObjectByName(name)!);
    const gap = box('sink-breach-low'), standing = box('sink-wall-lower');
    expect(gap.max.x - gap.min.x, 'the gap is wider than a dwarf').toBeGreaterThan(2 * BODY);
    const wrong = new Map<string, string>();
    for (const track of scene.tracks) {
      const id = track.characterId;
      for (let i = 0; i <= 8000; i++) {
        const t = i / 8000, p = at(id, t);
        // on the crown, or above it, is over the wall and not through it
        if (!onTile(p) || lift(id, t) > CROWN - 0.2) continue;
        if (p.z < standing.min.z || p.z > standing.max.z + BODY || p.x < standing.min.x - BODY || p.x > standing.max.x + BODY) continue;
        if (p.x >= gap.min.x + WIDEST - 1e-3 && p.x <= gap.max.x - WIDEST) continue;
        if (!wrong.has(id)) wrong.set(id, `${id} at t = ${t.toFixed(4)} (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
      }
    }
    expect([...wrong.values()], [...wrong.values()].join('; ')).toEqual([]);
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

  it('has Thorin, Fíli and Kíli fall in the fight, foes at hand, and only then the bear', () => {
    const figures = dressed();
    const come = first((t) => onTile(at('beorn', t)));
    const fell = (id: string) => first((t) => at(id, t).action === 'lie');
    const last = Math.max(fell('fili'), fell('kili'));
    const nearest = (id: string, t: number) => Math.min(...figures(t, FOES).map((f) => apart(f, at(id, t))), Infinity);
    for (const id of ['thorin', 'fili', 'kili']) {
      expect(fell(id), `${id} is down before the bear is there`).toBeLessThan(come);
      // fought for and struck down with the enemy on them, and the enemy still on them until all three are down
      for (const t of [fell(id) - 0.02, fell(id) - 0.01, fell(id), ...during(fell(id), last + 0.004)]) {
        expect(nearest(id, t), `a foe at hand for ${id} at ${t.toFixed(3)}`).toBeLessThan(REACH);
      }
    }
  });

  it('keeps the wolves and goblins out of the rocks', () => {
    const figures = dressed();
    const meshes: THREE.Object3D[] = [kit.getObjectByName('front-gate')!];
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    kit.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = material; });
    const ray = new THREE.Raycaster();
    const WAYS = Array.from({ length: 8 }, (_, i) => new THREE.Vector3(Math.cos((i * Math.PI) / 4), 0, Math.sin((i * Math.PI) / 4)));
    // inside stone, most ways out meet it from behind
    const inside = (p: THREE.Vector3) => WAYS.filter((way) => {
      ray.set(p, way);
      const hit = ray.intersectObjects(meshes, true)[0];
      return !!hit && hit.face!.normal.clone().transformDirection(hit.object.matrixWorld).dot(way) > 0;
    }).length >= 4;
    const wrong = new Map<number, string>();
    for (let i = 0; i <= 100; i++) {
      const t = i / 100;
      figures(t, FOES).forEach((f, n) => {
        if (!wrong.has(n) && inside(new THREE.Vector3(f.x, f.y + 0.2, f.z))) wrong.set(n, `foe ${n} at (${f.x.toFixed(2)}, ${f.z.toFixed(2)}), t = ${t}`);
      });
    }
    expect([...wrong.values()], [...wrong.values()].join('; ')).toEqual([]);
  });

  it('keeps each band of goblins and dwarves from standing in itself', () => {
    const figures = dressed();
    for (const faction of ['goblins-of-the-misty-mountains', 'dwarves-of-the-iron-hills']) {
      let worst = '';
      let least = 0.75;
      for (let i = 0; i <= 200; i++) {
        const t = i / 200, band = figures(t, [faction]);
        band.forEach((a, m) => band.slice(m + 1).forEach((b) => {
          const share = apart(a, b) / (a.radius + b.radius);
          if (share < least) [least, worst] = [share, `${faction} ${share.toFixed(2)} at t = ${t}`];
        }));
      }
      expect(worst, worst).toBe('');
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
    for (const band of bands()) {
      expect(onTile(sampleArmy(band, passage('cost'))), `${band.faction} fled`).toBe(false);
      expect(sampleArmy(band, bolg + 0.01).x, `${band.faction} going west`).toBeLessThan(sampleArmy(band, bolg - 0.03).x + 0.01);
    }
  });

  it('has the goblins hold until the bear is in sight, and only then run', () => {
    for (const band of bands().filter((a) => a.faction === 'goblins-of-the-misty-mountains')) {
      const goes = first((t) => { const s = sampleArmy(band, t); return s.action === 'run'; }, 0.71);
      const bear = at('beorn', goes);
      expect(onScreen(framingAt(scene.camera, goes), bear.x, bear.z, 1.6), `the bear at ${goes}`).toBe(true);
    }
  });

  // #502: the dwarves of the Iron Hills and the men of the lake are not two rows looking at goblins.
  // From the charge until the bear is in sight their fronts stay at arm's reach, both sides striking.
  const MELEE = [passage('charge') + 0.03, 0.72] as const;
  const ALLIES = ['men-of-lake-town', 'dwarves-of-the-iron-hills'];

  it('has the men and Dáin’s dwarves at arm’s reach of the goblins, both sides fighting', () => {
    const figures = dressed();
    for (const t of during(...MELEE)) {
      const goblins = figures(t, ['goblins-of-the-misty-mountains']);
      for (const ally of ALLIES) {
        const near = atArmsReach(figures(t, [ally]), goblins);
        expect(near, `${ally} at hand with the goblins at ${t}`).toBeGreaterThanOrEqual(3);
        expect(atArmsReach(goblins, figures(t, [ally])), `goblins at hand with ${ally} at ${t}`).toBeGreaterThanOrEqual(3);
        expect(where(ally, t).action, `${ally} fighting at ${t}`).toBe('fight');
      }
      for (const band of bands().filter((a) => a.faction === 'goblins-of-the-misty-mountains')) {
        expect(sampleArmy(band, t).action, `goblins fighting at ${t}`).toBe('fight');
      }
    }
  }, 90_000);

  it('has the line give ground and take it, the men and dwarves facing the goblins all the while', () => {
    for (const ally of ALLIES) {
      // the goblins come at them from the west: ground given is east (+x), ground taken west
      let given = 0, taken = 0, least = Infinity, most = -Infinity;
      for (const t of during(...MELEE)) {
        const s = where(ally, t);
        expect(Math.sin(s.heading), `${ally} face the goblins at ${t}`).toBeLessThan(-0.7);
        least = Math.min(least, s.x);
        most = Math.max(most, s.x);
        given = Math.max(given, s.x - least);
        taken = Math.max(taken, most - s.x);
      }
      expect(given, `${ally} give ground`).toBeGreaterThan(0.35);
      expect(taken, `${ally} take it`).toBeGreaterThan(0.35);
    }
  }, 90_000);

  it('drops some goblins in the fight, seen on a monitor and a phone, and nobody stands on them', () => {
    const figures = dressed();
    const fallen = fallers();
    expect(fallen.length).toBeGreaterThanOrEqual(3);
    for (const a of fallen) {
      expect(a.faction).toBe('goblins-of-the-misty-mountains');
      const fall = a.keyframes.at(-1)!;
      expect(fall.action).toBe('fall');
      expect(fall.t).toBeGreaterThan(passage('charge'));
      expect(fall.t, 'before the bear').toBeLessThan(0.72);
      // struck down at arm's reach of somebody: a host, or one of the company
      const before = a.keyframes.at(-2)!.t;
      const me = { x: fall.x, z: fall.z, radius: 0.27 };
      const theirs = [...figures(before, [...ALLIES, 'elves-of-mirkwood']), ...COMPANY.map((id) => ({ ...at(id, before), radius: 0.3 }))];
      expect(atArmsReach([me], theirs), `somebody at hand at ${before} by (${fall.x}, ${fall.z})`).toBe(1);
      const shot = framingAt(scene.camera, fall.t);
      expect(onScreen(shot, fall.x, fall.z, 1.6), `the fall at ${fall.t} on a monitor`).toBe(true);
      expect(onScreen(shot, fall.x, fall.z, PHONE_ASPECT, 0, PHONE_CHROME), `the fall at ${fall.t} on a phone`).toBe(true);
    }
    // a body lies from its feet away from where it looked; nobody comes to stand in it
    const bodies = fallen.map((a) => {
      const fall = a.keyframes.at(-1)!, { heading } = sampleArmy(a, 1);
      return { fall, dx: -Math.sin(heading) * 0.85, dz: -Math.cos(heading) * 0.85 };
    });
    for (const t of during(Math.min(...bodies.map((b) => b.fall.t)), 1)) {
      const standing = [...figures(t, [...ALLIES, 'elves-of-mirkwood', ...FOES]),
        ...scene.tracks.filter((k) => k.characterId !== 'lord-of-the-eagles').map((k) => samplePose(k, t))
          .filter((p) => onTile(p) && p.action !== 'lie').map((p) => ({ x: p.x, z: p.z }))];
      for (const { fall, dx, dz } of bodies) {
        if (t < fall.t) continue;
        for (const p of standing) {
          const u = Math.max(0, Math.min(1, ((p.x - fall.x) * dx + (p.z - fall.z) * dz) / (dx * dx + dz * dz)));
          expect(Math.hypot(p.x - fall.x - u * dx, p.z - fall.z - u * dz), `somebody on the fallen at (${fall.x}, ${fall.z}) at ${t}`).toBeGreaterThan(0.25);
        }
      }
    }
  }, 90_000);

  // #313: the elves' spears stood in front of Bolg as the bear struck him.
  it('has no spear or banner across Bolg as the bear strikes', async () => {
    const stroke = track('beorn').keyframes.find((k) => k.action === 'fight' && k.once)!;
    const model = await loadCharacter('bolg');
    const height = FIGURE_HEIGHT * built.index.characters.find((c) => c.id === 'bolg')!.scale!;
    const made = dressedArmies(scene.armies!, factions, new THREE.Group(), [...scene.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 97, { banners: true, seconds: scene.durationSeconds });
    // the camera looks down from the south-east: across the screen, up it, and toward the eye
    const seen = (p: THREE.Vector3) => ({ x: (p.x - p.z) / Math.SQRT2, y: -(p.x + p.z) / Math.sqrt(6) + p.y * Math.sqrt(2 / 3), near: (p.x + p.y + p.z) / Math.sqrt(3) });
    const up = new THREE.Vector3(0, 1, 0);
    const crossing: string[] = [];
    for (const t of during(stroke.t, stroke.t + 0.03)) {
      made.update(t, 0);
      const b = at('bolg', t), y = ground(b.x, b.z), heading = headingAt(track('bolg'), t, scene.durationSeconds);
      const his = posedBy(model, 'idle', 0).all.map((v) => seen(v.p.clone().multiplyScalar(height).applyAxisAngle(up, heading).add(new THREE.Vector3(b.x, y, b.z))));
      const box = { x0: Math.min(...his.map((p) => p.x)), x1: Math.max(...his.map((p) => p.x)), y0: Math.min(...his.map((p) => p.y)), y1: Math.max(...his.map((p) => p.y)), near: Math.max(...his.map((p) => p.near)) };
      const banners = made.group.children.filter((m) => !(m as THREE.InstancedMesh).isInstancedMesh) as THREE.Mesh[];
      const drawn: [string, THREE.Vector3[]][] = [
        ...scene.armies!.flatMap((a, k) => made.figures(k).map((f): [string, THREE.Vector3[]] => [a.faction, f.corners()])),
        ...banners.map((m): [string, THREE.Vector3[]] => {
          m.updateMatrixWorld(true);
          const p = m.geometry.getAttribute('position');
          return ['a banner', Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld))];
        }),
      ];
      for (const [who, corners] of drawn) {
        const flat = corners.map(seen);
        // every edge of every triangle, stepped along, so a long thin shaft is not stepped over
        for (let i = 0; i < flat.length; i++) {
          const p = flat[i]!, q = flat[i - (i % 3) + ((i + 1) % 3)]!;
          for (let u = 0; u <= 1; u += 0.05) {
            const x = p.x + (q.x - p.x) * u, v = p.y + (q.y - p.y) * u, near = p.near + (q.near - p.near) * u;
            if (near > box.near && x > box.x0 && x < box.x1 && v > box.y0 && v < box.y1) crossing.push(`${who} at ${t.toFixed(4)}`);
          }
        }
      }
    }
    expect([...new Set(crossing)], 'in front of Bolg').toEqual([]);
  }, 60_000);

  it('has the bear strike Bolg from his side, leaving him in view', () => {
    // the camera looks from the south-east: x + z is how near it, x − z how far to the right (#313)
    const stroke = track('beorn').keyframes.find((k) => k.action === 'fight' && k.once)!;
    const bear = at('beorn', stroke.t), bolg = at('bolg', stroke.t);
    expect(bear.x - bear.z - (bolg.x - bolg.z), 'beside him on the screen').toBeGreaterThan(1.5);
    expect(bear.x + bear.z - (bolg.x + bolg.z), 'and less in front of him').toBeLessThan(0.6);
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
  }, 90_000);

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

  // Two heights tall and five across on the wing, he is easily cut: whatever of him is on screen is
  // under the title bar, on a monitor and on a phone. While the three fall, the bear carries Thorin
  // out and strikes Bolg, the shot holds the ground, so there he is off the screen altogether.
  it('shows the Lord of the Eagles whole or not at all', async () => {
    const model = await loadCharacter('lord-of-the-eagles');
    const height = FIGURE_HEIGHT * built.index.characters.find((c) => c.id === 'lord-of-the-eagles')!.scale!;
    const beat = [0, 0.25, 0.5, 0.75].flatMap((f) => posedBy(model, 'fly', f).all.map((v) => v.p.multiplyScalar(height)));
    const screens = [['monitor', 1.6, 0.04], ['phone', PHONE_ASPECT, PHONE_CHROME.top]] as const;
    const up = new THREE.Vector3(0, 1, 0), r = new THREE.Vector3();
    const cut: string[] = [];
    for (const t of during(0, 1)) {
      const p = at('lord-of-the-eagles', t);
      if (p.action !== 'fly') continue;
      const held = t >= 0.68 && t <= 0.87;
      const y = feet('lord-of-the-eagles', t), heading = headingAt(track('lord-of-the-eagles'), t, scene.durationSeconds);
      for (const [screen, aspect, bar] of screens) {
        const shot = framingAt(scene.camera, t)!, halfUp = HALF_HEIGHT / zoomForShot(shot, aspect), top = 1 - 2 * bar;
        let seen = false, over = false;
        for (const q of beat) {
          r.copy(q).applyAxisAngle(up, heading);
          const dx = p.x + r.x - shot.x, dz = p.z + r.z - shot.z;
          const aside = Math.abs(dx - dz) / Math.SQRT2 > halfUp * aspect;
          if (aside) { if (held) over = true; continue; }
          const v = (-(dx + dz) / Math.sqrt(6) + (y + r.y - SET_LOOK) * Math.sqrt(2 / 3)) / halfUp;
          if (v > top) over = true;
          else if (v > -1) seen = true;
        }
        if (seen && over) cut.push(`${screen} at ${t}`);
      }
    }
    expect(cut).toEqual([]);
  }, 60_000);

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
