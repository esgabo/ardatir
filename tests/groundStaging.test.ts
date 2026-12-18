// The kit events, staged on the kits' real ground (#208, #216): nobody at rest is inside what the
// kit built, whoever sits is on the seat, the supper table, the ponies and the hedges are gone
// round, feet are on the paths, at Beorn's the company sleeps at night
// while Beorn is out, and in every kit event walkers keep a walking pace (#222) and runners a
// running one (#252).

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import YAML from 'yaml';
import { buildContent } from '../scripts/content/build.ts';
import { passageHash, passageText, type Passage } from '../scripts/narration/text.ts';
import { LANGS, type EventDetail, type Lang, type Track } from '../src/data/types.ts';
import { EventClock } from '../src/eventClock.ts';
import { groundHeight } from '../src/scene/diorama.ts';
import { framingAt, inFrame } from '../src/scene/framing.ts';
import { kitAt, sinkMatrix } from '../src/scene/kitState.ts';
import { revealAt } from '../src/scene/reveal.ts';
import { FIGURE_HEIGHT } from '../src/scene/figure.ts';
import { parseModel } from '../src/scene/models.ts';
import { SIT_HIP } from '../src/scene/seats.ts';
import { crowding, headingAt, inFlight, modelAt, onTile, poseHeight, samplePose } from '../src/timeline.ts';

// The kits with their materials as authored: the bake (#188) joins the same triangles under one
// name, and this has to tell bracken from a bench.
vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const content = buildContent(path.join(root, 'content'));
const characters = new Map(content.index.characters.map((c) => [c.id, c]));
const events = content.details.filter((d) => d.set);
const event = (id: string) => events.find((e) => e.id === id)!;
const height = (track: Track) => FIGURE_HEIGHT * (characters.get(track.characterId)!.scale ?? 1);
const SAMPLES = Array.from({ length: 1001 }, (_, i) => i / 1000);

/** What a kit draws over its ground and is walked on or through: paths, paving, mud. */
const SKIN = 0.12;
/** What a figure may stand among. */
const GROWING = /^(bracken|flower|clover|leaf|moss)/;

/** What each kit draws over its ground to be walked on. */
const WALKED: Record<string, RegExp> = {
  'bag-end': /^(lane|lane_crown|stone|stone_dark)$/,
  'green-dragon': /^(lane_42|lane_24|stone)$/,
  'trolls-camp': /^mud$/,
  'last-homely-house': /^(pale_stone_dark|stone)$/,
  'beorns-house': /^(stone_warm|wood_dark)$/,
  'prancing-pony': /^(road_earth|flag|stone)$/,
  'secret-door': /^path_stone$/,
  'treasure-hall': /^hall_carved$/,
  'front-gate': /^(gate_path|gate_flag)$/,
  'dale-camp': /^(gate_path|gate_flag|camp_floor)$/,
};
const PROPS = /^(pony|hedge|thorn)/;

interface Face { of: string; part?: string; triangle: THREE.Triangle; box: THREE.Box3 }

/** The parts of a kit that have sunk out of sight at `t`: Beorn's snow in summer. */
const goneAt = (e: EventDetail, t: number) => [...kitAt(e.kit, t)].filter(([, amount]) => amount >= 0.99).map(([part]) => part);

/** The sinking part an object belongs to, if any. */
const sinkOf = (o: THREE.Object3D | null): string | undefined => (o && (o.name.startsWith('sink-') ? o.name : sinkOf(o.parent))) ?? undefined;

interface Kit {
  tile: THREE.Group;
  /** Every face drawn, the ground's paths among them. */
  drawn: Face[];
  /** What a ray dropped from `from` lands on. */
  under(x: number, z: number, from: number, gone: readonly string[]): { y: number; of: string } | undefined;
  /** What has a face inside `column`, plants apart: a post through a figure, not only a stump under it.
   *  A part under way (`amounts`, as `kitAt` gives them) is asked where it stands then, so whoever
   *  rides a rising wall is on it and not in it. */
  crossing(column: THREE.Box3, gone: readonly string[], amounts?: ReadonlyMap<string, number>): string | undefined;
}
const kits = new Map<string, Kit>();

async function loadKit(set: string): Promise<Kit> {
  const b = fs.readFileSync(path.join(root, 'assets', set.replace(/^data\/models\//, '')));
  const tile = new THREE.Group();
  tile.add((await parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)).scene);
  tile.updateMatrixWorld(true);
  // Everything built on the ground that stays put: not the ground itself, the lids or the doors.
  const built: THREE.Mesh[] = [];
  const gather = (o: THREE.Object3D) => {
    if (o.name === 'terrain' || o.name === 'walk' || o.name.startsWith('cover-') || o.name.startsWith('door')) return;
    if ((o as THREE.Mesh).isMesh) built.push(o as THREE.Mesh);
    o.children.forEach(gather);
  };
  gather(tile);
  const ray = new THREE.Raycaster();
  const facesOf = (mesh: THREE.Mesh): Face[] => {
    const of = (mesh.material as THREE.Material).name;
    const position = mesh.geometry.getAttribute('position');
    const index = mesh.geometry.index!;
    return Array.from({ length: index.count / 3 }, (_, i) => {
      const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, index.getX(3 * i + k)).applyMatrix4(mesh.matrixWorld));
      const triangle = new THREE.Triangle(a, b, c);
      return { of, part: sinkOf(mesh), triangle, box: new THREE.Box3().setFromPoints([a, b, c]) };
    });
  };
  const faces = built.flatMap(facesOf).filter((f) => !GROWING.test(f.of) && f.part !== 'sink-flowers');
  // Each sinking part's foot and height, which the set moves it by.
  const sunk = new Map<string, { foot: THREE.Vector3; height: number }>();
  tile.traverse((o) => {
    if (!o.name.startsWith('sink-')) return;
    const box = new THREE.Box3().setFromObject(o);
    if (!box.isEmpty()) sunk.set(o.name, { foot: box.getCenter(new THREE.Vector3()).setY(box.min.y), height: box.max.y - box.min.y });
  });
  // A flame's size follows the burn and not the sink, so it is asked where it was built.
  const isFlame = (f: Face) => f.of.startsWith('glow-fire');
  const movedFaces = new Map<string, Face[]>();
  const movedBy = (part: string, amount: number) => {
    const key = `${part} ${amount.toFixed(3)}`;
    let moved = movedFaces.get(key);
    if (!moved) {
      const m = sinkMatrix(part, sunk.get(part)!.foot, sunk.get(part)!.height, amount);
      movedFaces.set(key, moved = faces.filter((f) => f.part === part && !isFlame(f)).map((f) => {
        const [a, b, c] = [f.triangle.a, f.triangle.b, f.triangle.c].map((v) => v.clone().applyMatrix4(m));
        return { of: f.of, part, triangle: new THREE.Triangle(a, b, c), box: new THREE.Box3().setFromPoints([a, b, c]) };
      }));
    }
    return moved;
  };
  const drawn: Face[] = [];
  tile.traverse((o) => { if ((o as THREE.Mesh).isMesh && !o.name.startsWith('door')) drawn.push(...facesOf(o as THREE.Mesh)); });
  const crossed = new Map<string, string | undefined>();
  // Figures at rest ask about the same spot at every sample: ask the kit once.
  const asked = new Map<string, { y: number; of: string } | undefined>();
  return {
    tile, drawn,
    under(x, z, from, gone) {
      const spot = `${x.toFixed(3)} ${z.toFixed(3)} ${from.toFixed(3)} ${gone}`;
      if (!asked.has(spot)) {
        ray.set(new THREE.Vector3(x, from, z), new THREE.Vector3(0, -1, 0));
        const hit = ray.intersectObjects(built, false).find((h) => !gone.includes(sinkOf(h.object)!));
        asked.set(spot, hit && { y: hit.point.y, of: ((hit.object as THREE.Mesh).material as THREE.Material).name });
      }
      return asked.get(spot);
    },
    crossing(column, gone, amounts) {
      const under = [...amounts ?? []].filter(([part, amount]) => amount > 0 && amount < 0.99 && sunk.has(part));
      const spot = `${[...column.min.toArray(), ...column.max.toArray()].map((n) => n.toFixed(3)).join(' ')} ${gone} ${under.map(([p, a]) => `${p} ${a.toFixed(3)}`)}`;
      if (!crossed.has(spot)) {
        const hit = (f: Face) => column.intersectsBox(f.box) && column.intersectsTriangle(f.triangle);
        const moving = new Set(under.map(([part]) => part));
        crossed.set(spot, (faces.find((f) => !gone.includes(f.part!) && (!moving.has(f.part!) || isFlame(f)) && hit(f))
          ?? under.flatMap(([part, amount]) => movedBy(part, amount)).find(hit))?.of);
      }
      return crossed.get(spot);
    },
  };
}

beforeAll(async () => {
  for (const e of events) if (!kits.has(e.set!)) kits.set(e.set!, await loadKit(e.set!));
});

/** A figure at t: where its feet are, and what the kit has built under its middle, below its chest. */
function at(e: EventDetail, track: Track, t: number) {
  const kit = kits.get(e.set!)!;
  const pose = samplePose(track, t);
  const feet = poseHeight(pose, (x, z) => groundHeight(kit.tile, x, z));
  const built = kit.under(pose.x, pose.z, feet + 0.55 * height(track), goneAt(e, t));
  return { pose, feet, built };
}

const where = (e: EventDetail, track: Track, t: number, of?: string) => {
  const p = samplePose(track, t);
  return `${e.id}: ${track.characterId} ${p.action} at t=${t} (${p.x.toFixed(2)}, ${p.z.toFixed(2)})${of ? ` in ${of}` : ''}`;
};

describe('the kit events on their ground', () => {
  it('every kit event is looked at', () => expect(events.length).toBeGreaterThanOrEqual(7));

  it('nobody at rest stands inside what the kit built', () => {
    const wrong = new Map<string, string>();
    for (const e of events) {
      for (const track of e.tracks) {
        for (const t of SAMPLES) {
          const p = samplePose(track, t);
          if (p.moving || !onTile(p) || p.action === 'sit' || p.action === 'play') continue;
          // (The Lord of the Eagles hanging in the air is not standing in anything: the rescue's
          // eagles hover among the firs' boughs by necessity, and that scene's own test holds them
          // clear of the trunks. Any other event's flier is checked like everyone.)
          if (p.action === 'fly' && e.id === 'rescued-by-the-eagles') continue;
          // Bilbo looks out of his own round door, with the bank of the hole in front of him.
          if (e.id === 'bilbo-runs-to-the-green-dragon' && track.characterId === 'bilbo' && t < 0.2) continue;
          const kit = kits.get(e.set!)!;
          const feet = poseHeight(p, (x, z) => groundHeight(kit.tile, x, z));
          // The figure's own middle, from over its shins to its chest: standing against a rail or
          // beside a stump is fine, standing in one is not.
          const half = 0.05 * height(track);
          const of = kit.crossing(new THREE.Box3(
            new THREE.Vector3(p.x - half, feet + SKIN, p.z - half),
            new THREE.Vector3(p.x + half, feet + Math.max(0.6 * height(track), SKIN + 0.05), p.z + half),
          ), goneAt(e, t), kitAt(e.kit, t));
          if (!of) continue;
          const key = `${e.id}/${track.characterId}/${p.x.toFixed(1)},${p.z.toFixed(1)}`;
          if (!wrong.has(key)) wrong.set(key, where(e, track, t, of));
        }
      }
    }
    expect([...wrong.values()]).toEqual([]);
  });

  it('no pony stands or walks in what the kit built (#283)', () => {
    const wrong = new Map<string, string>();
    let looked = 0;
    for (const e of events) {
      const kit = kits.get(e.set!)!;
      for (const beast of e.beasts ?? []) {
        // The parts below are a pony's; what flies is held to its own scene's test (the rescue's eagles).
        if (beast.keyframes.some((k) => k.action === 'fly')) continue;
        for (const t of SAMPLES) {
          const p = samplePose({ characterId: beast.id, keyframes: beast.keyframes }, t);
          // Not at the very rim, where the tile's cut edge is all there is to be in.
          if (!onTile(p) || Math.max(Math.abs(p.x), Math.abs(p.z)) > 6.85) continue;
          looked++;
          const size = beast.scale ?? 1;
          const h = headingAt({ characterId: beast.id, keyframes: beast.keyframes }, t, e.durationSeconds);
          const feet = groundHeight(kit.tile, p.x, p.z) + p.y;
          // As the model is built (scripts/models/blender/ponies.py): how far ahead of its middle
          // each part is, how wide, and from how high to how low.
          for (const [part, ahead, half, low, high] of [
            ['barrel', 0, 0.14, 0.2, 0.55], // over what it can step across, under its neck
            ['head', 0.46, 0.08, 0.55, 0.8],
            ['rump', -0.28, 0.11, 0.3, 0.6],
          ] as const) {
            const x = p.x + Math.sin(h) * ahead * size, z = p.z + Math.cos(h) * ahead * size;
            const of = kit.crossing(new THREE.Box3(
              new THREE.Vector3(x - half * size, feet + low * size, z - half * size),
              new THREE.Vector3(x + half * size, feet + high * size, z + half * size),
            ), goneAt(e, t));
            const key = `${beast.id} ${part}`;
            if (of && !wrong.has(key)) wrong.set(key, `${e.id}: ${key} at t=${t} (${x.toFixed(2)}, ${z.toFixed(2)}) in ${of}`);
          }
        }
      }
    }
    expect(looked).toBeGreaterThan(0);
    expect([...wrong.values()]).toEqual([]);
  }, 30_000);   // every pony of every kit event, sample by sample: seconds, beside the other suites

  it('whoever sits is on the seat', () => {
    const wrong = new Map<string, string>();
    let sat = 0;
    for (const e of events) {
      for (const track of e.tracks) {
        const body = characters.get(track.characterId)!.kind;
        if (body !== 'dwarf' && body !== 'hobbit') continue;
        for (const t of SAMPLES) {
          const p = samplePose(track, t);
          // A mounted rider's seat is a pony's back, which no kit holds: its event's test has it (#283).
          // (Nor one carried off the tile and left there, unseen: Bilbo on the eagle's far side.)
          if (p.moving || p.mounted || !onTile(p) || (p.action !== 'sit' && p.action !== 'play')) continue;
          // Getting up or sitting down: a `sit` that has not yet turned into the next action, whose next key is
          // not a `sit` and whose height is changing. A seated figure whose next key is another `sit` (a rider,
          // or one drifting up or down while it rests) is still checked.
          const next = track.keyframes.find((k) => k.t > t);
          if (next && next.action !== 'sit' && next.action !== 'play' && Math.abs(samplePose(track, Math.min(1, t + 0.0005)).y - p.y) > 1e-6) continue;
          // (Nor a dwarf who has become the barrel he floats in, nor Bilbo astride one: a barrel's `sit` is its rest
          // afloat, and the rider's seat is its top: `tests/barrels.test.ts` and the event's own test hold those.)
          const worn = modelAt(track, t);
          if (worn?.includes('props/barrel/') || worn?.endsWith('bilbo-astride.glb')) continue;
          const { feet, built } = at(e, track, t);
          sat++;
          // Nothing built above the ground to sit on: the ground is the seat (the dwarves resting on the
          // bank in the Elvenking's halls, #293). A built thing below the ground is under it, not a seat.
          const ground = groundHeight(kits.get(e.set!)!.tile, p.x, p.z);
          const seat = built && built.y >= ground - 0.05 ? Math.max(built.y, ground) : ground;
          const gap = seat - (feet + SIT_HIP[body] * height(track));
          if (Math.abs(gap) > 0.03 && !wrong.has(`${e.id}/${track.characterId}`)) {
            wrong.set(`${e.id}/${track.characterId}`, `${where(e, track, t, built?.of)}: the seat is ${gap.toFixed(2)} off`);
          }
        }
      }
    }
    expect(sat).toBeGreaterThan(0);
    expect([...wrong.values()]).toEqual([]);
  });

  // scripts/models/blender/beorn.py: TABLE
  it('nobody walks through the supper table at Beorn\'s', () => {
    const wrong = new Set<string>();
    for (const e of [event('guests-of-beorn'), event('yule-at-beorns')]) {
      for (const track of e.tracks) {
        for (const t of SAMPLES) {
          const p = samplePose(track, t);
          if (p.x > -1.05 && p.x < 3 && p.z > -4.3 && p.z < -3.75) wrong.add(`${e.id}/${track.characterId}`);
        }
      }
    }
    expect([...wrong]).toEqual([]);
  });

  // scripts/models/blender/bywater.py: bridge(), a deck 1.3 by 0.96 where the lane crosses the brook
  it('the bridge at Bywater is crossed on its deck, between the parapets', () => {
    const e = event('bilbo-runs-to-the-green-dragon');
    const BRIDGE = { x: -1.94, z: 0.97 };
    const track = e.tracks.find((k) => k.characterId === 'bilbo')!;
    let crossed = 0;
    for (const t of SAMPLES) {
      const p = samplePose(track, t);
      if (Math.abs(p.x - BRIDGE.x) > 0.55 || Math.abs(p.z - BRIDGE.z) > 0.55) continue;
      const { feet, built } = at(e, track, t);
      expect(built, where(e, track, t)).toBeDefined();
      expect(Math.abs(built!.y - feet), where(e, track, t, built!.of)).toBeLessThan(0.05);
      crossed++;
    }
    expect(crossed, 'bilbo crosses').toBeGreaterThan(5);
  });
});

const kindOf = (track: Track) => characters.get(track.characterId)!.kind;

describe('feet on the paths (#216)', () => {
  it.each(Object.keys(WALKED))('%s: nothing walked on stands over anybody\'s feet', (name) => {
    const here = events.filter((e) => e.set!.endsWith(`${name}.glb`));
    expect(here.length).toBeGreaterThan(0);
    const kit = kits.get(here[0].set!)!;
    // Faces that look up, of what is walked on.
    const walked = kit.drawn.filter((f) => WALKED[name].test(f.of) && f.triangle.getNormal(new THREE.Vector3()).y > 0.7);
    const cells = new Map<string, Face[]>();
    for (const f of walked) {
      for (let x = Math.floor(f.box.min.x); x <= Math.floor(f.box.max.x); x++) {
        for (let z = Math.floor(f.box.min.z); z <= Math.floor(f.box.max.z); z++) {
          (cells.get(`${x},${z}`) ?? cells.set(`${x},${z}`, []).get(`${x},${z}`)!).push(f);
        }
      }
    }
    const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
    const hit = new THREE.Vector3();
    const wrong = new Map<string, string>();
    for (const e of here) {
      for (const track of e.tracks) {
        for (const t of SAMPLES) {
          const p = samplePose(track, t);
          if (!onTile(p) || p.action === 'sit' || p.action === 'play' || p.action === 'sleep' || p.action === 'lie') continue;
          const feet = poseHeight(p, (x, z) => groundHeight(kit.tile, x, z));
          ray.origin.set(p.x, feet + 0.16, p.z);
          for (const f of cells.get(`${Math.floor(p.x)},${Math.floor(p.z)}`) ?? []) {
            if (!ray.intersectTriangle(f.triangle.a, f.triangle.b, f.triangle.c, false, hit) || hit.y <= feet + 0.015) continue;
            const key = `${e.id}/${track.characterId}/${f.of}`;
            if (!wrong.has(key)) wrong.set(key, `${where(e, track, t, f.of)}: ${(hit.y - feet).toFixed(3)} deep`);
          }
        }
      }
    }
    expect([...wrong.values()]).toEqual([]);
  });
});

describe('walkers go round the ponies and the hedges (#216)', () => {
  it('nobody on the move goes through one', () => {
    const wrong = new Map<string, string>();
    let props = 0;
    for (const e of events) {
      const kit = kits.get(e.set!)!;
      const bounds = kit.drawn.filter((f) => PROPS.test(f.of));
      props += bounds.length;
      for (const track of e.tracks) {
        for (const t of SAMPLES) {
          const p = samplePose(track, t);
          if (!p.moving || !onTile(p)) continue;
          const feet = poseHeight(p, (x, z) => groundHeight(kit.tile, x, z));
          const half = 0.12 * height(track);
          const body = new THREE.Box3(
            new THREE.Vector3(p.x - half, feet + SKIN, p.z - half),
            new THREE.Vector3(p.x + half, feet + 0.6 * height(track), p.z + half),
          );
          const met = bounds.find((f) => body.intersectsBox(f.box) && body.intersectsTriangle(f.triangle));
          if (!met) continue;
          const key = `${e.id}/${track.characterId}/${met.of.split('_')[0]}`;
          if (!wrong.has(key)) wrong.set(key, where(e, track, t, met.of));
        }
      }
    }
    expect(props).toBeGreaterThan(0);
    expect([...wrong.values()]).toEqual([]);
  });
});

describe('the night at Beorn\'s (#216)', () => {
  const guests = () => event('guests-of-beorn');
  const dwarves = () => guests().tracks.filter((k) => kindOf(k) === 'dwarf');
  const NIGHT = SAMPLES.filter((t) => t >= 0.7 && t <= 0.82);

  it('all thirteen dwarves lie asleep, none at the table', () => {
    expect(dwarves()).toHaveLength(13);
    const awake = dwarves().filter((k) => NIGHT.some((t) => samplePose(k, t).action !== 'sleep'));
    expect(awake.map((k) => k.characterId)).toEqual([]);
    for (const k of dwarves()) expect(samplePose(k, 0.9).action, k.characterId).not.toBe('sleep');
  });

  const gandalf = () => guests().tracks.find((k) => k.characterId === 'gandalf')!;
  const beorn = () => guests().tracks.find((k) => k.characterId === 'beorn')!;

  it('Gandalf lies asleep too (#222)', () => {
    expect(NIGHT.filter((t) => samplePose(gandalf(), t).action !== 'sleep')).toEqual([]);
    expect(samplePose(gandalf(), 0.95).action).not.toBe('sleep');
  });

  // The Hobbit ch. 7, as our narration tells it: after supper Beorn goes out, and what pads round
  // the house in the night is only heard. No bear model, so he is not to be seen at all (#222).
  it('Beorn goes out after supper and is not seen again until morning (#222)', () => {
    const seen = (t: number) => onTile(samplePose(beorn(), t));
    expect(seen(0.45), 'at supper').toBe(true);
    expect(SAMPLES.filter((t) => t >= 0.75 && t <= 0.85 && seen(t))).toEqual([]);
    expect(seen(0.95), 'in the morning').toBe(true);
    expect(SAMPLES.filter((t) => samplePose(beorn(), t).action === 'run')).toEqual([]);
  });

  it('each lies clear of the benches, the walls and the hearth', () => {
    const kit = () => kits.get(guests().set!)!;
    const wrong: string[] = [];
    for (const k of [...dwarves(), gandalf()]) {
      const p = samplePose(k, 0.75);
      const h = headingAt(k, 0.75, guests().durationSeconds);
      const feet = poseHeight(p, (x, z) => groundHeight(kit().tile, x, z));
      for (const along of [-0.4, -0.2, 0, 0.2, 0.4]) {
        const x = p.x + Math.sin(h) * along * height(k), z = p.z + Math.cos(h) * along * height(k);
        const of = kit().crossing(new THREE.Box3(
          new THREE.Vector3(x - 0.08, feet + 0.08, z - 0.08), new THREE.Vector3(x + 0.08, feet + 0.28, z + 0.08),
        ), goneAt(guests(), 0.75));
        if (of) wrong.push(`${k.characterId} in ${of} at (${x.toFixed(2)}, ${z.toFixed(2)})`);
      }
    }
    expect(wrong).toEqual([]);
  });
});

// From the review of PR 224 (#223): the supper comes first, everyone has straw under them, and
// the wizard's straw does not run into a dwarf's.
describe('supper and beds at Beorn\'s (#223)', () => {
  const guests = () => event('guests-of-beorn');

  it('Beorn stays until his supper is served', () => {
    const beorn = guests().tracks.find((k) => k.characterId === 'beorn')!;
    // From when he has sat down at the table's head: earlier he comes in from the court.
    const welcome = guests().narration.find((n) => n.id === 'welcome')!.t;
    const sat = SAMPLES.find((t) => t > welcome && samplePose(beorn, t).action === 'sit' && !samplePose(beorn, t).moving)!;
    const leaves = SAMPLES.find((t) => t > sat && samplePose(beorn, t).moving)!;
    expect(leaves).toBeGreaterThan(guests().narration.find((n) => n.id === 'supper')!.t);
    expect(leaves).toBeGreaterThan(guests().sound!.find((c) => c.cue === 'pour')!.t);
  });

  // At a walking pace he is still on the lane when the first thud sounds: out of the shot, though.
  it('and is out of the shot before the night passage\'s first thud', () => {
    const beorn = guests().tracks.find((k) => k.characterId === 'beorn')!;
    const first = Math.min(...guests().sound!.filter((c) => c.cue === 'thud').map((c) => c.t));
    const shown = SAMPLES.filter((t) => t >= first && t <= 0.85).filter((t) => {
      const p = samplePose(beorn, t);
      return onTile(p) && inFrame(framingAt(guests().camera, t), p.x, p.z, 0.3);
    });
    expect(shown).toEqual([]);
  });

  /** Each straw pallet on the hall's floor: the faces of straw that hang together, as one box. */
  function pallets(): THREE.Box3[] {
    const floor = groundHeight(kits.get(guests().set!)!.tile, -1.5, -2.9);
    const straw = kits.get(guests().set!)!.drawn.filter((f) => /^straw/.test(f.of) && f.box.max.y < floor + 0.1);
    const found: { box: THREE.Box3; corners: Set<string> }[] = [];
    for (const f of straw) {
      const corners = [f.triangle.a, f.triangle.b, f.triangle.c].map((v) => v.toArray().map((n) => n.toFixed(2)).join());
      const joined = found.filter((p) => corners.some((c) => p.corners.has(c)));
      const one = joined[0] ?? { box: new THREE.Box3(), corners: new Set<string>() };
      if (!joined.length) found.push(one);
      for (const other of joined.slice(1)) {
        one.box.union(other.box);
        other.corners.forEach((c) => one.corners.add(c));
        found.splice(found.indexOf(other), 1);
      }
      one.box.union(f.box);
      corners.forEach((c) => one.corners.add(c));
    }
    // The flat discs of straw elsewhere are not beds: a pallet has thickness.
    return found.map((p) => p.box).filter((b) => b.max.y - b.min.y > 0.03);
  }

  const sleepers = () => guests().tracks.filter((k) => samplePose(k, 0.75).action === 'sleep');
  /** The pallet a sleeper's middle is over. */
  const bedOf = (track: Track) => {
    const p = samplePose(track, 0.75);
    return pallets().find((b) => p.x >= b.min.x && p.x <= b.max.x && p.z >= b.min.z && p.z <= b.max.z);
  };

  it('every sleeper lies on a pallet, from end to end', () => {
    expect(sleepers()).toHaveLength(14);
    expect(pallets()).toHaveLength(15);
    const wrong = sleepers().filter((k) => {
      const bed = bedOf(k);
      if (!bed) return true;
      const p = samplePose(k, 0.75);
      const h = headingAt(k, 0.75, guests().durationSeconds);
      return [-0.4, 0, 0.4].some((along) => {
        const x = p.x + Math.sin(h) * along * height(k), z = p.z + Math.cos(h) * along * height(k);
        return x < bed.min.x || x > bed.max.x || z < bed.min.z || z > bed.max.z;
      });
    });
    expect(wrong.map((k) => k.characterId)).toEqual([]);
  });

  const gandalf = () => sleepers().find((k) => k.characterId === 'gandalf')!;

  it('Gandalf\'s pallet stands clear of every other', () => {
    const his = bedOf(gandalf())!;
    const gap = (b: THREE.Box3) => Math.hypot(
      Math.max(0, b.min.x - his.max.x, his.min.x - b.max.x),
      Math.max(0, b.min.z - his.max.z, his.min.z - b.max.z),
    );
    const others = pallets().filter((b) => !b.equals(his));
    expect(Math.min(...others.map(gap))).toBeGreaterThanOrEqual(0.2);
  });

  // A sleeper is longer than the straw: head to foot, nobody may meet the wizard.
  it('and nobody\'s head or feet reach him', () => {
    const body = (k: Track) => {
      const p = samplePose(k, 0.75);
      const h = headingAt(k, 0.75, guests().durationSeconds);
      const end = (s: number) => new THREE.Vector3(p.x + Math.sin(h) * s * height(k), 0, p.z + Math.cos(h) * s * height(k));
      return new THREE.Line3(end(-0.5), end(0.5));
    };
    const his = body(gandalf());
    const near = new THREE.Vector3();
    const gaps = sleepers().filter((k) => k.characterId !== 'gandalf').map((k) => {
      const theirs = body(k);
      return Math.min(...Array.from({ length: 41 }, (_, i) => his.at(i / 40, new THREE.Vector3()))
        .map((p) => theirs.closestPointToPoint(p, true, near).distanceTo(p)));
    });
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(0.12);
  });
});

// A hobbit is 0.82 tall on the tile and 1.05 m in the books (docs/MODELS.md).
const METRES = 1.05 / 0.82;
/** Metres a second, both limits included. */
const WALK = [1.0, 1.6] as const, RUN = [1.6, 4.5] as const;

const SONG_WORDS_A_SECOND = 2.4;

/**
 * The Unexpected Party's recordings are stale (its song is new: #122), so the build leaves them out.
 * Their four passages are unchanged, so their timing is what the new recording will have: the clock
 * they give, with the song at the end read at the same pace. No walk is made during the song.
 */
function narratorsClock(e: EventDetail, lang: Lang) {
  const file = path.join(root, 'content/events/third-age/2941-04-26-unexpected-party/audio', `${lang}.yaml`);
  const take = YAML.parse(fs.readFileSync(file, 'utf8')) as { duration: number; starts: Record<string, number> };
  const starts = e.narration.map((n) => take.starts[n.id] ?? take.duration);
  const words = e.narration.at(-1)!.text[lang]!.split(/\s+/).length;
  const duration = take.starts.song === undefined ? take.duration + words / SONG_WORDS_A_SECOND : take.duration;
  return new EventClock({ ...e, audioFiles: { [lang]: { src: '', starts, duration } } }, lang);
}

// The estimate above stands on the text as it is now: the take read these very words of every
// passage before the song, the song is all it lacks, its guess of the reading pace is one the take
// itself keeps, and nobody walks while the song's guessed length is on the clock (#227).
describe('the narrator\'s clock for the Unexpected Party (#227)', () => {
  const dir = path.join(root, 'content/events/third-age/2941-04-26-unexpected-party');
  const passages: Passage[] = (YAML.parse(fs.readFileSync(path.join(dir, 'narration.yaml'), 'utf8')) as ({ id: string } & Passage['text'])[])
    .map((p) => ({ id: p.id, text: p }));

  it.each(LANGS)('%s: is estimated only for the song, from takes of the current words', (lang) => {
    const e = event('unexpected-party');
    if (e.audioFiles[lang]) return; // recorded (#122): nothing is estimated
    const take = YAML.parse(fs.readFileSync(path.join(dir, 'audio', `${lang}.yaml`), 'utf8')) as {
      duration: number; starts: Record<string, number>; passages: Record<string, string>;
    };
    const recorded = passages.filter((p) => take.starts[p.id] !== undefined);
    expect(passages.filter((p) => take.starts[p.id] === undefined).map((p) => p.id)).toEqual(['song']);
    expect(passages.at(-1)!.id).toBe('song');
    for (const p of recorded) expect(take.passages[p.id], p.id).toBe(passageHash(p, lang));
    const words = recorded.reduce((n, p) => n + passageText(p, lang).split(/\s+/).length, 0);
    const read = words / (take.duration - take.starts[recorded[0].id]);
    expect(Math.abs(read - SONG_WORDS_A_SECOND), `the take reads ${read.toFixed(2)} words a second`).toBeLessThan(0.4);
    const song = e.narration.at(-1)!.t;
    expect(e.tracks.filter((k) => SAMPLES.some((t) => t >= song && samplePose(k, t).moving)).map((k) => k.characterId)).toEqual([]);
  });
});

// "…the wizard scratched a secret sign" and "el mago grabó…" begin at these seconds of the takes,
// read off the pauses in the recordings.
const MARK_SAID: Record<Lang, number> = { en: 18.9, es: 18.9 };

describe('Gandalf\'s mark and its words (#227)', () => {
  it.each(LANGS)('%s: he starts the mark within half a second of them', (lang) => {
    const e = event('unexpected-party');
    const gandalf = e.tracks.find((k) => k.characterId === 'gandalf')!;
    const mark = gandalf.keyframes.find((k) => k.thought?.en.startsWith('A little mark'))!;
    expect(mark.action).toBe('talk');
    const clock = e.audioFiles[lang] ? new EventClock(e, lang) : narratorsClock(e, lang);
    // A new take has its own pauses: measure MARK_SAID again when #122 records.
    expect(Math.abs(clock.secondsAt(mark.t) - MARK_SAID[lang]), `at ${clock.secondsAt(mark.t).toFixed(2)} s`).toBeLessThanOrEqual(0.5);
  });
});

/**
 * The Beorn scenes' recordings are stale too (#286), and so are three passages of *Riddles in the Dark* (#289): until #243 records again, their heard pace is
 * held on the old takes' lengths for the passages whose words have not changed, and on the same
 * reading rate for the others.
 */
const OLD_TAKES = ['guests-of-beorn', 'yule-at-beorns', 'captured-in-goblin-town', 'riddles-in-the-dark', 'gandalf-leaves-the-company', 'spiders-of-mirkwood', 'welcome-at-lake-town', 'not-at-home', 'bilbo-meets-smaug', 'the-gathering-of-the-clouds', 'after-the-fire'];

function oldTakesClock(e: EventDetail, lang: Lang) {
  const events = path.join(root, 'content/events/third-age');
  const dir = path.join(events, fs.readdirSync(events).find((f) => f.endsWith(`-${e.id}`))!);
  const take = YAML.parse(fs.readFileSync(path.join(dir, 'audio', `${lang}.yaml`), 'utf8')) as {
    duration: number; starts: Record<string, number>; passages: Record<string, string>;
  };
  const written = YAML.parse(fs.readFileSync(path.join(dir, 'narration.yaml'), 'utf8')) as ({ id: string } & Passage['text'])[];
  const words = (text: string) => text.split(/\s+/).length;
  // A passage's length on the take: from its start to the next start the take has.
  const taken = (id: string) => {
    const from = take.starts[id];
    return Math.min(take.duration, ...Object.values(take.starts).filter((at) => at > from)) - from;
  };
  const same = new Set(written.filter((p) => take.passages[p.id] === passageHash({ id: p.id, text: p }, lang)).map((p) => p.id));
  const kept = e.narration.filter((n) => same.has(n.id));
  const rate = kept.reduce((sum, n) => sum + words(n.text[lang]!), 0) / kept.reduce((sum, n) => sum + taken(n.id), 0);
  const starts: number[] = [];
  let duration = 0;
  for (const n of e.narration) {
    starts.push(duration);
    duration += same.has(n.id) ? taken(n.id) : words(n.text[lang]!) / rate;
  }
  return new EventClock({ ...e, audioFiles: { [lang]: { src: '', starts, duration } } }, lang);
}

/** The stretches of an event's walks and runs that are not at that gait's pace, in words. */
function offPace(e: EventDetail): string[] {
  const wrong = new Map<string, string>();
  for (const { key, name, passage, speed, band: [slowest, fastest] } of walks(e)) {
    const of = `${key}, ${passage} (${name})`;
    if (!(speed >= slowest && speed <= fastest)) wrong.set(of, `${of}: ${speed.toFixed(2)} m/s`);
  }
  return [...wrong.values()];
}

/** Every walk and run of an event that is on the tile, with its speed on each clock the event has. */
function walks(e: EventDetail) {
  // A recording that no longer reads the words on screen is left out of the build.
  const clocks = [
    { name: 'muted', clock: new EventClock(e, null) },
    ...LANGS.filter((l) => e.audioFiles[l]).map((l) => ({ name: l as string, clock: new EventClock(e, l) })),
    ...(e.id === 'unexpected-party'
      ? LANGS.filter((l) => !e.audioFiles[l]).map((l) => ({ name: `${l}, as the narrator reads it`, clock: narratorsClock(e, l) }))
      : []),
    ...(OLD_TAKES.includes(e.id)
      ? LANGS.filter((l) => !e.audioFiles[l]).map((l) => ({ name: `${l}, on the old take`, clock: oldTakesClock(e, l) }))
      : []),
  ];
  // In the Unexpected Party nobody runs (the book has no run there): every move counts, whatever it
  // calls itself (#227).
  const everyMove = e.id === 'unexpected-party';
  return e.tracks.flatMap((track) => track.keyframes.slice(1).flatMap((b, i) => {
    const a = track.keyframes[i];
    if (!(onTile(a) || onTile(b))) return [];
    // Two keyframes at one t are a jump, or nothing: no time to walk it in. `samplePose` never
    // lands inside such a stretch, so it has to be caught before asking what happens there (#234).
    const instant = b.t === a.t;
    const mid = samplePose(track, (a.t + b.t) / 2);
    // A flight, and a rider carried on one, keep no pace on the ground (#252).
    const aloft = inFlight(mid.action) || ((mid.action === 'sit' || mid.action === 'lie') && mid.moving);
    if (!instant && (!mid.moving || aloft || (!everyMove && mid.action !== 'walk' && mid.action !== 'run'))) return [];
    // In the Unexpected Party a run is a walk gone wrong, and is held to the walk's pace.
    const band = !everyMove && mid.action === 'run' ? RUN : WALK;
    // Passage by passage: a narrator's clock changes pace at each one, and an average over the whole
    // walk can hide a stretch that runs or dawdles (#229).
    const cuts = [a.t, ...e.narration.map((n) => n.t).filter((t) => t > a.t && t < b.t), b.t];
    return cuts.slice(1).flatMap((to, c) => clocks.map(({ name, clock }) => ({
      key: `${track.characterId} ${a.t}-${b.t}`,
      name,
      band,
      passage: e.narration.filter((n) => n.t <= cuts[c]).at(-1)?.id ?? 'before the first words',
      // An instant stretch has the whole distance and no seconds: Infinity, or NaN in one place.
      speed: (Math.hypot(b.x - a.x, b.z - a.z) * (instant ? 1 : (to - cuts[c]) / (b.t - a.t)) * METRES) / (clock.secondsAt(to) - clock.secondsAt(cuts[c])),
    })));
  }));
}

describe('Beorn\'s house, winter and summer (#286, the review of PR 345)', () => {
  const set = () => event('yule-at-beorns').set!;

  // The kit's snow and standing axe start shown (docs/MODELS.md).
  it('every staging on it keys its snow and its axe', () => {
    const on = events.filter((e) => e.set === set());
    expect(on.length).toBeGreaterThanOrEqual(2);
    const missing = on.flatMap((e) => ['sink-snow', 'sink-roofsnow', 'sink-axe']
      .filter((part) => !e.kit?.some((k) => k.part === part)).map((part) => `${e.id}: ${part}`));
    expect(missing).toEqual([]);
  });

  it('no flower or clover is seen while the snow lies', () => {
    // The beds and clover are one painted part (a draw call); no bloom is built anywhere else.
    const { drawn } = kits.get(set())!;
    const blooms = drawn.filter((f) => f.part === 'sink-flowers' || /^(flower|clover)_/.test(f.of));
    expect(drawn.filter((f) => f.part === 'sink-flowers').length).toBeGreaterThan(0);
    let snowed = 0;
    const showing = new Set<string>();
    for (const e of events.filter((x) => x.set === set())) {
      for (const t of SAMPLES) {
        const gone = goneAt(e, t);
        if (gone.includes('sink-snow')) continue;
        snowed++;
        for (const f of blooms) if (!gone.includes(f.part!)) showing.add(`${e.id}: ${f.of}`);
      }
    }
    expect(snowed).toBeGreaterThan(0);
    expect([...showing]).toEqual([]);
  });
});

// The camera looks down from the south-east (dioramaStage.ts), so a wing or an eave hides what is
// west or north of it.
describe('nobody is behind Beorn\'s eaves when the shot is of them (the review of PR 345)', () => {
  const guests = () => event('guests-of-beorn');
  const towardsCamera = new THREE.Vector3(1, 1, 1).normalize();

  /** Whoever on the tile has chest or head behind something the kit shows at `t`. */
  function hidden(t: number): string[] {
    const e = guests();
    const { tile } = kits.get(e.set!)!;
    const lifted = revealAt(e.reveal, t);
    const sunk = kitAt(e.kit, t);
    const shown: THREE.Mesh[] = [];
    const gather = (o: THREE.Object3D) => {
      if (o.name.startsWith('door') || (o.name.startsWith('cover-') && (lifted[o.name.slice('cover-'.length)] ?? 0) >= 0.5)
        || (o.name.startsWith('sink-') && (sunk.get(o.name) ?? 0) >= 0.5)) return;
      if ((o as THREE.Mesh).isMesh) shown.push(o as THREE.Mesh);
      o.children.forEach(gather);
    };
    gather(tile);
    const ray = new THREE.Raycaster();
    return e.tracks.filter((track) => {
      const pose = samplePose(track, t);
      if (!onTile(pose)) return false;
      const feet = poseHeight(pose, (x, z) => groundHeight(tile, x, z));
      return [0.55, 0.75].some((up) => {
        ray.set(new THREE.Vector3(pose.x, feet + up * height(track), pose.z), towardsCamera);
        return ray.intersectObjects(shown, false).length > 0;
      });
    }).map((track) => track.characterId);
  }

  it('Beorn is in sight as the welcome begins', () => {
    expect(hidden(guests().narration.find((n) => n.id === 'welcome')!.t)).not.toContain('beorn');
  });

  it.each([0.99, 1])('at the end (t %s) the whole company and Beorn are in sight', (t) => {
    expect(hidden(t)).toEqual([]);
  });
});

// The build takes the ground for level; a flier's level is only true against the kit's own (#252).
describe('fliers on the kit\'s own ground (#252)', () => {
  it.each(events.map((e) => e.id))('%s: nobody in the air passes through anybody', (id) => {
    const e = event(id);
    const kit = kits.get(e.set!)!;
    const fliers = new Set(e.tracks.filter((k) => k.keyframes.some((f) => f.action === 'fly')).map((k) => k.characterId));
    const through = crowding(e.tracks, (c) => characters.get(c)!.scale ?? 1, 1000, false, (x, z) => groundHeight(kit.tile, x, z))
      .filter((c) => (fliers.has(c.a) || fliers.has(c.b)) && (c.still || c.gap < c.needs * 0.5));
    expect(through).toEqual([]);
  });
});

describe('pace in every kit event (#216, #222, #223, #227, #229, #252)', () => {
  it('nobody in the Unexpected Party runs', () => {
    const runs = event('unexpected-party').tracks.filter((k) => k.keyframes.some((f) => f.action === 'run'));
    expect(runs.map((k) => k.characterId)).toEqual([]);
  });

  // A kit lands before its event's staging does (#242): these still have the text issue's
  // placeholder tracks, timed for no particular ground. The staging issue retimes them and takes
  // its event out of this list; nothing else leaves it.
  const AWAITING_STAGING = [
    'the-parley-at-the-gate', // #302
    'battle-of-five-armies', // #304
    'the-arkenstone', // #303
    'thorins-farewell', // #305
  ];

  // The list is for what is off pace and nobody has retimed yet. When a staging issue does its event,
  // this fails: delete the id from AWAITING_STAGING (and this guard with it, if it is empty).
  it.each(AWAITING_STAGING)('%s is still a kit event and still off pace: take it off AWAITING_STAGING once it is staged', (id) => {
    expect(events.map((e) => e.id)).toContain(id);
    expect(offPace(event(id))).not.toEqual([]);
  });

  it.each(events.map((e) => e.id).filter((id) => !AWAITING_STAGING.includes(id)))(
    '%s: walks are 1.0 to 1.6 m/s and runs 1.6 to 4.5, in every passage, muted or heard', (id) => {
      expect(walks(event(id)).length).toBeGreaterThan(0);
      expect(offPace(event(id))).toEqual([]);
    });
});

// The check itself, on made-up tracks: what it must not let past (#234).
describe('the pace check (#234, #252)', () => {
  /** An event of 100 s, one passage, one walker; `x` is in tile units, `t` a hundredth a second. */
  const staged = (keyframes: Track['keyframes']): EventDetail => ({
    ...event('guests-of-beorn'),
    id: 'made-up',   // so that no event's estimated narrator reads it
    durationSeconds: 100,
    audioFiles: {},
    narration: [{ id: 'only', t: 0, text: { en: 'Words.' } }],
    tracks: [{ characterId: 'bilbo', keyframes }],
  });
  /** A walk from x = 0 that takes ten seconds, at a speed in metres a second. */
  const at = (speed: number) => staged([{ t: 0, x: 0, z: 0 }, { t: 0.1, x: (speed * 10) / METRES, z: 0 }]);

  it.each([1.001, 1.3, 1.599])('lets %s m/s pass', (speed) => expect(offPace(at(speed))).toEqual([]));

  it.each([0.99, 1.61])('says %s m/s is not a walk', (speed) => {
    expect(offPace(at(speed))).toEqual([`bilbo 0-0.1, only (muted): ${speed.toFixed(2)} m/s`]);
  });

  it('fails a jump between two keyframes at the same t', () => {
    const jump = staged([{ t: 0.5, x: 0, z: 0 }, { t: 0.5, x: 2, z: 0 }]);
    expect(offPace(jump)).toEqual(['bilbo 0.5-0.5, only (muted): Infinity m/s']);
  });

  it('fails two keyframes at the same t in one place, which have no speed at all', () => {
    const twice = staged([{ t: 0.5, x: 1, z: 1 }, { t: 0.5, x: 1, z: 1 }]);
    expect(offPace(twice)).toEqual(['bilbo 0.5-0.5, only (muted): NaN m/s']);
  });

  /** The same stretch, run or flown (the move plays what the keyframe it goes to says). */
  const as = (action: 'run' | 'fly', speed: number) => staged([{ t: 0, x: 0, z: 0 }, { t: 0.1, x: (speed * 10) / METRES, z: 0, action }]);

  it.each([1.601, 3, 4.499])('lets a run at %s m/s pass', (speed) => expect(offPace(as('run', speed))).toEqual([]));

  it.each([1.59, 4.51])('says %s m/s is not a run', (speed) => {
    expect(offPace(as('run', speed))).toEqual([`bilbo 0-0.1, only (muted): ${speed.toFixed(2)} m/s`]);
  });

  it.each([0.2, 3, 30])('has no band for a flight, nor for one it carries, at %s m/s', (speed) => {
    expect(offPace(as('fly', speed))).toEqual([]);
    expect(offPace(staged([{ t: 0, x: 0, z: 0, action: 'sit' }, { t: 0.1, x: (speed * 10) / METRES, z: 0, action: 'sit' }]))).toEqual([]);
  });

  it('leaves alone what happens off the tile', () => {
    expect(offPace(staged([{ t: 0.5, x: 9, z: 0 }, { t: 0.5, x: 20, z: 0 }]))).toEqual([]);
  });
});
