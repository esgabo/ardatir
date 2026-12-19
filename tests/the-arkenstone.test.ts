// "A Thief in the Night" (#303; The Hobbit ch. 16), read as the site reads it: the camp keeps watch
// among the ruins of Dale, Bilbo waits with the stone at the far edge, comes through the dark unseen,
// is stopped by the sentries and led to Bard and the Elvenking, sets the Arkenstone on the low stone,
// is praised and asked to stay, and on the way out an old man gets up from beside a tent: Gandalf.
// Read from the real staging and the packed kit (scripts/models/blender/dale.py).

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { LANGS, type Army, type EventDetail, type Lang, type Track } from '../src/data/types.ts';
import { captionCut, EventClock } from '../src/eventClock.ts';
import { armyHeadings, sampleArmy } from '../src/scene/armies.ts';
import { dressedArmies, everyone, placed, solids } from './helpers/crowd.ts';
import { groundHeight } from '../src/scene/diorama.ts';
import { framingAt, HALF_HEIGHT, zoomForShot } from '../src/scene/framing.ts';
import { gradeFor, graded } from '../src/scene/grade.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { lightAt, type Light } from '../src/scene/lighting.ts';
import { parseModel } from '../src/scene/models.ts';
import { FIGURE_HEIGHT, sitY } from '../src/scene/seats.ts';
import { headingAt, modelAt, onTile, poseHeight, samplePose, unseenAt } from '../src/timeline.ts';
import {
  expectInFrame, expectNoCrowding, expectNoMarkingTime, expectNoTiedLoops, expectOnPhone, expectReadable, oldTakeClock,
} from './helpers/scene.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'the-arkenstone') as EventDetail;

// The tile's own numbers (scripts/models/blender/dale.py).
const FIRE = { x: -1.4, z: 0.4 };
const WATCH_FIRES = [{ x: 2.0, z: -3.9 }, { x: -4.9, z: 0.1 }, { x: -0.9, z: 4.1 }];
const STONE = { x: -2.3, z: 1.7, top: 0.3 };
const TENT_SEAT = { x: -0.35, z: -3.75, top: 0.32 };
const TENTS = [{ x: -4.6, z: -3.4 }, { x: -1.65, z: -3.95 }];          // the Elvenking's and Bard's

const CLOAKED = 'data/models/characters/gandalf/gandalf-cloaked.glb';
const HOLDING = 'data/models/characters/bilbo/bilbo-stone.glb';

const SAMPLES = Array.from({ length: 2001 }, (_, i) => i / 2000);
const COARSE = SAMPLES.filter((_, i) => i % 4 === 0);
const during = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t <= to);
const first = (is: (t: number) => boolean, from = 0) => SAMPLES.find((t) => t >= from && is(t)) ?? NaN;
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const scaleOf = (id: string) => built.index.characters.find((c) => c.id === id)!.scale ?? 1;
const track = (id: string) => scene.tracks.find((t) => t.characterId === id) as Track;
const at = (id: string, t: number) => samplePose(track(id), t);
const wears = (id: string, t: number) => modelAt(track(id), t) ?? track(id).model;
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const unseen = (t: number) => unseenAt(track('bilbo'), t, scene.durationSeconds);
const sunk = (part: string, t: number) => kitAt(scene.kit, t).get(part) ?? 0;
/** How far a figure's facing is off the way to a point, in degrees. */
const offLook = (id: string, t: number, to: { x: number; z: number }) => {
  const p = at(id, t);
  const d = Math.atan2(to.x - p.x, to.z - p.z) - headingAt(track(id), t, scene.durationSeconds);
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 180 / Math.PI;
};
/** The first moment a figure says (or thinks) the line that has `words` in it. */
const said = (id: string, words: string) => {
  const k = track(id).keyframes.find((f) => f.thought?.en.includes(words));
  if (!k) throw new Error(`${id} never thinks "${words}"`);
  return k.t;
};

/** The three clocks the scene can play on: muted (read in either language) and each take’s. */
const CLOCKS: [string, Lang, () => EventClock][] = [
  ...LANGS.map((l): [string, Lang, () => EventClock] => [`muted ${l}`, l, () => new EventClock(scene, null)]),
  ...LANGS.map((l): [string, Lang, () => EventClock] => [`take ${l}`, l, () => (scene.audioFiles[l] ? new EventClock(scene, l) : oldTakeClock(scene, l))]),
];
/** The first moment the caption, as the app reveals it, has begun on `words` in passage `id`. */
const told = (clock: EventClock, lang: Lang, id: string, words: string) => {
  const n = scene.narration.find((p) => p.id === id)!;
  const text = n.text[lang]!;
  const from = text.indexOf(words);
  if (from < 0) throw new Error(`passage ${id} (${lang}) never says "${words}"`);
  return first((t) => {
    const seg = clock.segmentAt(clock.secondsAt(t));
    return seg?.segment.id === id && captionCut(text, seg.progress) > from;
  }, n.t);
};

const headings = new Map<Army, ReturnType<typeof armyHeadings>>();
const crowd = (a: Army, t: number) => {
  if (!headings.has(a)) headings.set(a, armyHeadings(a));
  return sampleArmy(a, t, headings.get(a)!);
};
const sentries = () => scene.armies ?? [];

let tile: THREE.Group;
let solid: THREE.Mesh[] = [];
const ground = (x: number, z: number) => groundHeight(tile, x, z);
const material = (m: THREE.Object3D) => ((m as THREE.Mesh).material as THREE.Material).name;
const under = (o: THREE.Object3D, name: string): boolean => o.name === name || (!!o.parent && under(o.parent, name));

beforeAll(async () => {
  const bytes = fs.readFileSync(path.join(root, 'assets/kits/dale/dale-camp.glb'));
  tile = new THREE.Group();
  tile.add((await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene);
  tile.updateMatrixWorld(true);
  // What stands and could be walked into: not the ground, nor the parts this scene never shows.
  tile.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !['terrain', 'walk', 'plinth', 'river', 'sink-after', 'sink-blanket'].some((n) => under(o, n)) && !/^(leaf|moss)/.test(material(o))) solid.push(mesh);
  });
});

/** How high the kit stands over the ground anywhere within `r` of (x, z). */
const stood = new Map<string, number>();
function standing(x: number, z: number, r: number, t: number): number {
  // Most of the camp stands still: the rays are cast once for each spot.
  const key = `${x.toFixed(3)},${z.toFixed(3)},${r},${sunk('sink-arkenstone', t) >= 1}`;
  let top = stood.get(key);
  if (top === undefined) stood.set(key, top = castDown(x, z, r, t));
  return top;
}

function castDown(x: number, z: number, r: number, t: number): number {
  const meshes = solid.filter((m) => !(sunk('sink-arkenstone', t) >= 1 && under(m, 'sink-arkenstone')) && !(under(m, 'cover-tent') && x < 2.5));
  const ray = new THREE.Raycaster();
  let top = 0;
  for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r * 0.7, r * 0.7], [-r * 0.7, -r * 0.7], [r * 0.7, -r * 0.7], [-r * 0.7, r * 0.7]]) {
    const base = ground(x + dx!, z + dz!);
    ray.set(new THREE.Vector3(x + dx!, base + 1.0, z + dz!), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObjects(meshes, false)[0];
    if (hit) top = Math.max(top, hit.point.y - base);
  }
  return top;
}

/** Every sentry figure at t, where the stage stands it. */
function sentryFigures() {
  const seed = [...scene.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 97;
  const factions = new Map(built.index.factions.map((f) => [f.id, f]));
  const made = dressedArmies(sentries(), factions, tile, seed, { banners: false });
  return (t: number) => {
    made.update(t, 0);
    return sentries().flatMap((_, army) => {
      const { position: p, scale: s } = placed(made.figures(army)[0]!);
      return s.x > 0 ? [{ army, x: p.x, y: p.y, z: p.z }] : [];
    });
  };
}

describe('a thief in the night, passage by passage', () => {
  it('opens on the camp keeping watch, Bard and the Elvenking by the fire and a sentry at each watch fire', () => {
    for (const id of ['bard', 'thranduil']) {
      expect(onTile(at(id, 0)), id).toBe(true);
      expect(apart(at(id, 0), FIRE), `${id} by the fire`).toBeLessThan(2.2);
    }
    expect(during(0, passage('stone')).some((t) => at('bard', t).action === 'talk')).toBe(true);
    for (const fire of WATCH_FIRES) {
      expect(sentries().some((a) => apart(crowd(a, 0), fire) < 1.3), `a sentry by the fire at ${fire.x},${fire.z}`).toBe(true);
    }
    // a siege is not a muster: every sentry is one man or elf, at a man's height (a single figure is drawn at 2.4 times a crowd's)
    for (const a of sentries()) {
      expect(a.size, a.faction).toBe('one');
      expect(a.scale, a.faction).toBe(0.8);
      expect(['men-of-lake-town', 'elves-of-mirkwood']).toContain(a.faction);
    }
    expect(new Set(sentries().map((a) => a.faction)).size).toBe(2);
  });

  it('has Bilbo at the far edge with the stone in his hands while the words speak of it, and nobody else near him', () => {
    for (const t of during(passage('stone') + 0.02, passage('night'))) {
      const p = at('bilbo', t);
      expect(onTile(p), `on the tile at ${t}`).toBe(true);
      expect(p.z, `at the far edge at ${t}`).toBeLessThan(-5.5);
      expect(wears('bilbo', t), `the stone at ${t}`).toBe(HOLDING);
      expect(unseen(t), `${t}`).toBe(0);
      for (const a of sentries()) expect(apart(crowd(a, t), p), `no sentry at ${t}`).toBeGreaterThan(2);
    }
    // during the siege he is at the Mountain, off the tile
    for (const t of during(0, passage('stone') - 0.02)) expect(onTile(at('bilbo', t)), `${t}`).toBe(false);
  });

  it('has him slip the ring on, come unseen through the dark, and take it off when the sentries stop him', () => {
    const on = first((t) => unseen(t) > 0.99, passage('night'));
    expect(on, 'as the passage says').toBeLessThan(passage('night') + 0.04);
    const off = first((t) => unseen(t) < 0.01, on);
    expect(off).toBeGreaterThan(on + 0.04);
    expect(off).toBeLessThan(passage('gift'));
    // he has walked a long way unseen: from the far edge, down past the tents
    expect(at('bilbo', off).z - at('bilbo', on).z, 'how far south').toBeGreaterThan(3);
    expect(sentries().filter((a) => apart(crowd(a, off), at('bilbo', off)) < 1.6).length, 'sentries at hand').toBeGreaterThanOrEqual(2);
    // unseen or not, he is in the dark, not inside a tent
    for (const t of during(on, off)) for (const tent of TENTS) expect(apart(at('bilbo', t), tent), `${t}`).toBeGreaterThan(1);
  });

  it.each(CLOCKS)('puts the Ring on as the words say he slips it on (%s)', (_name, lang, clock) => {
    const c = clock();
    const slips = told(c, lang, 'night', lang === 'en' ? 'he slipped' : 'se puso');
    const goes = first((t) => unseen(t) > 0.01, passage('night') - 0.05);
    expect(c.secondsAt(goes) - c.secondsAt(slips), 'not before it is told, nor long after').toBeGreaterThanOrEqual(0);
    expect(c.secondsAt(goes) - c.secondsAt(slips)).toBeLessThan(1.5);
  });

  it.each(CLOCKS)('gives the Elvenking’s offer time to be seen (%s)', (_name, _lang, clock) => {
    const c = clock();
    const asks = said('thranduil', 'Stay with us');
    const ends = first((t) => at('thranduil', t).action !== 'talk', asks);
    expect(c.secondsAt(ends) - c.secondsAt(asks)).toBeGreaterThan(2.9);
  });

  it('brings him before Bard and the Elvenking with two sentries, to set the stone on the low stone', () => {
    const set = first((t) => sunk('sink-arkenstone', t) === 0);
    expect(sunk('sink-arkenstone', 0), 'nothing on the stone yet').toBe(1);
    expect(set).toBeGreaterThan(passage('gift'));
    expect(set).toBeLessThan(passage('gandalf') - 0.06);
    // it is in his hands until the instant it is on the stone, and he is crouched over it
    expect(wears('bilbo', set - 0.002)).toBe(HOLDING);
    expect(at('bilbo', set - 0.002).action).toBe('hide');
    expect(wears('bilbo', set + 0.002)).toBe(track('bilbo').model);
    expect(apart(at('bilbo', set), STONE), 'within reach of the stone').toBeLessThan(0.55);
    expect(offLook('bilbo', set - 0.002, STONE)).toBeLessThan(20);
    for (const id of ['bard', 'thranduil']) {
      expect(apart(at(id, set), STONE), `${id} by the stone`).toBeLessThan(1.3);
      expect(offLook(id, set + 0.01, STONE), `${id} looks at it`).toBeLessThan(35);
    }
    expect(sentries().filter((a) => apart(crowd(a, set), at('bilbo', set)) < 2.2).length, 'the escort stands by').toBeGreaterThanOrEqual(2);
    for (const t of during(set, 1)) expect(sunk('sink-arkenstone', t), `${t}`).toBe(0);
  });

  it('has the Elvenking ask him to stay, Bilbo refuse, and only then turn to go', () => {
    const asks = said('thranduil', 'Stay with us');
    const refuses = said('bilbo', 'my friends');
    const leaves = first((t) => at('bilbo', t).moving, refuses);
    expect(asks).toBeLessThan(refuses);
    expect(refuses).toBeLessThan(leaves);
    expect(leaves).toBeGreaterThan(passage('gandalf'));
    expect(at('thranduil', asks).action).toBe('talk');
    expect(at('bilbo', refuses).action).toBe('talk');
    expect(offLook('bilbo', refuses + 0.005, at('thranduil', refuses))).toBeLessThan(35);
  });

  it('has an old man sit by Bard’s tent, cloaked, and get up only as Bilbo is led past him', () => {
    const rises = first((t) => at('gandalf', t).action !== 'sit');
    expect(rises).toBeGreaterThan(passage('gandalf'));
    expect(apart(at('bilbo', rises), at('gandalf', rises)), 'as Bilbo comes to him').toBeLessThan(2);
    for (const t of during(0, rises - 0.001)) {
      const p = at('gandalf', t);
      expect(apart(p, TENT_SEAT), `on the stump at ${t}`).toBeLessThan(0.05);
      expect(p.y, `seated at ${t}`).toBeCloseTo(sitY(TENT_SEAT.top, 'tallfolk', scaleOf('gandalf')), 2);
      expect(wears('gandalf', t), `${t}`).toBe(CLOAKED);
    }
    // he is Gandalf the instant he speaks, and not before
    const speaks = said('gandalf', 'Well done');
    expect(speaks).toBeGreaterThan(rises);
    expect(wears('gandalf', speaks - 0.002)).toBe(CLOAKED);
    for (const t of during(speaks, 1)) expect(wears('gandalf', t), `${t}`).toBe(track('gandalf').model);
    expect(offLook('gandalf', speaks + 0.005, at('bilbo', speaks))).toBeLessThan(25);
    expect(at('bilbo', speaks + 0.005).moving, 'Bilbo stops to hear him').toBe(false);
    expect(offLook('bilbo', speaks + 0.02, at('gandalf', speaks))).toBeLessThan(35);
  });

  it('has the two of them side by side as they speak, neither in front of the other', () => {
    // across the screen is x - z (the camera looks from the south-east)
    for (const t of during(said('gandalf', 'Well done'), said('bilbo', 'Bombur'))) {
      const g = at('gandalf', t), b = at('bilbo', t);
      expect(Math.abs((b.x - b.z - (g.x - g.z)) / Math.SQRT2), `${t}`).toBeGreaterThan(0.45);
    }
  });

  it('takes him back to the far edge, and he leaves', () => {
    const says = said('bilbo', 'Bombur');
    expect(says).toBeGreaterThanOrEqual(passage('back'));
    const goes = first((t) => at('bilbo', t).moving, says);
    expect(goes).toBeGreaterThan(says);
    const gone = first((t) => !onTile(at('bilbo', t)), goes);
    expect(gone).toBeLessThanOrEqual(1);
    expect(at('bilbo', gone).z, 'by the far edge').toBeLessThan(-6.5);
    // an escort goes with him as far as the gate
    expect(sentries().some((a) => crowd(a, gone).z < -5), 'somebody sees him off').toBe(true);
  });

  it.each(CLOCKS)('has him go only once his reason is told, and climbing out as the words take him back (%s)', (_name, lang, clock) => {
    const c = clock();
    const why = told(c, lang, 'back', lang === 'en' ? 'Bombur to wake' : 'despertar a Bombur');
    const back = told(c, lang, 'back', lang === 'en' ? 'So back up' : 'Así que');
    const goes = first((t) => at('bilbo', t).moving, said('bilbo', 'Bombur'));
    const gone = first((t) => !onTile(at('bilbo', t)), goes);
    expect(goes, 'not before he has a reason to').toBeGreaterThan(why);
    for (const t of [back, back + 0.02]) {
      expect(at('bilbo', t).moving, `on his way at ${t}`).toBe(true);
      expectInFrame(scene, t, ['bilbo']);
      expectOnPhone(scene, t, ['bilbo']);
    }
    expect(c.secondsAt(gone) - c.secondsAt(back), 'still in sight while it is said').toBeGreaterThan(2.5);
    expect(gone, 'and gone by the end').toBeLessThanOrEqual(1);
  });

  // He set off most of a second before the words had him climb down (#313).
  it.each(CLOCKS)('starts for the camp as the rope is told, not before (%s)', (_name, lang, clock) => {
    const c = clock();
    const rope = told(c, lang, 'night', lang === 'en' ? 'climbed down' : 'bajó');
    const goes = first((t) => at('bilbo', t).moving, passage('night'));
    const late = c.secondsAt(goes) - c.secondsAt(rope);
    expect(late, `seconds after the rope is told`).toBeGreaterThanOrEqual(-0.1);
    expect(late, 'and not long after').toBeLessThan(1.5);
  });

  it('keeps every line ahead of what it brings about, on the muted clock and on each take’s', () => {
    const set = first((t) => sunk('sink-arkenstone', t) === 0);
    const pairs: [string, number, number][] = [
      ['“take me to Bard” before he is led off', said('bilbo', 'Take me to Bard'), first((t) => at('bilbo', t).moving, said('bilbo', 'Take me to Bard'))],
      ['“take it” before the stone is down', said('bilbo', 'Take it'), set],
      ['the offer before the refusal', said('thranduil', 'Stay with us'), said('bilbo', 'my friends')],
      ['the refusal before he goes', said('bilbo', 'my friends'), first((t) => at('bilbo', t).moving, said('bilbo', 'my friends'))],
      ['“well done” before he is led on', said('gandalf', 'Well done'), first((t) => at('bilbo', t).moving, said('gandalf', 'Well done'))],
      ['“Bombur” before he leaves', said('bilbo', 'Bombur'), first((t) => at('bilbo', t).moving, said('bilbo', 'Bombur'))],
    ];
    const clocks: [string, EventClock][] = [['muted', new EventClock(scene, null)],
      ...LANGS.map((l): [string, EventClock] => [l, scene.audioFiles[l] ? new EventClock(scene, l) : oldTakeClock(scene, l)])];
    for (const [name, clock] of clocks) {
      for (const [what, line, deed] of pairs) {
        expect(clock.secondsAt(deed) - clock.secondsAt(line), `${what} (${name})`).toBeGreaterThan(2);
      }
    }
  });
});

describe('a thief in the night, on the camp as built', () => {
  it('has nobody walk through a fire, a tent, a wall or the stone', () => {
    const at_ = sentryFigures();
    const wrong = new Map<string, string>();
    const note = (who: string, why: string, t: number) => { if (!wrong.has(who + why)) wrong.set(who + why, `${who} ${why} at ${t}`); };
    for (const t of COARSE) {
      const figures = [
        // somebody getting up is still over what they sat on for their first step
        ...scene.tracks.map((k) => ({ who: k.characterId, ...at(k.characterId, t), sits: at(k.characterId, t).action === 'sit'
          || k.keyframes.some((f, i) => f.action === 'sit' && t >= f.t && t <= (k.keyframes[i + 1]?.t ?? 1)) })),
        ...at_(t).map((f) => ({ who: `sentry ${f.army}`, x: f.x, z: f.z, sits: false })),
      ].filter((f) => onTile(f) && Math.abs(f.x) < 6.9 && Math.abs(f.z) < 6.9);
      for (const f of figures) {
        if (apart(f, FIRE) < 0.75) note(f.who, 'is in the great fire', t);
        if (WATCH_FIRES.some((w) => apart(f, w) < 0.55)) note(f.who, 'is in a watch fire', t);
        if (f.sits) continue;
        const h = standing(f.x, f.z, 0.14, t);
        if (h > 0.14) note(f.who, `has something ${h.toFixed(2)} high through it (${f.x.toFixed(2)}, ${f.z.toFixed(2)})`, t);
      }
    }
    expect([...wrong.values()]).toEqual([]);
  });

  it('has the stump Gandalf sits on, at his seat’s height, clear of the way', () => {
    expect(standing(TENT_SEAT.x, TENT_SEAT.z, 0.04, 0)).toBeCloseTo(TENT_SEAT.top, 1);
  });

  it('has no sentry inside another, or inside anybody named', () => {
    const at_ = sentryFigures();
    const worst = new Map<string, string>();
    const note = (who: string, d: number, t: number) => { if (d < 0.42 && !worst.has(who)) worst.set(who, `${who}: ${d.toFixed(2)} at ${t}`); };
    for (const t of SAMPLES) {
      const figures = at_(t);
      const named = scene.tracks.map((k) => k.characterId).filter((id) => onTile(at(id, t)));
      figures.forEach((a, i) => {
        for (const b of figures.slice(i + 1)) note(`sentry ${a.army} and sentry ${b.army}`, apart(a, b), t);
        for (const id of named) note(`sentry ${a.army} and ${id}`, apart(a, at(id, t)), t);
      });
    }
    expect([...worst.values()]).toEqual([]);
  });

  it('walks the sentries at a walking pace, muted, and never turns one in a frame', () => {
    const METRES = 1.05 / 0.82;
    const clock = new EventClock(scene, null);
    for (const [n, a] of sentries().entries()) {
      let was = crowd(a, 0).heading;
      for (let i = 1; i <= 4000; i++) {
        const t = i / 4000, now = crowd(a, t);
        const rate = Math.abs(Math.atan2(Math.sin(now.heading - was), Math.cos(now.heading - was))) * 180 / Math.PI / (scene.durationSeconds / 4000);
        expect(rate, `sentry ${n} turns at ${t}`).toBeLessThan(360);
        was = now.heading;
      }
      a.keyframes.slice(1).forEach((k, i) => {
        const from = a.keyframes[i]!, d = apart(k, from);
        if (d < 1e-3 || !(onTile(k) || onTile(from))) return;
        const speed = (d * METRES) / (clock.secondsAt(k.t) - clock.secondsAt(from.t));
        expect(speed, `sentry ${n} from ${from.t}`).toBeGreaterThanOrEqual(0.9);
        expect(speed, `sentry ${n} from ${from.t}`).toBeLessThanOrEqual(1.6);
      });
    }
  });

  it('can be read muted and has nobody standing in anybody, marching on the spot or on a loop', () => {
    expectReadable(scene);
    expectNoCrowding(scene, undefined, (x, z) => ground(x, z));
    expectNoMarkingTime(scene);
    expectNoTiedLoops(scene);
  });

  it('has everyone facing somewhere before play is pressed', () => {
    for (const k of scene.tracks) if (onTile(k.keyframes[0]!)) expect(k.keyframes[0]!.look, k.characterId).toBeDefined();
  });
});

describe('a thief in the night, seen', () => {
  const lum = (c: string) => {
    const n = parseInt(c.slice(1), 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const onFigure = (l: Light) => l.hemiIntensity * lum(l.sky) + l.fillIntensity * lum(l.fill) + 0.5 * l.sunIntensity * lum(l.sun);

  it('is night, and every face is still lit', () => {
    for (const t of SAMPLES) expect(onFigure(graded(lightAt(scene.light, t), gradeFor(scene.place))), `t ${t}`).toBeGreaterThan(0.69);
    expect(lightAt(scene.light, passage('night') + 0.05).lamps).toBe(1);
    // the gift is by the fire
    expect(lightAt(scene.light, passage('gift') + 0.06).hearth).toBe(1);
    expect(lightAt(scene.light, passage('gift') + 0.06).sunIntensity).toBe(0);
  });

  // What each passage names, at its own `t` and at the moments it is told. (The Elvenking's offer is
  // recalled in the last passage while Bilbo is by the tent: the offer itself is held at 0.6.)
  const HELD: [number, string[]][] = [
    [0.0, ['bard', 'thranduil']],
    [0.1, ['bard', 'thranduil']],
    [passage('stone'), ['bilbo']],
    [passage('night'), ['bilbo']],
    [passage('gift'), ['bilbo', 'bard', 'thranduil']],
    [passage('gandalf'), ['bilbo', 'gandalf']],
    [passage('back'), ['bilbo', 'gandalf']],
    [0.2, ['bilbo']],
    [0.29, ['bilbo']],
    [0.32, ['bilbo']],
    [0.38, ['bilbo']],
    [0.44, ['bilbo']],
    [0.49, ['bilbo', 'bard', 'thranduil']],
    [0.54, ['bilbo', 'bard', 'thranduil']],
    [0.6, ['bilbo', 'thranduil']],
    [0.66, ['bilbo']],
    [0.72, ['bilbo', 'gandalf']],
    [0.77, ['bilbo', 'gandalf']],
    [0.82, ['bilbo', 'gandalf']],
    [0.86, ['bilbo']],
    [0.9, ['bilbo']],
  ];
  it.each(HELD)('holds them at t = %s on a monitor and a phone', (t, ids) => {
    expectInFrame(scene, t, ids);
    expectOnPhone(scene, t, ids);
  });

  // The diorama looks from the south-east, about 35 degrees down (dioramaStage.ts).
  const EL = (35 * Math.PI) / 180;
  const TO_CAMERA = new THREE.Vector3(Math.cos(EL) / Math.SQRT2, Math.sin(EL), Math.cos(EL) / Math.SQRT2);
  it.each(HELD)('at t = %s nothing of the camp stands between the camera and them', (t, ids) => {
    const meshes = solid.filter((m) => !(sunk('sink-arkenstone', t) >= 1 && under(m, 'sink-arkenstone')));
    for (const id of ids) {
      const p = at(id, t), tall = FIGURE_HEIGHT * scaleOf(id), y = poseHeight(p, ground);
      const points = [0.4, 0.65, 0.9].flatMap((h) => [-0.06, 0.06].map((dx) => new THREE.Vector3(p.x + dx, y + tall * h, p.z - dx)));
      const hidden = points.filter((v) => new THREE.Raycaster(v.addScaledVector(TO_CAMERA, 0.2), TO_CAMERA, 0, 40).intersectObjects(meshes, false).length > 0);
      expect(hidden.length, `${id} behind the camp at ${t}`).toBeLessThanOrEqual(2);
    }
  });

  it('keeps him in sight all the way out, behind neither a sentry nor the camp', () => {
    const seed = [...scene.id].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 97;
    const factions = new Map(built.index.factions.map((f) => [f.id, f]));
    const host = dressedArmies(sentries(), factions, tile, seed, { banners: false });
    const goes = first((t) => at('bilbo', t).moving, said('bilbo', 'Bombur'));
    const worst: string[] = [];
    for (const t of during(goes, 1).filter((u) => onTile(at('bilbo', u)) && at('bilbo', u).z > -7)) {
      host.update(t, 0);
      const stood = solids(everyone(host, sentries().length));
      const p = at('bilbo', t), tall = FIGURE_HEIGHT * scaleOf('bilbo'), y = poseHeight(p, ground);
      const hidden = [0.4, 0.65, 0.9].flatMap((h) => [-0.06, 0.06].map((dx) => new THREE.Vector3(p.x + dx, y + tall * h, p.z - dx)))
        .filter((v) => new THREE.Raycaster(v.addScaledVector(TO_CAMERA, 0.2), TO_CAMERA, 0, 40).intersectObjects([...stood, ...solid], true).length > 0);
      if (hidden.length > 2) worst.push(`${t} (${p.x.toFixed(2)}, ${p.z.toFixed(2)}): ${hidden.length} of 6`);
    }
    expect(worst).toEqual([]);
  });

  // The app's own layout at 1280x800 (src/style.css): the stage starts right of the sidebar, the
  // event's card floats over it and the caption, three lines of it, begins about 590 px down.
  const CAPTION_TOP = 590;
  const desks = [['open', 380], ['closed', 76]] as const;
  it.each(desks)('keeps what a passage names clear of the card and the caption, sidebar %s', (_name, sidebar) => {
    const card = { left: sidebar + 20, right: sidebar + 340, top: 68, bottom: 250 };
    for (const [t, ids] of HELD) {
      const shot = framingAt(scene.camera, t)!;
      const ppu = (400 * zoomForShot(shot, (1280 - sidebar) / 800)) / HALF_HEIGHT;
      const screen = (x: number, y: number, z: number) => ({
        x: sidebar + (1280 - sidebar) / 2 + ((x - shot.x - (z - shot.z)) / Math.SQRT2) * ppu,
        y: 400 - (-(x - shot.x + z - shot.z) / Math.sqrt(6) + (y - 0.9) * Math.sqrt(2 / 3)) * ppu,
      });
      for (const id of ids) {
        const p = at(id, t), y = poseHeight(p, ground), tall = FIGURE_HEIGHT * scaleOf(id);
        const foot = screen(p.x, y, p.z), head = screen(p.x, y + tall, p.z).y, half = tall * 0.25 * ppu;
        const clear = foot.x - half > card.right || foot.x + half < card.left || head > card.bottom || foot.y < card.top;
        expect(clear, `${id} behind the card at ${t}`).toBe(true);
        expect(foot.y, `${id} under the caption at ${t}`).toBeLessThan(CAPTION_TOP + 20);
        expect(foot.x - half, `${id} past the sidebar at ${t}`).toBeGreaterThan(sidebar);
        expect(foot.x + half, `${id} past the edge at ${t}`).toBeLessThan(1280);
      }
    }
  });
});
