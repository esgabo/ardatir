// "Prisoners of the Elvenking" (#293), read as the site reads it: who is where at each passage (the
// scene's order, docs/ART.md "Lessons from the Unexpected Party"), the king on his chair, the lids that
// lift before anyone is under them, the guards who never touch the bridge, the doors or the dwarves,
// and Bilbo unseen from the first moment to the last. Pure samplers on the real staging and kit.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import YAML from 'yaml';
import { buildContent } from '../scripts/content/build.ts';
import { EventClock } from '../src/eventClock.ts';
import type { EventDetail } from '../src/data/types.ts';
import { createArmies, sampleArmy } from '../src/scene/armies.ts';
import { groundHeight } from '../src/scene/diorama.ts';
import { parseModel } from '../src/scene/models.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { revealAt } from '../src/scene/reveal.ts';
import { onTile, samplePose, unseenAt } from '../src/timeline.ts';
import { framingAt } from '../src/scene/framing.ts';
import { expectInFrame, expectNoCrowding, expectOnPhone, expectReadable, expectSeated } from './helpers/scene.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'prisoners-of-the-elvenking') as EventDetail;

const track = (id: string) => scene.tracks.find((t) => t.characterId === id)!;
const at = (id: string, t: number) => samplePose(track(id), t);
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const endOf = (id: string) => scene.narration[scene.narration.findIndex((n) => n.id === id) + 1]?.t ?? 1;
const SAMPLES = Array.from({ length: 4001 }, (_, i) => i / 4000);
const between = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t <= to);
const first = (is: (t: number) => boolean) => SAMPLES.find(is) ?? NaN;
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

const DWARVES = ['balin', 'dwalin', 'fili', 'kili', 'dori', 'nori', 'ori', 'oin', 'gloin', 'bifur', 'bofur', 'bombur'];
const CAPTIVES = ['thorin', ...DWARVES];

// The kit's places (scripts/models/blender/elvenking.py): the throne, the great doors' step and the way
// in, the hall's walls, the mouth of the passage, Thorin's door and the butler's table.
const THRONE = { x: -3.6, z: -5.35 };
const SEAT_TOP = 0.46;
const inHall = (p: { x: number; z: number }) => p.x > -6.3 && p.x < -0.7 && p.z > -6.3 && p.z < -0.3;
const onBank = (p: { x: number; z: number }) => p.z > 5.5;
const inPassage = (p: { x: number; z: number }) => p.x > -0.7 && p.z > -4.0 && p.z < -2.8;
const inCellar = (p: { x: number; z: number }) => p.x > -1.9 && p.z > 0.6;
const THORIN_DOOR = { x: 5.05, z: -3.4 };

/** The first moment from `from` that `is` holds for `id`. */
const when = (id: string, from: number, is: (p: ReturnType<typeof at>) => boolean) => first((t) => t >= from && is(at(id, t)));
/** The last moment a figure is where `is` says. */
const lastWhere = (id: string, is: (p: ReturnType<typeof at>) => boolean) => [...SAMPLES].reverse().find((t) => is(at(id, t))) ?? NaN;

describe('standing still', () => {
  it('nobody stands on a walk key for more than a moment: a figure that stops is idle, not held on a frame of the walk', () => {
    const stuck: string[] = [];
    for (const tr of scene.tracks) {
      tr.keyframes.forEach((k, i) => {
        const next = tr.keyframes[i + 1];
        // (A walk key is how a move is walked into; the idle key follows it at once.)
        if (k.action === 'walk' && next && Math.hypot(next.x - k.x, next.z - k.z) < 1e-6 && (next.t - k.t) * scene.durationSeconds > 0.4) stuck.push(`${tr.characterId} at ${k.t}`);
      });
    }
    expect(stuck).toEqual([]);
  });
});

describe('the order of the scene', () => {
  it('thorin: Thorin is in his cell all along, the twelve sit worn out on the bank and Bilbo is behind them', () => {
    expect(at('thorin', 0).x).toBeGreaterThan(THORIN_DOOR.x);
    for (const id of DWARVES) {
      expect(onBank(at(id, 0)), `${id} on the bank`).toBe(true);
      expect(at(id, 0).action, `${id} sits`).toBe('sit');
    }
    expect(at('bilbo', 0).x).toBeLessThan(-6);
    expect(onBank(at('bilbo', 0))).toBe(true);
    // the escort stands at the head of the bridge, the king's guard is already in the hall
    const [escort, guard] = scene.armies!;
    expect(escort.keyframes[0].z).toBeLessThan(5.5);
    expect(inHall(guard.keyframes[0])).toBe(true);
  });

  it('thorin: the elves bid them rise, and nobody is marched till they have: then two rows become a file', () => {
    for (const id of DWARVES) {
      const rose = when(id, 0, (p) => p.action !== 'sit');
      const marched = when(id, 0, (p) => p.moving);
      expect(rose, id).toBeLessThan(marched);
      expect(rose, id).toBeLessThan(passage('gates'));
    }
  });

  it('gates: the line crosses the bridge during the passage, the escort first, Bilbo last, and goes in at the doors', () => {
    const bridge = (id: string) => when(id, 0, (p) => p.z < 5.2 && p.moving);
    const order = DWARVES.map(bridge);
    expect([...order].sort((a, b) => a - b)).toEqual(order); // in file, in the order they are listed in
    expect(order[0]).toBeGreaterThan(passage('thorin') + 0.05);
    const door = (id: string) => when(id, 0, (p) => p.z < -0.3);
    for (const id of DWARVES) expect(door(id), `${id} goes in`).toBeLessThan(passage('king') + 0.04);
    // Bilbo is the last through, and slips in before the door shuts on the elves outside
    for (const id of DWARVES) expect(door('bilbo'), id).toBeGreaterThan(door(id));
    expect(door('bilbo')).toBeLessThan(passage('king') + 0.02);
    expect(door('bilbo')).toBeGreaterThan(passage('gates') + 0.08);
    // the escort leads: it is across the bridge before the first prisoner is
    const [escort] = scene.armies!;
    const over = first((t) => sampleArmy(escort, t).z < 2.5);
    expect(over).toBeLessThan(when('balin', 0, (p) => p.z < 2.5));
  });

  it('gates: the hall’s lid lifts as the first is through the doors and before anyone stands under it', () => {
    const firstIn = Math.min(...DWARVES.map((id) => when(id, 0, (p) => p.z < -0.3)));
    for (const t of between(0, firstIn - 0.005)) expect(revealAt(scene.reveal, t).hall ?? 0, `hall lid at ${t}`).toBeLessThan(0.5);
    // (the king and his guard are under it from the start, and are not seen until it lifts)
    const lifted = first((t) => (revealAt(scene.reveal, t).hall ?? 0) >= 0.9);
    expect(lifted).toBeGreaterThan(firstIn - 0.02);
    expect(lifted).toBeLessThan(passage('king'));
    // and the doors stand in the hillside first: the lid is shut while the line crosses the bridge
    expect(revealAt(scene.reveal, passage('gates') + 0.02).hall ?? 0).toBe(0);
  });

  it('king: the twelve stand before the king’s chair, the Elvenking sits on it with his staff, his guard beside him', () => {
    const t = passage('king') + 0.05;
    for (const id of DWARVES) {
      const p = at(id, t);
      expect(inHall(p), `${id} in the hall`).toBe(true);
      expect(p.action, `${id} stands`).toBe('idle');
      expect(p.moving, `${id} is still`).toBe(false);
      expect(p.z, `${id} is before the dais`).toBeGreaterThan(THRONE.z + 1);
      expect(apart(p, THRONE), `${id} is within speaking distance`).toBeLessThan(4.4);
    }
    expect(modelOf('thranduil')).toMatch(/thranduil-staff\.glb$/);
    expect(apart(at('thranduil', t), THRONE)).toBeLessThan(0.05);
    const [, guard] = scene.armies!;
    expect(apart(sampleArmy(guard, t), THRONE)).toBeLessThan(2);
  });

  it('king: he sits (a seat from sitY, a look), and the dwarves sat on the bank were seated on the ground', () => {
    expectSeated(scene, ['thranduil'], 0, 1, { body: 'tallfolk', height: SEAT_TOP });
    expectSeated(scene, DWARVES, 0, 0.05, { body: 'dwarf', height: 0 });
  });

  it('king: he asks, and Dwalin’s thought answers it after (lesson 3); his judgment comes when they are silent', () => {
    const asks = first((t) => /Why would dwarves/.test(at('thranduil', t).thought?.en ?? ''));
    const answer = first((t) => /Not a word about the Mountain/.test(at('dwalin', t).thought?.en ?? ''));
    const manners = first((t) => /A cell apiece/.test(at('thranduil', t).thought?.en ?? ''));
    expect(asks).toBeGreaterThanOrEqual(passage('king'));
    expect(answer).toBeGreaterThan(asks);
    expect(manners).toBeGreaterThan(answer);
    expect(manners).toBeGreaterThanOrEqual(passage('cells'));
    // he asks when all twelve are before him
    for (const id of DWARVES) expect(at(id, asks).moving, id).toBe(false);
  });

  it('cells: the cells’ lid lifts before the first is taken, and each is taken to his own cell, the farthest first', () => {
    const goes = DWARVES.map((id) => ({ id, from: when(id, passage('cells') - 0.02, (p) => p.moving && inHall(p)) }));
    const firstGoes = Math.min(...goes.map((g) => g.from));
    expect(firstGoes).toBeGreaterThanOrEqual(passage('cells'));
    const enters = Math.min(...DWARVES.map((id) => when(id, passage('cells') - 0.02, inPassage)));
    expect(first((t) => (revealAt(scene.reveal, t).cells ?? 0) >= 0.9)).toBeLessThan(enters);
    expect(revealAt(scene.reveal, passage('king') + 0.05).cells ?? 0).toBe(0);
    const cells = DWARVES.map((id) => ({ id, p: at(id, 1) }));
    // one to a cell, twelve cells: six a side, 0.8 apart
    const keys = new Set(cells.map(({ p }) => `${Math.round(p.x * 5) / 5},${p.z < -3.4 ? 'n' : 's'}`));
    expect(keys.size).toBe(12);
    for (const { id, p } of cells) {
      expect(p.x, id).toBeGreaterThan(0.3);
      expect(p.x, id).toBeLessThan(5.0);
      expect(Math.abs(p.z + 3.4), `${id} is in a cell, not the passage`).toBeGreaterThan(1.1);
    }
    // the first to leave takes the farthest cell, so nobody walks past a cell that is filled: in the order they go
    const byGoing = [...goes].sort((a, b) => a.from - b.from).map((g) => g.id);
    const xs = byGoing.map((id) => at(id, 1).x);
    for (let i = 2; i < xs.length; i++) expect(xs[i], `${byGoing[i]} comes after ${byGoing[i - 2]}`).toBeLessThanOrEqual(xs[i - 2] + 1e-6);
    // and every one is in his cell by the time the story turns to Bilbo's wandering
    for (const id of DWARVES) expect(when(id, passage('cells'), (p) => !p.moving && p.x > 0.3 && Math.abs(p.z + 3.4) > 1.1), id).toBeLessThan(passage('wander') + 0.1);
    // Dori's thought comes once he is behind his door
    const dori = first((t) => /Alone behind a door/.test(at('dori', t).thought?.en ?? ''));
    expect(at('dori', dori).moving).toBe(false);
    expect(Math.abs(at('dori', dori).z + 3.4)).toBeGreaterThan(1.1);
  });

  // The kit's cell doors (`sink-door-n0..s5`, `sink-door-thorin`) are shut leaves that start shown (#293):
  // the staging hides each until its dwarf is in his cell, and shows it in the instant he is. Thorin's is
  // shut from the first moment. (Barrels Out of Bond, #294, keys them away when Bilbo opens them.)
  it('cells: each cell’s door is shut behind its dwarf, never before he is in, and stays shut', () => {
    const doorOf = (id: string) => {
      const p = at(id, 1);
      return `sink-door-${p.z < -3.4 ? 'n' : 's'}${Math.floor((p.x - 0.7) / 0.8 + 0.5)}`;
    };
    const parts = DWARVES.map(doorOf);
    expect(new Set(parts).size, 'one door a dwarf').toBe(12);
    const open = (part: string, t: number) => (kitAt(scene.kit, t).get(part) ?? 0) >= 0.99;
    for (const id of DWARVES) {
      const part = doorOf(id);
      const inside = (t: number) => Math.abs(at(id, t).z + 3.4) > 0.9 && at(id, t).x > 0.3 && !at(id, t).moving;
      const arrives = first((t) => t >= passage('cells') && inside(t));
      const shut = first((t) => t >= passage('cells') && !open(part, t));
      expect(shut, `${id}: ${part} is shut once he is in`).toBeGreaterThanOrEqual(arrives - 0.002);
      expect(shut - arrives, `${id}: and soon`).toBeLessThan(0.03);
      for (const t of between(0, shut - 0.0005)) expect(open(part, t), `${part} stands open at ${t}`).toBe(true);
      for (const t of between(shut, 1)) expect(open(part, t), `${part} stays shut at ${t}`).toBe(false);
    }
    // so every door is shut at the end, and Thorin's all along (it has no key)
    for (const part of parts) expect(open(part, 1), part).toBe(false);
    expect(scene.kit?.some((k) => k.part === 'sink-door-thorin')).toBe(false);
    // and it is shut before the story comes to Thorin's door
    expect(Math.max(...parts.map((part) => first((t) => t >= passage('cells') && !open(part, t))))).toBeLessThan(passage('hope'));
  });

  it('wander: Bilbo goes down to the cellar, the lid lifted first, and takes his food at the butler’s table', () => {
    const down = when('bilbo', passage('wander') - 0.05, (p) => inCellar(p));
    expect(down).toBeGreaterThan(passage('wander') - 0.02);
    expect(first((t) => (revealAt(scene.reveal, t).cellar ?? 0) >= 0.9)).toBeLessThan(down);
    expect(revealAt(scene.reveal, passage('cells') + 0.02).cellar ?? 0).toBe(0);
    const table = { x: -0.9, z: 1.85 };
    const stands = first((t) => t > down && !at('bilbo', t).moving && apart(at('bilbo', t), table) < 1);
    expect(stands).toBeLessThan(passage('hope') - 0.03);
    // the stolen crust is thought of after he has taken it
    const crust = first((t) => /stolen crust/.test(at('bilbo', t).thought?.en ?? ''));
    expect(crust).toBeGreaterThan(stands);
    expect(crust).toBeLessThan(passage('hope'));
  });

  it('hope: he comes along the passage to Thorin’s door; Thorin answers when he is at it, and his thought follows', () => {
    const arrives = first((t) => t > passage('wander') && inPassage(at('bilbo', t)) && apart(at('bilbo', t), { x: 4.55, z: -3.4 }) < 0.05);
    expect(arrives).toBeGreaterThan(passage('hope'));
    expect(arrives).toBeLessThan(passage('hope') + 0.12);
    expect(apart(at('bilbo', 1), at('thorin', 1))).toBeLessThan(1.3); // Thorin stands close on the other side of the door
    const talks = first((t) => t >= arrives && at('thorin', t).action === 'talk');
    const thought = first((t) => /The burglar!/.test(at('thorin', t).thought?.en ?? ''));
    expect(talks).toBeGreaterThanOrEqual(arrives);
    expect(thought).toBeGreaterThan(talks);
    expect(thought).toBeGreaterThan(first((t) => /it is only me/.test(at('bilbo', t).thought?.en ?? '')));
  });
});

const modelOf = (id: string) => track(id).model;

describe('Bilbo wears the Ring (#251)', () => {
  it('is unseen from the first moment to the last, not hidden', () => {
    for (const t of between(0.02, 1)) expect(unseenAt(track('bilbo'), t, scene.durationSeconds), `unseen at ${t}`).toBeGreaterThan(0.98);
    expect(track('bilbo').keyframes.some((k) => k.action === 'hide')).toBe(false);
    expect(modelOf('bilbo')).toMatch(/bilbo-travel\.glb$/);
    for (const id of [...DWARVES, 'thorin', 'thranduil']) for (const t of [0, 0.5, 1]) expect(unseenAt(track(id), t, scene.durationSeconds), id).toBe(0);
  });
});

describe('the guards', () => {
  it('are two files of wood-elves, two abreast, in the Elvenking’s colours: an escort and the king’s own', () => {
    expect(scene.armies).toHaveLength(2);
    for (const a of scene.armies!) {
      expect(a.faction).toBe('elves-of-mirkwood');
      expect(a.abreast).toBe(2);
    }
    expect(scene.sides).toBeUndefined();
  });

  // Every guard figure's place, as the site draws it: the instanced bodies of each army, read back.
  const kit = (async () => {
    const bytes = fs.readFileSync(path.join(root, 'assets/kits/elvenking-halls/elvenkings-halls.glb'));
    const tile = (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene;
    tile.updateMatrixWorld(true);
    return tile;
  })();

  it('walk no wall, parapet, jamb or pillar through, and stand clear of every dwarf and of Bilbo', async () => {
    const tile = await kit;
    const solid: THREE.Object3D[] = [];
    tile.children.forEach((o) => { if (!o.name.startsWith('cover-') && o.name !== 'walk' && o.name !== 'terrain' && !o.name.startsWith('door') && !o.name.startsWith('sink-')) solid.push(o); });
    const factions = new Map(built.index.factions.map((f) => [f.id, f]));
    const seed = [...scene.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 97;
    const made = createArmies(scene.armies!, factions, new THREE.Group(), seed, { banners: false });
    const heads = made.group.children.filter((m): m is THREE.InstancedMesh => (m as THREE.InstancedMesh).isInstancedMesh).filter((_, i) => i % 3 === 1);
    expect(heads.length).toBeGreaterThan(0);
    const ray = new THREE.Raycaster();
    const m4 = new THREE.Matrix4(), p = new THREE.Vector3();
    const dirs = [0, 1, 2, 3, 4, 5].map((k) => new THREE.Vector3(Math.cos((k * Math.PI) / 3), 0, Math.sin((k * Math.PI) / 3)));
    const REACH = 0.16, CLEAR = 0.5;
    let drawn = 0, touching = 0;
    const examples: string[] = [];
    const cast = new Set<string>();    // a file standing still is cast once, not at every sample
    for (const t of Array.from({ length: 2001 }, (_, i) => i / 2000)) {
      made.update(t, 0);
      const people = scene.tracks.map((tr) => ({ id: tr.characterId, q: samplePose(tr, t) })).filter(({ q }) => onTile(q));
      for (const mesh of heads) {
        for (let k = 0; k < mesh.count; k++) {
          mesh.getMatrixAt(k, m4);
          p.setFromMatrixPosition(m4);
          if (!onTile({ x: p.x, z: p.z }) || m4.elements[0] === 0) continue;
          drawn++;
          for (const { id, q } of people) expect(apart(q, p), `${id} and a guard at ${t.toFixed(3)}`).toBeGreaterThan(CLEAR - 0.1);
          const key = `${Math.round(p.x * 100)},${Math.round(p.z * 100)}`;
          if (cast.has(key)) continue;
          cast.add(key);
          const floor = groundHeight(tile, p.x, p.z);
          // rock: the ground climbs at the sides (the hall walls, the cells backs are terrain; the dais is 0.3, a step)
          const rises = dirs.some((d) => groundHeight(tile, p.x + d.x * REACH, p.z + d.z * REACH) - floor > 0.35);
          const hits = dirs.some((d) => { ray.set(new THREE.Vector3(p.x, floor + 0.45, p.z), d); ray.far = REACH; return ray.intersectObjects(solid, true).length > 0; });
          if (rises || hits) { touching++; if (examples.length < 5) examples.push(`t=${t.toFixed(3)} (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`); }
        }
      }
    }
    expect(drawn, 'guards are drawn on the tile').toBeGreaterThan(1000);
    expect(examples, `${touching} guard figures touch the kit`).toEqual([]);
  });
});

// The hall's pillars stand on square plinths 0.62 wide (scripts/models/blender/elvenking.py,
// PILLARS): low enough that no test of walls or of figures at rest asks about them (#311: Glóin and
// Bifur walked into one on the way to their cells).
describe('nobody walks into a pillar', () => {
  const PLINTHS = [-5.5, -1.9].flatMap((x) => [-4.1, -2.5, -0.9].map((z) => [x, z] as const));
  it.each(scene.tracks.map((tr) => tr.characterId))('%s keeps off the plinths as they walk', (id) => {
    const track = scene.tracks.find((tr) => tr.characterId === id)!;
    const hits: string[] = [];
    for (let i = 0; i <= 4000; i++) {
      const p = samplePose(track, i / 4000);
      if (!p.moving || !onTile(p)) continue;
      for (const [x, z] of PLINTHS) {
        const d = Math.hypot(p.x - x, p.z - z);
        if (d < 0.5) hits.push(`${(i / 4000).toFixed(3)} (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) ${d.toFixed(2)} from (${x}, ${z})`);
      }
    }
    expect(hits.slice(0, 3).join('; '), `${id} into a pillar`).toBe('');
  });
});

describe('what is seen', () => {
  // Who each passage names, a moment into it (once the first word is lit).
  const NAMED: Record<string, { t: number; ids: string[] }> = {
    thorin: { t: 0.02, ids: [...DWARVES, 'bilbo'] },
    gates: { t: passage('gates') + 0.03, ids: DWARVES.slice(0, 3) },
    king: { t: passage('king') + 0.05, ids: [...DWARVES, 'thranduil'] },
    cells: { t: passage('cells') + 0.04, ids: ['thranduil', 'dwalin'] },
    wander: { t: passage('wander') + 0.07, ids: ['bilbo'] },
    hope: { t: passage('hope') + 0.12, ids: ['bilbo', 'thorin'] },
  };

  it.each(Object.keys(NAMED))('%s: whoever it names is in the shot, and whole on a phone', (id) => {
    const { t, ids } = NAMED[id];
    expectInFrame(scene, t, ids);
    expectOnPhone(scene, t, ids);
  });

  // From the king to the cells (#463): the shot crossed three units and grew by half in 0.7 s.
  it('moves calmly from the king to the cells, on every clock the site has: under 2 tile units a second', () => {
    // The site's own clocks: muted, and each take stretched passage by passage (`EventClock`).
    const audio = path.join(root, 'content/events/third-age/2941-08-3-prisoners-of-the-elvenking/audio');
    const takes = (['en', 'es'] as const).map((lang) => {
      const take = YAML.parse(fs.readFileSync(path.join(audio, `${lang}.yaml`), 'utf8')) as { duration: number; starts: Record<string, number> };
      const starts = scene.narration.map((n) => take.starts[n.id!]!);
      return [lang, new EventClock({ ...scene, audioFiles: { [lang]: { ...scene.audioFiles[lang]!, duration: take.duration, starts } } }, lang)] as const;
    });
    for (const [clock, timed] of [['audio off', new EventClock(scene, null)] as const, ...takes]) {
      for (let s = timed.secondsAt(0.5); s < timed.secondsAt(0.66); s += 0.1) {
        const t = timed.tAt(s);
        const a = framingAt(scene.camera, t)!, b = framingAt(scene.camera, timed.tAt(s + 0.1))!;
        const speed = Math.max(Math.hypot(b.x - a.x, b.z - a.z), Math.abs(b.width - a.width), Math.abs(b.portrait! - a.portrait!)) / 0.1;
        expect(speed, `${clock} at t = ${t.toFixed(3)}`).toBeLessThan(2);
      }
    }
  });

  it('Bilbo is in the shot as he slips in at the doors', () => {
    const door = when('bilbo', 0, (p) => p.z < -0.3);
    expectInFrame(scene, door, ['bilbo']);
    expectOnPhone(scene, door, ['bilbo']);
  });

  it('at the end Bilbo and Thorin are in the shot at the door', () => {
    expectInFrame(scene, 1, ['bilbo', 'thorin']);
    expectOnPhone(scene, 1, ['bilbo', 'thorin']);
  });

  it('every captive is in the shot while he is taken to his cell, on a monitor', () => {
    for (const t of between(passage('cells') + 0.02, passage('wander'))) {
      const moving = DWARVES.filter((id) => at(id, t).moving && onTile(at(id, t)));
      if (moving.length) expectInFrame(scene, t, moving);
    }
  });
});

describe('read muted, and nobody in anybody', () => {
  it('every passage can be read on the staging duration', () => expectReadable(scene));
  it('has nobody standing in anybody', () => expectNoCrowding(scene));
  it('names the characters the event lists, and each is staged', () => {
    for (const id of ['thranduil', 'bilbo', ...CAPTIVES]) expect(track(id), id).toBeDefined();
    expect(endOf('hope')).toBe(1);
    expect(lastWhere('thorin', () => true)).toBe(1);
  });
});
