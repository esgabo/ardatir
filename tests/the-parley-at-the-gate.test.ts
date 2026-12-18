// "The Parley at the Gate" (#302), read as the site reads it: who is where at each passage (the
// scene's order, docs/ART.md "Lessons from the Unexpected Party"). Bard, the Elvenking and a cloaked
// old man come up and lay down their arms, the old man shows the Arkenstone, Thorin seizes Bilbo on
// the wall until the old man throws back his hood, the price is agreed and Bilbo goes down the rope,
// and Dáin's host comes round the eastern spur. It follows the Gathering (#301) on the same tile, so
// the company starts where that scene left them. Also that Thorin's hands are on Bilbo as drawn, that
// the crowds stand at a man's height, and that the shot holds each passage on a monitor and a phone.
// The scene has no recording yet, so the heard clocks are the Gathering's narrator's reading rate.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import YAML from 'yaml';
import { buildContent } from '../scripts/content/build.ts';
import { passageHash, passageText, type Passage } from '../scripts/narration/text.ts';
import { LANGS, type Army, type EventDetail, type Lang, type Track } from '../src/data/types.ts';
import { EventClock } from '../src/eventClock.ts';
import { armyHeadings, createArmies, sampleArmy } from '../src/scene/armies.ts';
import { framingAt, HALF_HEIGHT, zoomForShot } from '../src/scene/framing.ts';
import { heightField } from '../src/scene/ground.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { lightAt, LIGHTS } from '../src/scene/lighting.ts';
import { parseModel, type Model } from '../src/scene/models.ts';
import { FIGURE_HEIGHT } from '../src/scene/seats.ts';
import { headingAt, modelAt, onTile, poseHeight, samplePose } from '../src/timeline.ts';
import { loadCharacter, posedBy } from './helpers/model.ts';
import { clipAt, expectInFrame, expectNoCrowding, expectNoMarkingTime, expectNoTiedLoops, expectOnPhone, expectReadable } from './helpers/scene.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const detail = (id: string) => built.details.find((d) => d.id === id) as EventDetail;
const scene = detail('the-parley-at-the-gate');
const gathering = detail('the-gathering-of-the-clouds');

// The tile's own numbers (scripts/models/blender/erebor_gate.py, docs/MODELS.md).
const CROWN = 1.35;
const WALL = { z0: -4.95, z1: -4.1 };
const ARMS = { x: -0.6, z: -2.3 };
const ROPE_X = 1.15;
const RIVER = [[2.35, -7], [2.0, -6], [1.8, -5], [1.8, -4], [2.9, -2.7], [2.4, -1.2], [1.5, 0.5], [-0.3, 2.4], [-1.4, 4.4], [-1.4, 7]] as const;

const COMPANY = ['thorin', 'balin', 'dwalin', 'fili', 'kili', 'dori', 'nori', 'ori', 'oin', 'gloin', 'bifur', 'bofur', 'bombur'];
const PARTY = ['bard', 'thranduil', 'gandalf'];
const HOODED = 'data/models/characters/gandalf/gandalf-hooded.glb';
const SEIZE = 'data/models/characters/thorin/thorin-seize.glb';
const HELD_UP = 'data/models/characters/bilbo/bilbo-held.glb';

const SAMPLES = Array.from({ length: 2001 }, (_, i) => i / 2000);
const during = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t <= to);
const first = (is: (t: number) => boolean, from = 0) => SAMPLES.find((t) => t >= from && is(t)) ?? NaN;
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const scaleOf = (id: string) => built.index.characters.find((c) => c.id === id)!.scale ?? 1;
const track = (id: string) => scene.tracks.find((t) => t.characterId === id) as Track;
const at = (id: string, t: number) => samplePose(track(id), t);
const action = (id: string, t: number) => at(id, t).action;
const wears = (id: string, t: number) => modelAt(track(id), t) ?? track(id).model;
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const heading = (id: string, t: number) => headingAt(track(id), t, scene.durationSeconds);
/** How far a figure's facing is off the way to (x, z), in degrees. */
const offLook = (id: string, t: number, x: number, z: number) => {
  const p = at(id, t);
  const d = Math.atan2(x - p.x, z - p.z) - heading(id, t);
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 180 / Math.PI;
};
const sunk = (part: string, t: number) => kitAt(scene.kit, t).get(part) ?? 0;

let ground: (x: number, z: number) => number;
let tile: THREE.Group;
const feet = (id: string, t: number) => poseHeight(at(id, t), ground);
/** How far above the wall's crown a figure's feet are. */
const aloft = (id: string, t: number) => feet(id, t) - ground(at(id, t).x, at(id, t).z) - CROWN;

beforeAll(async () => {
  const bytes = fs.readFileSync(path.join(root, 'assets/kits/erebor/front-gate.glb'));
  tile = new THREE.Group();
  tile.add((await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene);
  tile.updateMatrixWorld(true);
  const grounds: THREE.Object3D[] = [];
  tile.traverse((o) => { if (o.name === 'terrain' || o.name === 'walk') grounds.push(o); });
  const g = heightField(...grounds);
  ground = (x, z) => g(x, z) ?? 0;
});

/** The crowds: the party's companions are one person each; the rest are hosts. */
const companions = () => scene.armies!.filter((a) => a.size === 'one');
const hosts = () => scene.armies!.filter((a) => a.size !== 'one');
const dwarfHost = () => hosts().find((a) => a.faction === 'dwarves-of-the-iron-hills')!;
const camp = () => hosts().filter((a) => a.faction !== 'dwarves-of-the-iron-hills');
const headings = new Map<Army, ReturnType<typeof armyHeadings>>();
const crowd = (a: Army, t: number) => {
  if (!headings.has(a)) headings.set(a, armyHeadings(a));
  return sampleArmy(a, t, headings.get(a)!);
};

describe('the parley at the Gate, passage by passage', () => {
  it('starts with the company where the Gathering left them', () => {
    for (const id of [...COMPANY, 'bilbo']) {
      const was = samplePose(gathering.tracks.find((k) => k.characterId === id)!, 1);
      const is = at(id, 0);
      expect(apart(is, was), `${id} where it was`).toBeLessThan(0.01);
      expect(is.y ?? 0, `${id} as high as it was`).toBeCloseTo(was.y ?? 0, 2);
    }
    // the wall the dwarves built, the pool behind it dammed and their rubble used up in it
    for (const part of ['sink-wall-lower', 'sink-wall-crown', 'sink-breach-low', 'sink-breach-up', 'sink-pool']) expect(sunk(part, 0), part).toBe(0);
    expect(sunk('sink-rubble', 0)).toBe(1);
  });

  it('has Bard, the Elvenking and a cloaked old man come up and lay their arms at the foot of the way', () => {
    expect(sunk('sink-weapons', 0), 'nothing lies there yet').toBe(1);
    const laid = first((t) => sunk('sink-weapons', t) === 0);
    expect(laid).toBeLessThan(passage('stone'));
    const by = [...PARTY.map((id) => at(id, laid)), ...companions().map((a) => crowd(a, laid))].filter((p) => apart(p, ARMS) < 1.4);
    expect(by.length, 'somebody is there to lay them down').toBeGreaterThanOrEqual(2);
    for (const id of PARTY) {
      expect(at(id, 0).moving, `${id} is coming up`).toBe(true);
      expect(at(id, 0).z, `${id} comes from down the valley`).toBeGreaterThan(at(id, passage('stone')).z + 2);
      expect(feet(id, passage('stone')), `${id} at the foot of the wall`).toBeLessThan(0.3);
    }
    expect(companions().length, 'a few companions').toBeGreaterThanOrEqual(2);
    for (const a of companions()) expect(onTile(crowd(a, passage('stone')))).toBe(true);
  });

  it('keeps the old man hooded until he throws his hood back', () => {
    for (const t of during(0, passage('gandalf'))) expect(wears('gandalf', t), `${t}`).toBe(HOODED);
    const off = first((t) => wears('gandalf', t) !== HOODED);
    expect(off).toBeGreaterThanOrEqual(passage('gandalf'));
    expect(off, 'as the passage begins').toBeLessThan(passage('gandalf') + 0.02);
    for (const t of during(off, 1)) expect(wears('gandalf', t), `known from then on, at ${t}`).toBe(track('gandalf').model);
  });

  it('has Bard ask and Thorin refuse', () => {
    const asks = first((t) => action('bard', t) === 'talk');
    expect(asks).toBeLessThan(passage('stone'));
    expect(offLook('bard', asks, at('thorin', asks).x, at('thorin', asks).z)).toBeLessThan(20);
    const refuses = first((t) => action('thorin', t) === 'talk', asks);
    expect(refuses).toBeLessThan(passage('stone'));
    expect(offLook('thorin', refuses + 0.01, at('bard', refuses).x, at('bard', refuses).z)).toBeLessThan(20);
  });

  it('has the old man show the Arkenstone and Thorin struck dumb', () => {
    const shows = first((t) => action('gandalf', t) === 'talk', passage('stone'));
    expect(shows).toBeLessThan(passage('stone') + 0.03);
    expect(wears('gandalf', shows)).toBe(HOODED);
    expect(offLook('gandalf', shows, at('thorin', shows).x, at('thorin', shows).z)).toBeLessThan(25);
    for (const t of during(shows, shows + 0.05)) {
      expect(action('thorin', t), `Thorin has no words at ${t}`).toBe('idle');
      expect(offLook('thorin', t, at('gandalf', t).x, at('gandalf', t).z), `he stares at it at ${t}`).toBeLessThan(30);
    }
    expect(during(shows + 0.05, passage('fury')).some((t) => action('thorin', t) === 'talk'), 'and at last asks').toBe(true);
  });

  it('has Bilbo own up before Thorin lays hands on him', () => {
    const owns = first((t) => action('bilbo', t) === 'talk', passage('fury'));
    expect(owns).toBeLessThan(passage('fury') + 0.02);
    const goes = first((t) => at('thorin', t).moving, passage('fury'));
    expect(goes).toBeGreaterThan(owns);
  });

  it('has Thorin seize him and hold him out over the edge of the wall', () => {
    const held = during(passage('fury'), passage('gandalf') + 0.1).filter((t) => aloft('bilbo', t) >= 0.35 && at('bilbo', t).z > WALL.z1);
    expect((held.length / 2000) * scene.durationSeconds, 'seconds held out').toBeGreaterThan(3);
    for (const t of held) {
      expect(wears('thorin', t), `Thorin's gripping hands at ${t}`).toBe(SEIZE);
      expect(wears('bilbo', t), `Bilbo off his feet, kicking, at ${t}`).toBe(HELD_UP);
      expect(offLook('thorin', t, at('bilbo', t).x, at('bilbo', t).z), `facing him at ${t}`).toBeLessThan(15);
      expect(apart(at('thorin', t), at('bilbo', t)), `within reach at ${t}`).toBeLessThan(0.55);
      expect(aloft('thorin', t), `Thorin stands on the wall at ${t}`).toBeCloseTo(0, 1);
    }
    expect(Math.min(...held), 'held before the hood is thrown back').toBeLessThan(passage('gandalf'));
  });

  it('keeps him up while Gandalf speaks, then has Thorin set him down', () => {
    const off = first((t) => wears('gandalf', t) !== HOODED);
    const speaks = first((t) => action('gandalf', t) === 'talk', off);
    expect((speaks - off) * scene.durationSeconds, 'he speaks as soon as he is known').toBeLessThan(1);
    expect(at('gandalf', speaks).thought?.en).toContain('Let him go');
    const stirs = first((t) => aloft('bilbo', t) < aloft('bilbo', speaks) - 0.05, speaks);
    expect((stirs - speaks) * scene.durationSeconds, 'his words are heard before Bilbo comes down').toBeGreaterThan(3);
    const down = first((t) => aloft('bilbo', t) < 0.02, speaks);
    expect(down).toBeLessThan(passage('bargain'));
    for (const t of during(down, passage('bargain'))) expect(aloft('bilbo', t), `on his feet at ${t}`).toBeCloseTo(0, 1);
    for (const t of during(down + 0.02, 1)) expect(wears('thorin', t), `Thorin's own hands again at ${t}`).toBe(track('thorin').model);
  });

  it('has Thorin agree and Bilbo go down the rope to the besiegers', () => {
    const agrees = first((t) => action('thorin', t) === 'talk', passage('bargain'));
    const climbs = during(passage('bargain'), passage('host')).filter((t) => {
      const h = feet('bilbo', t) - ground(at('bilbo', t).x, at('bilbo', t).z);
      return h > 0.2 && h < CROWN - 0.15 && at('bilbo', t).z > WALL.z0;
    });
    expect(climbs.length).toBeGreaterThan(0);
    expect(Math.min(...climbs), 'after Thorin agrees').toBeGreaterThan(agrees);
    for (const t of climbs) {
      expect(sunk('sink-rope', t), `the rope hangs at ${t}`).toBe(0);
      expect(at('bilbo', t).x, `on it at ${t}`).toBeCloseTo(ROPE_X, 1);
    }
    expect(sunk('sink-rope', passage('bargain')), 'no rope before he needs it').toBe(1);
    const t = passage('host');
    expect(feet('bilbo', t), 'down in the valley').toBeLessThan(0.3);
    expect(apart(at('bilbo', t), at('gandalf', t)), 'with his friends').toBeLessThan(2);
    expect(sunk('sink-rope', t), 'drawn up after him').toBe(1);
  });

  it('has the party take up their arms again as they go back', () => {
    const taken = first((t) => sunk('sink-weapons', t) === 1, passage('bargain'));
    expect(taken).toBeLessThan(passage('host'));
    const by = [...PARTY.map((id) => at(id, taken)), ...companions().map((a) => crowd(a, taken))].filter((p) => apart(p, ARMS) < 1.4);
    expect(by.length).toBeGreaterThanOrEqual(1);
  });

  it('has Dáin come round the eastern spur at the head of his host, and the camp turn to face him', () => {
    const host = passage('host');
    for (const t of during(0, host)) {
      expect(onTile(at('dain', t)), `Dáin not yet at ${t}`).toBe(false);
      expect(onTile(crowd(dwarfHost(), t)), `his host not yet at ${t}`).toBe(false);
    }
    const t = 0.97;
    const h = crowd(dwarfHost(), t);
    expect(onTile(at('dain', t))).toBe(true);
    expect(onTile(h)).toBe(true);
    // round the spur's end, south of its crest, from the east
    expect(h.x).toBeGreaterThan(1.5);
    expect(h.z).toBeGreaterThan(1.6);
    expect(at('dain', t).x, 'Dáin at its head, west of his host').toBeLessThan(h.x - 0.5);
    for (const a of camp()) {
      const c = crowd(a, t);
      expect(onTile(c), `${a.faction} up`).toBe(true);
      const d = Math.atan2(h.x - c.x, h.z - c.z) - c.heading;
      expect(Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 180 / Math.PI, `${a.faction} faces him`).toBeLessThan(45);
    }
    for (const id of ['bard', 'thranduil', 'bilbo', 'gandalf']) expect(offLook(id, t, h.x, h.z), `${id} turns to him`).toBeLessThan(45);
  });

  it('draws every host at a man’s height, and the companions unarmed', () => {
    for (const a of companions()) {
      expect(a.unarmed, a.faction).toBe(true);
      expect(a.scale, a.faction).toBe(0.8);
    }
    for (const a of hosts()) expect(a.scale, a.faction).toBe(1.85);
    expect(camp().map((a) => a.faction).sort()).toEqual(['elves-of-mirkwood', 'men-of-lake-town']);
    expect(dwarfHost()).toBeDefined();
  });

  /** Every crowd figure at t, where the stage stands it. */
  function crowdFigures() {
    const seed = [...scene.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 97;
    const factions = new Map(built.index.factions.map((f) => [f.id, f]));
    const made = createArmies(scene.armies!, factions, tile, seed, { banners: false });
    // one mesh of bodies per army, first of its own meshes
    const bodies: THREE.InstancedMesh[] = [];
    let next = 0;
    for (const a of scene.armies!) {
      bodies.push(made.group.children[next] as THREE.InstancedMesh);
      next += createArmies([a], factions, tile, seed, { banners: false }).group.children.length;
    }
    const matrix = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion();
    return (t: number) => {
      made.update(t, 0);
      return bodies.flatMap((mesh, army) => Array.from({ length: mesh.count }, (_, k) => {
        mesh.getMatrixAt(k, matrix);
        matrix.decompose(p, q, s);
        return { army, k, x: p.x, y: p.y, z: p.z, seen: s.x > 0 && Math.max(Math.abs(p.x), Math.abs(p.z)) < 7 };
      }).filter((f) => f.seen));
    };
  }

  it('has no crowd figure inside another, or inside anybody named', () => {
    const at_ = crowdFigures();
    const worst = new Map<string, string>();
    const note = (who: string, d: number, t: number) => {
      if (d < 0.4 && !worst.has(who)) worst.set(who, `${who}: ${d.toFixed(2)} at ${t}`);
    };
    for (const t of during(0, 1).filter((_, i) => i % 2 === 0)) {
      const figures = at_(t);
      const named = scene.tracks.map((k) => k.characterId).filter((id) => onTile(at(id, t)));
      figures.forEach((a, i) => {
        for (const b of figures.slice(i + 1)) note(`army ${a.army} and army ${b.army}`, Math.hypot(a.x - b.x, a.z - b.z), t);
        for (const id of named) {
          if (Math.abs(feet(id, t) - a.y) < 0.8) note(`army ${a.army} and ${id}`, Math.hypot(a.x - at(id, t).x, a.z - at(id, t).z), t);
        }
      });
    }
    expect([...worst.values()]).toEqual([]);
  });

  it('turns every crowd at a marching pace, never in one frame', () => {
    const wrong: string[] = [];
    for (const [n, a] of scene.armies!.entries()) {
      let was = crowd(a, 0).heading, fastest = 0, when = 0;
      for (let i = 1; i <= 4000; i++) {
        const is = crowd(a, i / 4000).heading;
        const rate = (Math.abs(Math.atan2(Math.sin(is - was), Math.cos(is - was))) * 180 / Math.PI) / (scene.durationSeconds / 4000);
        if (rate > fastest) { fastest = rate; when = i / 4000; }
        was = is;
      }
      if (fastest > 100) wrong.push(`army ${n} (${a.faction}) turns at ${fastest.toFixed(0)}°/s at ${when}`);
    }
    expect(wrong).toEqual([]);
  });

  it('keeps every host out of the river', () => {
    const seed = [...scene.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 97;
    const factions = new Map(built.index.factions.map((f) => [f.id, f]));
    const made = createArmies(scene.armies!, factions, tile, seed, { banners: false });
    const matrix = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion();
    const wet = new Set<string>();
    for (const t of during(0, 1).filter((_, i) => i % 8 === 0)) {
      made.update(t, 0);
      for (const mesh of made.group.children as THREE.InstancedMesh[]) {
        for (let k = 0; k < mesh.count; k++) {
          mesh.getMatrixAt(k, matrix);
          matrix.decompose(p, q, s);
          if (s.x <= 0) continue;
          for (let i = 1; i < RIVER.length; i++) {
            const [ax, az] = RIVER[i - 1], [bx, bz] = RIVER[i];
            const u = Math.min(1, Math.max(0, ((p.x - ax) * (bx - ax) + (p.z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
            if (Math.hypot(p.x - ax - (bx - ax) * u, p.z - az - (bz - az) * u) < 0.4) wet.add(`(${p.x.toFixed(1)}, ${p.z.toFixed(1)}) at ${t.toFixed(3)}`);
          }
        }
      }
    }
    expect([...wet].slice(0, 8)).toEqual([]);
  });

  it('turns from day to a dull early morning as the host comes', () => {
    const light = (t: number) => lightAt(scene.light, t);
    for (const t of [0, passage('fury'), passage('bargain'), passage('host') - 0.03]) expect(light(t).sunIntensity, `${t}`).toBeCloseTo(LIGHTS.day.sunIntensity);
    for (const t of [passage('host') + 0.02, 1]) expect(light(t).sunIntensity, `${t}`).toBeCloseTo(LIGHTS.dawn.sunIntensity);
  });

  it('can be read muted and has nobody standing in anybody', () => {
    expectReadable(scene);
    expectNoCrowding(scene, undefined, (x, z) => ground(x, z));
  });

  it('has nobody march on the spot, and ties no moment to a looping clip', () => {
    expectNoMarkingTime(scene);
    expectNoTiedLoops(scene);
  });
});

/**
 * The scene has no recording, so what a take would do to it is estimated from the Gathering's, read
 * by the same Third Age narrator: its words a second over the passages that still read as written.
 * The narrator's own takes run from about 2 to 2.9 words a second, so walks are held over that too.
 */
function estimatedClock(lang: Lang, even?: number): EventClock {
  const events = path.join(root, 'content/events/third-age');
  const dir = path.join(events, '2941-11-5-the-gathering-of-the-clouds');
  const take = YAML.parse(fs.readFileSync(path.join(dir, 'audio', `${lang}.yaml`), 'utf8')) as {
    duration: number; starts: Record<string, number>; passages: Record<string, string>;
  };
  const written = YAML.parse(fs.readFileSync(path.join(dir, 'narration.yaml'), 'utf8')) as ({ id: string } & Passage['text'])[];
  const words = (text: string) => text.split(/\s+/).length;
  const taken = (id: string) => {
    const from = take.starts[id]!;
    return Math.min(take.duration, ...Object.values(take.starts).filter((s) => s > from)) - from;
  };
  const same = written.filter((p) => take.passages[p.id] === passageHash({ id: p.id, text: p }, lang));
  const rate = even ?? same.reduce((n, p) => n + words(passageText({ id: p.id, text: p }, lang)), 0) / same.reduce((n, p) => n + taken(p.id), 0);
  const starts: number[] = [];
  let duration = 0;
  for (const n of scene.narration) {
    starts.push(duration);
    duration += words(n.text[lang]!) / rate;
  }
  return new EventClock({ ...scene, audioFiles: { [lang]: { src: '', starts, duration } } }, lang);
}

describe('the parley at the Gate, on every clock it can be told on', () => {
  const clocks = (): [string, EventClock][] => [['muted', new EventClock(scene, null)],
    ...LANGS.map((l): [string, EventClock] => [l, estimatedClock(l)])];
  /** The slowest and fastest a narrator's take runs: a walk is linear in the rate, so the ends hold all between. */
  const rates = (): [string, EventClock][] => LANGS.flatMap((l) => [2, 2.9].map((r): [string, EventClock] => [`${l} at ${r} words/s`, estimatedClock(l, r)]));

  it('walks at a walking pace, passage by passage', () => {
    const METRES = 1.05 / 0.82;
    const wrong: string[] = [];
    for (const k of scene.tracks) {
      for (let i = 1; i < k.keyframes.length; i++) {
        const a = k.keyframes[i - 1]!, b = k.keyframes[i]!;
        const mid = samplePose(k, (a.t + b.t) / 2);
        if (!mid.moving || (mid.action !== 'walk' && mid.action !== 'run') || !(onTile(a) || onTile(b))) continue;
        const cuts = [a.t, ...scene.narration.map((n) => n.t).filter((t) => t > a.t && t < b.t), b.t];
        const band = mid.action === 'run' ? [1.6, 4.5] : [1, 1.6];
        for (const [name, clock] of [...clocks(), ...rates()]) {
          cuts.slice(1).forEach((to, c) => {
            const speed = (apart(b, a) * METRES * ((to - cuts[c]!) / (b.t - a.t))) / (clock.secondsAt(to) - clock.secondsAt(cuts[c]!));
            if (!(speed >= band[0]! && speed <= band[1]!)) wrong.push(`${k.characterId} ${a.t}-${b.t} (${name}): ${speed.toFixed(2)} m/s`);
          });
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  let models: Record<'thorin' | 'bilbo', Model>;
  beforeAll(async () => {
    models = { thorin: await loadCharacter('thorin', 'thorin-seize'), bilbo: await loadCharacter('bilbo', 'bilbo-held') };
  });

  /** A figure's vertices where the stage draws them at t: its clip at the frame that clock reaches. */
  function drawn(id: 'thorin' | 'bilbo', t: number, seconds: number) {
    const p = at(id, t), h = headingAt(track(id), t, seconds), tall = FIGURE_HEIGHT * scaleOf(id);
    const clip = models[id].clips.find((c) => c.name === p.action)!;
    const phase = clipAt(track(id), t, seconds, clip.duration, p.action as 'talk')!.phase;
    const y = feet(id, t), c = Math.cos(h), s = Math.sin(h);
    return posedBy(models[id], p.action!, phase).all.map((v) => ({
      bone: v.bone,
      p: new THREE.Vector3(p.x + tall * (v.p.x * c + v.p.z * s), y + tall * v.p.y, p.z + tall * (v.p.z * c - v.p.x * s)),
    }));
  }

  it('has both of Thorin’s palms on Bilbo all the while he holds him out', () => {
    // once he is up: the lift and the setting down take a fraction of a second each
    const held = during(passage('fury'), passage('gandalf') + 0.1).filter((t) => aloft('bilbo', t) >= 0.38 && at('bilbo', t).z > WALL.z1);
    expect(held.length).toBeGreaterThan(0);
    const loose: string[] = [];
    for (const [name, clock] of clocks()) {
      for (const t of held.filter((_, i) => i % 12 === 0)) {
        const bilbo = drawn('bilbo', t, clock.duration);
        const thorin = drawn('thorin', t, clock.duration);
        for (const hand of ['hand.L', 'hand.R']) {
          let near = Infinity;
          for (const v of thorin.filter((v) => v.bone === hand.replace('.', ''))) for (const b of bilbo) near = Math.min(near, b.p.distanceTo(v.p));
          if (!(near < 0.07)) loose.push(`${name} at ${t}: ${hand} ${near.toFixed(2)} off`);
        }
      }
    }
    expect(loose.slice(0, 8)).toEqual([]);
  });
});

describe('the parley at the Gate, seen', () => {
  // What each passage names, at the moments it is told.
  const HELD: [number, string[]][] = [
    [0.01, ['bard', 'thranduil', 'gandalf']],
    [0.1, ['bard', 'thranduil', 'gandalf', 'thorin']],
    [0.17, ['bard', 'gandalf', 'thorin']],
    [0.24, ['gandalf', 'thorin', 'bard']],
    [0.34, ['gandalf', 'thorin']],
    [0.39, ['thorin', 'bilbo']],
    [0.45, ['thorin', 'bilbo']],
    [0.49, ['thorin', 'bilbo']],
    [0.52, ['gandalf', 'thorin', 'bilbo']],
    [0.58, ['gandalf', 'thorin', 'bilbo']],
    [0.65, ['thorin', 'bilbo']],
    [0.72, ['bilbo']],
    [0.8, ['bilbo', 'gandalf']],
    [0.9, ['dain', 'bard']],
    [1, ['dain', 'bard', 'thranduil']],
  ];

  it.each(HELD)('holds them at t = %s on a monitor and a phone', (t, ids) => {
    expectInFrame(scene, t, ids);
    expectOnPhone(scene, t, ids);
  });

  it('has Dáin’s host in the shot once it has come', () => {
    for (const t of [0.93, 0.97, 1]) {
      const h = crowd(dwarfHost(), t);
      const shot = framingAt(scene.camera, t)!;
      expect(Math.max(Math.abs(h.x - shot.x), Math.abs(h.z - shot.z)), `host at ${t}`).toBeLessThan(shot.width / 2);
    }
  });

  it('has Gandalf whole on a phone as the hood comes off', () => {
    const off = first((t) => wears('gandalf', t) !== HOODED);
    for (const t of [off - 0.002, off, off + 0.002]) expectOnPhone(scene, t, ['gandalf']);
  });

  // The app's own layout at 1280x800 (src/style.css): the stage starts right of the sidebar, the
  // event's card floats over it and the caption, three lines of it, begins about 590 px down.
  const CAPTION_TOP = 590;
  /** Where a point of the tile is on that screen at t. */
  const onDesk = (t: number, sidebar: number) => {
    const shot = framingAt(scene.camera, t)!;
    const ppu = (400 * zoomForShot(shot, (1280 - sidebar) / 800)) / HALF_HEIGHT;
    return (x: number, y: number, z: number) => ({
      ppu,
      x: sidebar + (1280 - sidebar) / 2 + ((x - shot.x - (z - shot.z)) / Math.SQRT2) * ppu,
      y: 400 - (-(x - shot.x + z - shot.z) / Math.sqrt(6) + (y - 0.9) * Math.sqrt(2 / 3)) * ppu,
    });
  };
  const desks = [['open', 380], ['closed', 76]] as const;
  it.each(desks)('keeps Thorin and Bilbo clear of the event card at the seizing, sidebar %s', (_name, sidebar) => {
    const card = { left: sidebar + 20, right: sidebar + 340, top: 68, bottom: 250 };
    for (const t of during(passage('fury'), passage('bargain'))) {
      const screen = onDesk(t, sidebar);
      for (const id of ['thorin', 'bilbo']) {
        const p = at(id, t);
        const { x, ppu, y: foot } = screen(p.x, feet(id, t), p.z);
        const head = screen(p.x, feet(id, t) + FIGURE_HEIGHT * scaleOf(id), p.z).y;
        const half = (FIGURE_HEIGHT * scaleOf(id) * 0.25) * ppu;
        const clear = x - half > card.right || x + half < card.left || head > card.bottom || foot < card.top;
        expect(clear, `${id} is behind the card at ${t}: x ${x.toFixed(0)}, y ${head.toFixed(0)} to ${foot.toFixed(0)}`).toBe(true);
        expect(x - half, `${id} is past the sidebar at ${t}`).toBeGreaterThan(sidebar);
      }
    }
  });

  it.each(desks)('keeps Dáin’s host above the caption, sidebar %s', (_name, sidebar) => {
    const factions = new Map(built.index.factions.map((f) => [f.id, f]));
    const made = createArmies([dwarfHost()], factions, tile, 0, { banners: false });
    const matrix = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion();
    for (const t of [0.93, 0.97, 1]) {
      made.update(t, 0);
      const screen = onDesk(t, sidebar);
      let low = 0, left = 1280, right = 0;
      for (const mesh of made.group.children as THREE.InstancedMesh[]) {
        for (let k = 0; k < mesh.count; k++) {
          mesh.getMatrixAt(k, matrix);
          matrix.decompose(p, q, s);
          if (s.x <= 0) continue;
          const at_ = screen(p.x, ground(p.x, p.z), p.z);
          low = Math.max(low, at_.y); left = Math.min(left, at_.x); right = Math.max(right, at_.x);
        }
      }
      expect(low, `the lowest feet at ${t}`).toBeLessThan(CAPTION_TOP);
      expect(left, `past the sidebar at ${t}`).toBeGreaterThan(sidebar);
      expect(right, `past the right edge at ${t}`).toBeLessThan(1280);
    }
  });

  it.each(desks)('keeps Gandalf from behind anybody once the party has gone back, sidebar %s', (_name, sidebar) => {
    for (const t of during(0.75, 1)) {
      const screen = onDesk(t, sidebar);
      const box = (p: { x: number; z: number }, foot: number, tall: number) => {
        const a = screen(p.x, foot, p.z);
        return { left: a.x - 0.2 * tall * a.ppu, right: a.x + 0.2 * tall * a.ppu, top: screen(p.x, foot + tall, p.z).y, bottom: a.y, near: p.x + p.z };
      };
      const g = box(at('gandalf', t), feet('gandalf', t), FIGURE_HEIGHT * scaleOf('gandalf'));
      const others = [
        ...PARTY.concat('bilbo', 'dain').filter((id) => id !== 'gandalf' && onTile(at(id, t))).map((id) => ({ id, ...box(at(id, t), feet(id, t), FIGURE_HEIGHT * scaleOf(id)) })),
        ...companions().map((a, n) => ({ id: `companion ${n}`, ...box(crowd(a, t), ground(crowd(a, t).x, crowd(a, t).z), 0.6) })),
      ];
      for (const o of others.filter((o) => o.near > g.near)) {
        const over = Math.max(0, Math.min(o.right, g.right) - Math.max(o.left, g.left)) * Math.max(0, Math.min(o.bottom, g.bottom) - Math.max(o.top, g.top));
        expect(over / ((g.right - g.left) * (g.bottom - g.top)), `${o.id} stands before him at ${t}`).toBeLessThan(0.15);
      }
    }
  });

  it('closes in on a phone while Bilbo is held', () => {
    for (const t of during(passage('fury') + 0.03, passage('gandalf'))) expect(framingAt(scene.camera, t)!.portrait, `${t}`).toBeLessThanOrEqual(3.6);
  });
});
