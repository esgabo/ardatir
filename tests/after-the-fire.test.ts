// "After the Fire" (#300), read as the site reads it (The Hobbit ch. 14): the town is in ruins from
// the first moment, as the death of Smaug left it; at dawn the homeless huddle round the fires on
// the western shore with Bard among them and the Master apart; they crowd round Bard to make him
// king; the Master comes among them and turns their anger on the dwarves; Bard looks north to the
// Mountain; the Elvenking and his host come in from the west and meet Bard; shelters go up, and
// both hosts set out north, leaving the Master and the others. Also: nobody walks into the kit, on
// the water or through another, nobody walks on the spot, the hosts stand as tall as the people,
// no flame sits on a head, the shot holds who the words name on a monitor and on a phone, and the
// camp itself stays on the tile. Pure samplers on the real staging and the packed kit.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import YAML from 'yaml';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { Army, EventDetail } from '../src/data/types.ts';
import { EventClock } from '../src/eventClock.ts';
import { armyHeadings, createArmies, sampleArmy } from '../src/scene/armies.ts';
import { groundHeight } from '../src/scene/diorama.ts';
import { framingAt, inFrame, onScreen, PHONE_ASPECT, PHONE_CHROME } from '../src/scene/framing.ts';
import { gradeFor, graded } from '../src/scene/grade.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { lightAt, type Light } from '../src/scene/lighting.ts';
import { parseModel } from '../src/scene/models.ts';
import { QUALITY } from '../src/scene/quality.ts';
import { loadSet } from '../src/scene/sets.ts';
import { FIGURE_HEIGHT } from '../src/scene/seats.ts';
import { headingAt, onTile, poseHeight, samplePose } from '../src/timeline.ts';
import { loadCharacter, posedBy } from './helpers/model.ts';
import { expectInFrame, expectNoCrowding, expectNoMarkingTime, expectOnPhone, expectReadable } from './helpers/scene.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));
vi.mock('../src/scene/models', async (original) => {
  const real = await original<typeof import('../src/scene/models')>();
  return {
    ...real,
    loadModel: () => {
      const b = fs.readFileSync(path.join(import.meta.dirname, '../assets/kits/lake-town/lake-town.glb'));
      return real.parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
    },
  };
});

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'after-the-fire') as EventDetail;
const death = built.details.find((d) => d.id === 'death-of-smaug') as EventDetail;
const scaleOf = (id: string) => built.index.characters.find((c) => c.id === id)!.scale ?? 1;

const SECONDS = scene.durationSeconds;
const sec = (s: number) => s / SECONDS;
const SAMPLES = Array.from({ length: 2001 }, (_, i) => i / 2000);
const COARSE = SAMPLES.filter((_, i) => i % 4 === 0);
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const end = (id: string) => scene.narration[scene.narration.findIndex((n) => n.id === id) + 1]?.t ?? 1;
const first = (is: (t: number) => boolean, from = 0) => SAMPLES.find((t) => t >= from && is(t)) ?? NaN;
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

const track = (id: string) => scene.tracks.find((t) => t.characterId === id)!;
const at = (id: string, t: number) => samplePose(track(id), t);
const heading = (id: string, t: number) => headingAt(track(id), t, SECONDS);
const where = (who: string, t: number, p: { x: number; z: number }) => `${who} at t = ${t.toFixed(4)} (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`;

/** The townsfolk are one figure each; the hosts are the files that march. */
const town = () => scene.armies!.filter((a) => a.size === 'one');
const hosts = () => scene.armies!.filter((a) => a.size !== 'one');
const headings = new Map<Army, ReturnType<typeof armyHeadings>>();
const crowd = (a: Army, t: number) => {
  if (!headings.has(a)) headings.set(a, armyHeadings(a));
  return sampleArmy(a, t, headings.get(a)!);
};
const townAt = (t: number) => town().map((a) => crowd(a, t));
const near = (t: number, of: { x: number; z: number }, r: number) => townAt(t).filter((p) => apart(p, of) < r).length;

// The camp's two fires (scripts/models/blender/lake_town.py, `CAMP_FIRES`).
const FIRES = [{ x: -4.75, z: 1.7 }, { x: -4.75, z: 4.1 }];
const SHELTERS = [{ x: -4.2, z: -2.75 }, { x: -4.2, z: -4.55 }];

let tile: THREE.Group;
interface Face { of: string; part?: string; triangle: THREE.Triangle; box: THREE.Box3 }
let faces: Face[] = [];
/** The grass and leaves: walked through, so not among `faces`, but seen behind a head. */
let greenery: Face[] = [];

/** The part of the kit a mesh belongs to, if it is one of the camp's. */
const partOf = (o: THREE.Object3D | null): string | undefined =>
  !o ? undefined : /^(sink-camp|sink-shelters|burn-camp)$/.test(o.name) ? o.name : partOf(o.parent);

beforeAll(async () => {
  const bytes = fs.readFileSync(path.join(root, 'assets/kits/lake-town/lake-town.glb'));
  tile = new THREE.Group();
  tile.add((await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene);
  tile.updateMatrixWorld(true);
  // Left out: what is under from first to last. The shelters are down until the march and then stand.
  const downAll = new Set([...kitAt(scene.kit, 0.5)].filter(([p, a]) => p.startsWith('sink-') && a >= 0.99 && (kitAt(scene.kit, 1).get(p) ?? 0) >= 0.99).map(([p]) => p));
  const gather = (o: THREE.Object3D) => {
    if (/^(terrain|walk|cover-|fx-)/.test(o.name) || downAll.has(o.name)) return;
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      const of = (mesh.material as THREE.Material).name;
      const green = /^(leaf|flower|bracken|clover|moss)/.test(of);
      {
        const position = mesh.geometry.getAttribute('position'), index = mesh.geometry.index;
        const n = (index ? index.count : position.count) / 3;
        for (let i = 0; i < n; i++) {
          const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(3 * i + k) : 3 * i + k).applyMatrix4(mesh.matrixWorld));
          (green ? greenery : faces).push({ of: of || mesh.name, part: partOf(mesh), triangle: new THREE.Triangle(a, b, c), box: new THREE.Box3().setFromPoints([a, b, c]) });
        }
      }
    }
    o.children.forEach(gather);
  };
  gather(tile);
});

/** The first face of the kit that stands at `t` inside a box half `half` wide, from `low` to `high` above `feet`. */
function crossing(t: number, x: number, z: number, feet: number, half: number, low: number, high: number): Face | undefined {
  const box = new THREE.Box3(new THREE.Vector3(x - half, feet + low, z - half), new THREE.Vector3(x + half, feet + high, z + half));
  const shelters = (kitAt(scene.kit, t).get('sink-shelters') ?? 0) < 0.99;
  return faces.find((f) => (f.part !== 'sink-shelters' || shelters) && box.intersectsBox(f.box) && box.intersectsTriangle(f.triangle));
}
const ground = (x: number, z: number) => groundHeight(tile, x, z);
// The stage draws a figure up to 7.2 from the middle and the tile ends at 7: a walk over the edge, on
// the way in or out, has no ground under it for a moment (#382), which is not the staging's to fix.
const onSlab = (p: { x: number; z: number }) => Math.abs(p.x) < 6.95 && Math.abs(p.z) < 6.95;
const height = (id: string) => FIGURE_HEIGHT * scaleOf(id);

/** Where every figure of every army stands at t, as the stage draws them: its size, its crown and the middle of its head. */
let armiesMade: ReturnType<typeof createArmies> | undefined;
interface Drawn { army: number; k: number; x: number; z: number; radius: number; top: number; head: THREE.Vector3; headR: number; bodyR: number }
function crowdsAt(t: number): Drawn[] {
  const seed = [...scene.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 97;
  const factions = new Map(built.index.factions.map((f) => [f.id, f]));
  armiesMade ??= createArmies(scene.armies!, factions, tile, seed, { banners: false });
  armiesMade.update(t, 0);
  const out: Drawn[] = [];
  const meshes = armiesMade.group.children as THREE.InstancedMesh[];
  let m = 0;
  const matrix = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3();
  scene.armies!.forEach((a, n) => {
    const body = meshes[m], face = meshes[m + 1];
    m += a.unarmed ? 2 : 3;
    for (const mesh of [body, face]) if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    // The spear is not the man: how tall they stand is the body and the head.
    const tall = Math.max(body.geometry.boundingBox!.max.y, face.geometry.boundingBox!.max.y);
    for (let k = 0; k < body.count; k++) {
      body.getMatrixAt(k, matrix);
      matrix.decompose(p, new THREE.Quaternion(), s);
      if (s.x <= 0) continue;
      const head = face.geometry.boundingBox!.getCenter(new THREE.Vector3()).applyMatrix4(matrix);
      const radius = 0.09 * (a.unarmed ? 1.82 : 1.1) * s.x;
      // A guest's hood is wider than the face in it, and a cloak's hem than the shoulders.
      out.push({ army: n, k, x: p.x, z: p.z, radius, top: tall * s.y, head, headR: (a.unarmed ? 0.105 : 0.1) * s.x, bodyR: a.unarmed ? radius * 0.85 : radius });
    }
  });
  return out;
}

describe('the ruin, as the death of Smaug left it', () => {
  it('has under the lake all that had gone under there, and more: every quarter, the bridge, the lanterns, the town’s stores', () => {
    // The camp is the one thing put there after the fire.
    const gone = [...kitAt(death.kit, 1)].filter(([p, a]) => p.startsWith('sink-') && a >= 0.99 && !/camp|shelters/.test(p)).map(([p]) => p);
    expect(gone).toEqual(expect.arrayContaining(['sink-n', 'sink-ne', 'sink-e', 'sink-w', 'sink-hall', 'sink-bridge-planks', 'sink-stores']));
    for (const t of SAMPLES) {
      for (const part of [...gone, 'sink-nw', 'sink-lanterns']) expect(kitAt(scene.kit, t).get(part), `${part} at ${t}`).toBe(1);
      for (const q of ['nw', 'n', 'ne', 'w', 'e', 'hall', 'hearth']) expect(kitAt(scene.kit, t).get(`burn-${q}`) ?? 0, `burn-${q} at ${t}`).toBe(0);
    }
  });

  it('still steams off the water at dawn, and no longer once the people turn to talk', () => {
    expect(kitAt(scene.kit, 0).get('burn-steam')).toBeGreaterThan(0);
    expect(kitAt(scene.kit, passage('king')).get('burn-steam')).toBe(0);
  });

  it('starts at dawn, turns to morning and then day, and the faces are never lost', () => {
    const lum = (c: string) => {
      const n = parseInt(c.slice(1), 16);
      const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const onFigure = (l: Light) => l.hemiIntensity * lum(l.sky) + l.fillIntensity * lum(l.fill) + 0.5 * l.sunIntensity * lum(l.sun);
    for (const t of SAMPLES) expect(onFigure(graded(lightAt(scene.light, t), gradeFor(scene.place))), `t ${t}`).toBeGreaterThan(0.69);
    expect(lightAt(scene.light, 0).hearth).toBeGreaterThan(0.3);
    expect(lightAt(scene.light, passage('treasure')).hearth).toBeLessThan(0.05);
  });

  it('has the camp’s fires and their light on one of them, the camp and its shelters never off the tile', async () => {
    const set = await loadSet('lake-town.glb', QUALITY.high);
    set.object.updateMatrixWorld(true);
    const at = (name: string) => set.object.getObjectByName(name)!;
    const mark = at('fx-fire-camp').getWorldPosition(new THREE.Vector3());
    expect(Math.min(...FIRES.map((f) => Math.hypot(mark.x - f.x, mark.z - f.z)))).toBeLessThan(0.2);
    // Sinking leans a part about its foot: however far the shelters have gone, none of it shows past the tile's cut side.
    for (const amount of [0, 0.25, 0.5, 0.75, 1]) {
      set.update(graded(lightAt(scene.light, 0.86), gradeFor(scene.place)), 0, [], {}, new Map([['sink-shelters', amount], ['sink-camp', 0]]));
      set.object.updateMatrixWorld(true);
      for (const part of ['sink-shelters', 'sink-camp']) {
        const box = new THREE.Box3().setFromObject(at(part), true);
        for (const v of [box.min.x, box.max.x, box.min.z, box.max.z]) expect(Math.abs(v), `${part} at ${amount}`).toBeLessThan(6.95);
      }
    }
  });
});

// The takes are stale (the treasure is reworded), but the new ones will be near them.
function takeClocks(): EventClock[] {
  return (['en', 'es'] as const).map((lang) => {
    const file = path.join(root, 'content/events/third-age/2941-11-4-after-the-fire/audio', `${lang}.yaml`);
    const take = YAML.parse(fs.readFileSync(file, 'utf8')) as { duration: number; starts: Record<string, number> };
    return new EventClock({ ...scene, audioFiles: { [lang]: { src: '', starts: scene.narration.map((n) => take.starts[n.id]!), duration: take.duration } } }, lang);
  });
}

describe('the order of the scene', () => {
  it('shore: the homeless huddle round the two fires, Bard among them, the Master apart', () => {
    const t = passage('shore') + sec(1);
    expect(town().length).toBeGreaterThanOrEqual(9);
    for (const a of town()) expect([a.faction, a.unarmed]).toEqual(['men-of-lake-town', true]);
    for (const [i, p] of townAt(t).entries()) expect(Math.min(...FIRES.map((f) => apart(p, f))), `townsperson ${i} by a fire`).toBeLessThan(1.5);
    expect(near(t, at('bard', t), 1.6), 'the people about Bard').toBeGreaterThanOrEqual(3);
    for (const id of ['bard']) expect(apart(at('the-master', t), at(id, t))).toBeGreaterThan(1.8);
    expect(near(t, at('the-master', t), 1.2), 'the Master stands alone').toBe(0);
    for (const h of hosts()) expect(onTile(crowd(h, t)), 'no host yet').toBe(false);
  });

  it('king: the people crowd in on Bard, and only then does Bard say what Bard would rather do', () => {
    const before = passage('shore') + sec(1), after = end('king') - sec(0.5);
    const mean = (t: number) => townAt(t).reduce((s, p) => s + apart(p, at('bard', t)), 0) / town().length;
    expect(mean(after)).toBeLessThan(mean(before) - 0.4);
    expect(near(after, at('bard', after), 1.6)).toBeGreaterThanOrEqual(6);
    const moved = first((t) => townAt(t).some((p) => p.moving), passage('king'));
    const thought = first((t) => /roof/.test(at('bard', t).thought?.en ?? ''));
    expect(moved).toBeLessThan(passage('king') + sec(1.5));
    expect(thought).toBeGreaterThan(moved + sec(1.5));
    expect(thought).toBeLessThan(end('king'));
  });

  it('master: the Master comes in among them and talks, their faces turn to the Master, and Bard stays with them', () => {
    const talks = first((t) => at('the-master', t).action === 'talk', passage('master'));
    expect(talks).toBeLessThan(passage('master') + sec(5));
    expect(near(talks, at('the-master', talks), 1.9), 'among the people').toBeGreaterThanOrEqual(5);
    const t = end('master') - sec(1);
    const facing = townAt(t).filter((p) => {
      const m = at('the-master', t), d = Math.atan2(m.x - p.x, m.z - p.z);
      return Math.abs(Math.atan2(Math.sin(p.heading - d), Math.cos(p.heading - d))) < 1.3;
    }).length;
    expect(facing, 'turned to the Master').toBeGreaterThanOrEqual(5);
    expect(near(t, at('bard', t), 2.4), 'Bard stays among the people').toBeGreaterThanOrEqual(4);
    expect(at('the-master', first((s) => /dwarves/.test(at('the-master', s).thought?.en ?? ''))).action).toBe('talk');
  });

  it('treasure: Bard turns north to the Mountain and thinks of its gold', () => {
    const t = passage('treasure') + sec(5);
    expect(Math.cos(heading('bard', t)), 'north is -z').toBeLessThan(-0.7);
    expect(at('bard', t).thought?.en).toMatch(/gold/i);
    expect(first((s) => /gold/i.test(at('bard', s).thought?.en ?? ''))).toBeGreaterThanOrEqual(passage('treasure'));
  });

  it('elves: the Elvenking and the host come in from the west, and Bard goes to meet them', () => {
    const elves = hosts().filter((a) => a.faction === 'elves-of-mirkwood');
    expect(elves.length).toBeGreaterThanOrEqual(1);
    const early = passage('elves') - sec(3);
    expect(onTile(at('thranduil', early))).toBe(false);
    for (const h of elves) expect(onTile(crowd(h, early))).toBe(false);
    const comes = first((t) => onTile(at('thranduil', t)));
    expect(comes).toBeLessThanOrEqual(passage('elves'));
    expect(at('thranduil', comes).x, 'from the western edge').toBeLessThan(-6.5);
    for (const h of elves) {
      const on = first((t) => onTile(crowd(h, t)));
      expect(on).toBeLessThan(end('elves'));
      expect(crowd(h, on).x).toBeLessThan(-6.5);
    }
    const meets = first((t) => at('thranduil', t).action === 'talk' && apart(at('thranduil', t), at('bard', t)) < 1.4, passage('elves'));
    expect(meets).toBeLessThan(end('elves') - sec(2));
    expect(first((s) => /in time/.test(at('bard', s).thought?.en ?? '')), 'thanks after they have come').toBeGreaterThanOrEqual(meets);
  });

  it('march: the shelters go up with hands by them, then both hosts set out north and the others stay', () => {
    const march = passage('march');
    expect(kitAt(scene.kit, march).get('sink-shelters')).toBe(1);
    const up = first((t) => kitAt(scene.kit, t).get('sink-shelters') === 0, march);
    expect(up).toBeLessThan(march + sec(9));
    for (const t of SAMPLES.filter((t) => t >= up)) expect(kitAt(scene.kit, t).get('sink-shelters')).toBe(0);
    const rising = march + sec(3);
    const hands = crowdsAt(rising);
    for (const s of SHELTERS) expect(Math.min(...hands.map((p) => apart(p, s))), `someone by the shelter at ${s.x}, ${s.z}`).toBeLessThan(2.2);
    expect(new Set(hosts().map((h) => h.faction))).toEqual(new Set(['elves-of-mirkwood', 'men-of-lake-town']));
    for (const h of hosts()) {
      const from = crowd(h, up), to = crowd(h, 1);
      expect(to.z, `${h.faction} goes north`).toBeLessThan(from.z - 2.5);
    }
    for (const id of ['thranduil', 'bard']) expect(at(id, 1).z, id).toBeLessThan(at(id, up).z - 2.5);
    for (const a of town()) expect(onTile(crowd(a, 1))).toBe(true);
    expect(onTile(at('the-master', 1))).toBe(true);
    expect(apart(at('the-master', 1), at('the-master', march))).toBeLessThan(1);
  });

  it('the armies keep a walking pace, on the muted clock and on each take, and nobody shuffles', () => {
    const METRES = 1.05 / 0.82;
    const takes = takeClocks();
    const wrong: string[] = [];
    scene.armies!.forEach((a, n) => a.keyframes.slice(1).forEach((k, i) => {
      const from = a.keyframes[i]!;
      const far = apart(k, from);
      if (!far || !(onTile(k) || onTile(from))) return;
      if (far < 0.5) wrong.push(`army ${n} to t = ${k.t}: a shuffle of ${far.toFixed(2)}`);
      // Passage by passage: a take's clock changes pace at each one.
      const cuts = [from.t, ...scene.narration.map((p) => p.t).filter((t) => t > from.t && t < k.t), k.t];
      for (const [c, clock] of [new EventClock(scene, null), ...takes].entries()) {
        cuts.slice(1).forEach((to, j) => {
          const speed = (far * METRES * ((to - cuts[j]!) / (k.t - from.t))) / (clock.secondsAt(to) - clock.secondsAt(cuts[j]!));
          if (!(speed >= 1 && speed <= 1.6)) wrong.push(`army ${n} to t = ${k.t} (${['muted', 'en', 'es'][c]}): ${speed.toFixed(2)} m/s`);
        });
      }
    }));
    expect(wrong.join('\n')).toBe('');
  });

  // The block's centre keeps the pace above; a figure at the end of a file swings further as the file
  // wheels (#312: the outermost elf at 3.9 m/s as the block turned north-east).
  it('no figure of a host is flung about as its file wheels: every one of them walks', () => {
    const METRES = 1.05 / 0.82;
    const clocks = [new EventClock(scene, null), ...takeClocks()];
    const worst = new Map<string, number>();
    let before = new Map<string, Drawn>();
    let was = 0;
    for (const t of SAMPLES) {
      const now = new Map(crowdsAt(t).filter((f) => scene.armies![f.army]!.size !== 'one').map((f) => [`army ${f.army} figure ${f.k}`, f]));
      for (const [who, f] of now) {
        const g = before.get(who);
        if (!g) continue;
        for (const clock of clocks) {
          const speed = (apart(f, g) * METRES) / (clock.secondsAt(t) - clock.secondsAt(was));
          if (speed > (worst.get(who) ?? 2.4)) worst.set(who, speed);
        }
      }
      before = now;
      was = t;
    }
    expect([...worst].map(([who, v]) => `${who}: ${v.toFixed(2)} m/s`).join('\n')).toBe('');
  });

  it('nobody marches on the spot: a figure that has arrived is idle, not held on a frame of the walk', () => expectNoMarkingTime(scene));
});

describe('where they stand', () => {
  it('nobody on foot is on the water', () => {
    const wrong = new Set<string>();
    for (const t of COARSE) {
      for (const tr of scene.tracks) {
        const p = samplePose(tr, t);
        if (onSlab(p) && !(ground(p.x, p.z) > 0.05)) wrong.add(where(tr.characterId, t, p));
      }
      for (const f of crowdsAt(t)) if (onSlab(f) && !(ground(f.x, f.z) > 0.05)) wrong.add(where(`army ${f.army}`, t, f));
    }
    expect([...wrong].slice(0, 10).join('\n')).toBe('');
  });

  it('nobody walks into the guard-house, a tent, a fire, a boat, a tree or the ruin', () => {
    const wrong = new Map<string, string>();
    for (const t of COARSE) {
      for (const tr of scene.tracks) {
        const p = samplePose(tr, t);
        if (!onSlab(p)) continue;
        const found = crossing(t, p.x, p.z, poseHeight(p, ground), 0.16, 0.1, 0.6 * height(tr.characterId));
        if (found) wrong.set(`${tr.characterId} ${found.of}`, `${where(tr.characterId, t, p)} is in ${found.of} ${JSON.stringify(found.box)}`);
      }
      for (const f of crowdsAt(t).filter(onSlab)) {
        const found = crossing(t, f.x, f.z, ground(f.x, f.z), f.radius * 0.7, 0.1, 0.5);
        if (found) wrong.set(`army ${f.army} ${found.of}`, `${where(`army ${f.army}`, t, f)} is in ${found.of}`);
      }
    }
    expect([...wrong.values()].join('\n')).toBe('');
  });

  it('the hosts stand as tall as the people they march among: nobody is a child beside a townsman', () => {
    const towns = new Set<number>(), hostOf = new Map<number, number>();
    for (const t of COARSE) {
      for (const f of crowdsAt(t)) {
        if (scene.armies![f.army]!.size === 'one') towns.add(f.top);
        else hostOf.set(f.army, f.top);
      }
    }
    expect(hostOf.size).toBe(hosts().length);
    for (const [army, top] of hostOf) {
      const who = `${scene.armies![army]!.faction} stand ${top.toFixed(2)}`;
      expect(top, who).toBeGreaterThan(0.92 * Math.min(...towns));
      expect(top, `${who}, over the king`).toBeLessThan(height('thranduil') * 1.02);
    }
  });

  it('no flame or lit window sits on a head, and no flame is hidden behind somebody who stands', () => {
    // The camera looks along (-1, -1, -1): across the screen, up the screen, and how near.
    const across = (p: THREE.Vector3) => (p.x - p.z) / Math.SQRT2;
    const up = (p: THREE.Vector3) => (2 * p.y - p.x - p.z) / Math.sqrt(6);
    const towards = (p: THREE.Vector3) => p.x + p.y + p.z;
    // Each fire's flames (lake_town.py, `camp`): three cones 0.18 wide, from 0.06 to 0.42 over the ground.
    const flames = () => FIRES.map((f) => {
      const foot = new THREE.Vector3(f.x, ground(f.x, f.z) + 0.06, f.z);
      const tip = foot.clone().setY(foot.y + 0.36);
      return { at: foot, left: across(foot) - 0.2, right: across(foot) + 0.2, low: up(foot) - 0.05, high: up(tip) };
    });
    const boxes = flames();
    // The guard-house's lit window is as orange as a flame: peeping over a hood, it reads as one.
    const lit = new THREE.Box3();
    for (const f of faces) if (f.of.startsWith('glow-window') && Math.hypot(f.box.min.x + 4.2, f.box.min.z + 1) < 1.5) lit.union(f.box);
    expect(lit.isEmpty(), 'the guard-house has its window').toBe(false);
    const corners = [lit.min.x, lit.max.x].flatMap((x) => [lit.min.y, lit.max.y].flatMap((y) => [lit.min.z, lit.max.z].map((z) => new THREE.Vector3(x, y, z))));
    const span = (of: (p: THREE.Vector3) => number) => [Math.min(...corners.map(of)), Math.max(...corners.map(of))] as const;
    const window = { at: lit.getCenter(new THREE.Vector3()), left: span(across)[0], right: span(across)[1], low: span(up)[0], high: span(up)[1] };
    const touches = (f: (typeof boxes)[number], p: THREE.Vector3, r: number) =>
      Math.hypot(Math.max(f.left - across(p), 0, across(p) - f.right), Math.max(f.low - up(p), 0, up(p) - f.high)) < r;
    const wrong = new Map<string, string>();
    // Wherever somebody stands; one who passes a fire on the way is past it in a moment.
    for (const t of COARSE) {
      const figures = [
        ...crowdsAt(t).filter((f) => !crowd(scene.armies![f.army]!, t).moving).map((f) => ({ who: `army ${f.army}`, x: f.x, z: f.z, head: f.head, headR: f.headR, bodyR: f.bodyR })),
        ...scene.tracks.map((tr) => ({ tr, p: samplePose(tr, t) })).filter((x) => onTile(x.p) && !x.p.moving).map(({ tr, p }) => ({
          who: tr.characterId, x: p.x, z: p.z, head: new THREE.Vector3(p.x, ground(p.x, p.z) + 0.9 * height(tr.characterId), p.z), headR: 0.15, bodyR: 0.24,
        })),
      ];
      for (const g of figures.filter(onSlab)) {
        boxes.forEach((f, n) => {
          let over = touches(f, g.head, g.headR);
          // Who is between the camera and the fire hides it with the whole of them.
          if (!over && towards(g.head) > towards(f.at)) {
            const floor = ground(g.x, g.z);
            over = [0.2, 0.4, 0.6, 0.8, 1].some((k) => touches(f, new THREE.Vector3(g.x, floor + k * (g.head.y - floor), g.z), g.bodyR));
          }
          if (over && !wrong.has(`${g.who} ${n}`)) wrong.set(`${g.who} ${n}`, `${g.who} and fire ${n} from t = ${t.toFixed(3)} (${g.x.toFixed(2)}, ${g.z.toFixed(2)})`);
        });
        // Under the townspeople's hoods only: the named three are tall, and told apart.
        if (g.who.startsWith('army') && touches(window, g.head, g.headR) && !wrong.has(`${g.who} window`)) {
          wrong.set(`${g.who} window`, `${g.who} and the window from t = ${t.toFixed(3)} (${g.x.toFixed(2)}, ${g.z.toFixed(2)})`);
        }
      }
    }
    expect([...wrong.values()].join('\n')).toBe('');
  });

  it('no figure stands in another, or passes through one', () => {
    expectNoCrowding(scene, undefined, ground);
    const wrong = new Map<string, string>();
    for (const t of COARSE) {
      const figures = crowdsAt(t);
      const tracked = scene.tracks.map((tr) => ({ tr, p: samplePose(tr, t) })).filter((x) => onTile(x.p));
      figures.forEach((a, i) => {
        for (const b of figures.slice(i + 1)) {
          if (a.army !== b.army && apart(a, b) < a.radius + b.radius) wrong.set(`${a.army} ${b.army}`, `armies ${a.army} and ${b.army} at t = ${t}: ${apart(a, b).toFixed(2)}`);
        }
        for (const { tr, p } of tracked) {
          // The named three are up to 0.24 wide each side.
          if (apart(a, p) < a.radius + 0.22) wrong.set(`${a.army} ${tr.characterId}`, `army ${a.army} and ${tr.characterId} at t = ${t}: ${apart(a, p).toFixed(2)}`);
        }
      });
    }
    expect([...wrong.values()].join('\n')).toBe('');
  });
});

describe('the shot', () => {
  /** Who each passage names, as it starts and as it ends. */
  const NAMED: [string, string[]][] = [
    ['shore', ['bard', 'the-master']], ['king', ['bard', 'the-master']], ['master', ['the-master', 'bard']],
    ['treasure', ['bard']], ['elves', ['thranduil', 'bard']], ['march', ['thranduil', 'bard']],
  ];

  it.each(NAMED)('%s: holds those it names, on a monitor and on a phone', (id, who) => {
    const moments = [passage(id) + sec(id === 'elves' ? 2.5 : 1.5), (passage(id) + end(id)) / 2];
    for (const t of moments) {
      expectInFrame(scene, t, who);
      expectOnPhone(scene, t, who);
    }
  });

  it('opens on the ruined town and then closes on the shore', () => {
    for (const p of [{ x: 2.2, z: -3 }, { x: 0, z: -5 }]) expect(inFrame(framingAt(scene.camera, 0)!, p.x, p.z), `the town at ${p.x}, ${p.z}`).toBe(true);
    expect(framingAt(scene.camera, passage('king'))!.width).toBeLessThan(framingAt(scene.camera, 0)!.width - 3);
  });

  it('shows the people, and the hosts as they arrive and go, on a phone too', () => {
    for (const t of [passage('shore') + sec(1.5), passage('king') + sec(6)]) {
      const shot = framingAt(scene.camera, t)!;
      const seen = townAt(t).filter((p) => onScreen(shot, p.x, p.z, PHONE_ASPECT, 0.2, PHONE_CHROME)).length;
      expect(seen, `people on the phone at ${t}`).toBeGreaterThanOrEqual(7);
    }
    // The elves have come by the end of their passage; the armed men come up with the march.
    for (const [t, who] of [[end('elves') - sec(1), 'elves-of-mirkwood'], [passage('march') + sec(9), '']] as const) {
      const shot = framingAt(scene.camera, t)!;
      for (const h of hosts().filter((a) => !who || a.faction === who)) {
        const seen = crowdsAt(t).filter((p) => scene.armies![p.army] === h && inFrame(shot, p.x, p.z, 0)).length;
        expect(seen, `${h.faction} in the shot at t = ${t.toFixed(4)}`).toBeGreaterThanOrEqual(5);
      }
    }
  });

  it('never hides Bard or the king behind the ruin, from the meeting to the end', () => {
    // The camera looks from the south-east, a little down: (1, 1, 1) is the way back to it.
    const toCamera = new THREE.Vector3(1, 1, 1).normalize(), hit = new THREE.Vector3();
    const hidden = (p: THREE.Vector3) => {
      const ray = new THREE.Ray(p, toCamera);
      return faces.some((f) => ray.intersectBox(f.box, hit) && ray.intersectTriangle(f.triangle.a, f.triangle.b, f.triangle.c, false, hit));
    };
    const wrong: string[] = [];
    for (const t of COARSE.filter((t) => t >= passage('elves') + sec(2))) {
      for (const id of ['bard', 'thranduil']) {
        const p = at(id, t);
        // Head and chest.
        const seen = [0.65, 0.95].filter((h) => !hidden(new THREE.Vector3(p.x, ground(p.x, p.z) + h * height(id), p.z)));
        if (onSlab(p) && !seen.length) wrong.push(where(id, t, p));
      }
    }
    expect(wrong.slice(0, 10).join('\n')).toBe('');
  });

  // A tuft of the gold grass stood right behind Bard's head at the fire, and read as a spike on their
  // hair (#312). Seen from the camera, nothing of the grass may lie on or just round the head.
  it('has no grass standing right behind Bard’s head while Bard is by the fire', async () => {
    const toCamera = new THREE.Vector3(1, 1, 1).normalize(), hit = new THREE.Vector3();
    const across = new THREE.Vector3(1, 0, -1).normalize(), up = new THREE.Vector3(-1, 2, -1).normalize();
    const model = await loadCharacter('bard');
    const head = posedBy(model, 'idle').of(/^head$/);
    const grass = greenery.filter((f) => /^leaf/.test(f.of));
    expect(grass.length, 'the kit has its grass').toBeGreaterThan(100);
    const wrong = new Map<string, string>();
    for (const t of COARSE.filter((t) => t >= passage('king') && t < end('master'))) {
      const p = at('bard', t), tall = height('bard'), floor = ground(p.x, p.z);
      const middle = new THREE.Vector3(p.x, floor + ((head.min.y + head.max.y) / 2) * tall, p.z);
      const halfWide = (Math.max(head.max.x - head.min.x, head.max.z - head.min.z) / 2) * tall;
      const halfHigh = ((head.max.y - head.min.y) / 2) * tall;
      // Rays past the head's edge, a finger's width out.
      for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
        const from = middle.clone().addScaledVector(across, (i / 4) * (halfWide + 0.08)).addScaledVector(up, (j / 4) * (halfHigh + 0.08));
        const ray = new THREE.Ray(from, toCamera.clone().negate());
        for (const f of grass) {
          if (!ray.intersectBox(f.box, hit) || !ray.intersectTriangle(f.triangle.a, f.triangle.b, f.triangle.c, false, hit)) continue;
          const c = f.box.getCenter(new THREE.Vector3());
          wrong.set(`${c.x.toFixed(1)},${c.z.toFixed(1)}`, `grass at (${c.x.toFixed(2)}, ${c.z.toFixed(2)}) behind their head from t = ${t.toFixed(3)}`);
        }
      }
    }
    expect([...wrong.values()].join('\n')).toBe('');
  });

  it('leaves nobody standing over the edge', () => {
    for (const tr of scene.tracks) {
      const p = samplePose(tr, 1);
      expect(onSlab(p) || !onTile(p), where(tr.characterId, 1, p)).toBe(true);
    }
  });

  it('can be read muted', () => expectReadable(scene));
});
