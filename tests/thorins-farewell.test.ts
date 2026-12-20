// "Thorin's Farewell" (#305; The Hobbit ch. 18), read as the site reads it: Gandalf waits in the camp
// among the ruins of Dale with his arm in a sling, Thorin lies in his closed tent, a man goes to look
// for the hobbit, finds him when the Ring comes off and carries him down; Bilbo kneels by the pallet,
// Thorin makes his peace and dies, and Bilbo goes out alone to sit under a blanket and weep.
// Read from the real staging, the packed kit (scripts/models/blender/dale.py) and the packed figures.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { LANGS, type Army, type EventDetail, type Lang, type Track } from '../src/data/types.ts';
import { captionCut, EventClock } from '../src/eventClock.ts';
import { armyHeadings, sampleArmy } from '../src/scene/armies.ts';
import { dressedArmies, everyone, partCorners, placed, solids } from './helpers/crowd.ts';
import { groundHeight } from '../src/scene/diorama.ts';
import { framingAt, HALF_HEIGHT, PHONE_ASPECT, zoomForShot } from '../src/scene/framing.ts';
import { gradeFor, graded } from '../src/scene/grade.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { lightAt, type Light } from '../src/scene/lighting.ts';
import { parseModel, type Model } from '../src/scene/models.ts';
import { liftOf, revealAt } from '../src/scene/reveal.ts';
import { FIGURE_HEIGHT, sitY } from '../src/scene/seats.ts';
import { headingAt, modelAt, onTile, poseHeight, samplePose, unseenAt } from '../src/timeline.ts';
import { faces, loadCharacter, posedBy, vertices } from './helpers/model.ts';
import {
  expectInFrame, expectNoCrowding, expectNoMarkingTime, expectNoTiedLoops, expectOnPhone, expectReadable, expectSeated, oldTakeClock,
} from './helpers/scene.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'thorins-farewell') as EventDetail;

// The tile's own numbers (scripts/models/blender/dale.py).
const FIRE = { x: -1.4, z: 0.4 };
const WATCH_FIRES = [{ x: 2.0, z: -3.9 }, { x: -4.9, z: 0.1 }, { x: -0.9, z: 4.1 }];
const PALLET = { x: 4.25, z: -3.0, halfX: 0.36, halfZ: 0.76, top: 0.16 };
const SEAT = { x: 3.0, z: 1.4, top: 0.3 };
const TENT = { x0: 3.1, x1: 5.1, z0: -4.1, z1: -1.9 };
const LITTERS = [{ x: -3.9, z: 0.9 }, { x: -3.2, z: 2.9 }];

const GRIEVING = 'data/models/characters/bilbo/bilbo-grieving.glb';
const TRAVEL = 'data/models/characters/bilbo/bilbo-travel.glb';
const SLING = 'data/models/characters/gandalf/gandalf-sling.glb';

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
const lifted = (t: number) => liftOf(revealAt(scene.reveal, t), 'tent');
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

/** A recording of these words read at `rate` words a second, passage by passage. */
function readAt(lang: Lang, rate: number): EventClock {
  const starts: number[] = [];
  let duration = 0;
  for (const n of scene.narration) {
    starts.push(duration);
    duration += n.text[lang]!.split(/\s+/).length / rate;
  }
  return new EventClock({ ...scene, audioFiles: { [lang]: { src: '', starts, duration } } }, lang);
}

/**
 * Every clock the scene can play on: muted (read in either language), each take's (the old one's
 * estimate while it is stale), and a narrator slower or faster than either has been.
 */
const CLOCKS: [string, Lang, () => EventClock][] = [
  ...LANGS.map((l): [string, Lang, () => EventClock] => [`muted ${l}`, l, () => new EventClock(scene, null)]),
  ...LANGS.map((l): [string, Lang, () => EventClock] => [`take ${l}`, l, () => (scene.audioFiles[l] ? new EventClock(scene, l) : oldTakeClock(scene, l))]),
  ...LANGS.flatMap((l) => [2.2, 2.7, 3.2].map((r): [string, Lang, () => EventClock] => [`${r} words a second, ${l}`, l, () => readAt(l, r)])),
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
const armies = () => scene.armies ?? [];
/** The man who is sent to look for him: the one in the crowd who walks. */
const bearer = () => {
  const a = armies().find((x) => x.keyframes.length > 1);
  if (!a) throw new Error('nobody goes to look for him');
  return a;
};
const wounded = () => armies().filter((a) => a.keyframes[0]!.action === 'fall');

let tile: THREE.Group;
let solid: THREE.Mesh[] = [];
const ground = (x: number, z: number) => groundHeight(tile, x, z);
const material = (m: THREE.Object3D) => ((m as THREE.Mesh).material as THREE.Material).name;
const under = (o: THREE.Object3D, name: string): boolean => o.name === name || (!!o.parent && under(o.parent, name));
const models = new Map<string, Model>();
const fileOf = (id: string, t: number) => wears(id, t) ?? built.index.characters.find((c) => c.id === id)!.model!;

beforeAll(async () => {
  const bytes = fs.readFileSync(path.join(root, 'assets/kits/dale/dale-camp.glb'));
  tile = new THREE.Group();
  tile.add((await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene);
  tile.updateMatrixWorld(true);
  tile.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !['terrain', 'walk', 'plinth', 'river'].some((n) => under(o, n)) && !/^(leaf|moss)/.test(material(o))) solid.push(mesh);
  });
  for (const tr of scene.tracks) {
    for (const file of [fileOf(tr.characterId, 0), ...(tr.becomes ?? []).map((b) => b.model)]) {
      if (!file || models.has(file)) continue;
      const [, id, name] = /characters\/([^/]+)\/([^/]+)\.glb$/.exec(file)!;
      models.set(file, await loadCharacter(id!, name!));
    }
  }
});

/** The kit's meshes as the camera sees them at t: without a part that is gone or a cover lifted away. */
const shown = (t: number) => solid.filter((m) => !(under(m, 'cover-tent') && lifted(t) >= 0.6)
  && !['sink-after', 'sink-arkenstone', 'sink-blanket'].some((p) => sunk(p, t) >= 1 && under(m, p)));

/** A named figure's vertices where the stage draws them at t, with the bone that carries each. */
const poses = new Map<string, { p: THREE.Vector3; bone: string }[]>();
function body(id: string, t: number) {
  const p = at(id, t), file = fileOf(id, t), clip = p.action ?? 'idle', drawn = FIGURE_HEIGHT * scaleOf(id);
  const key = `${file} ${clip}`;
  if (!poses.has(key)) poses.set(key, posedBy(models.get(file)!, clip, 0.25).all.map((v) => ({ p: v.p.clone(), bone: v.bone })));
  const h = headingAt(track(id), t, scene.durationSeconds), c = Math.cos(h), s = Math.sin(h), feet = poseHeight(p, ground);
  return poses.get(key)!.map(({ p: q, bone }) => ({
    bone, v: new THREE.Vector3(p.x + drawn * (q.x * c + q.z * s), feet + drawn * q.y, p.z + drawn * (q.z * c - q.x * s)),
  }));
}

/** Every army figure at t, where the stage stands (or lays) it, and the figures that are drawn. */
function hosts() {
  const seed = [...scene.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 97;
  const factions = new Map(built.index.factions.map((f) => [f.id, f]));
  const made = dressedArmies(armies(), factions, tile, seed, { banners: false });
  return {
    made,
    /** The figures of army `n` as solid shapes, as last posed. */
    solids: (n?: number) => solids(n === undefined ? everyone(made, armies().length) : made.figures(n)),
    at(t: number) {
      made.update(t, 0);
      return armies().map((_, army) => {
        const { position: p, scale: s } = placed(made.figures(army)[0]);
        return { army, shown: s.x > 0, x: p.x, y: p.y, z: p.z };
      });
    },
  };
}

// The diorama looks from the south-east, about 35 degrees down (dioramaStage.ts).
const EL = (35 * Math.PI) / 180;
const TO_CAMERA = new THREE.Vector3(Math.cos(EL) / Math.SQRT2, Math.sin(EL), Math.cos(EL) / Math.SQRT2);

describe('Thorin\'s farewell, passage by passage', () => {
  it('opens with Gandalf waiting, his arm in a sling, Thorin in his closed tent and the wounded on their litters', () => {
    expect(onTile(at('gandalf', 0))).toBe(true);
    for (const t of during(0, 1)) expect(wears('gandalf', t), `${t}`).toBe(SLING);
    expect(apart(at('thorin', 0), PALLET)).toBeLessThan(0.1);
    expect(lifted(0), 'the tent is shut').toBe(0);
    expect(wounded(), 'a few wounded').toHaveLength(2);
    for (const a of wounded()) {
      expect(a.unarmed, a.faction).toBe(true);
      const p = crowd(a, 0);
      expect(Math.min(...LITTERS.map((l) => apart(p, l))), `${a.faction} on a litter`).toBeLessThan(0.65);
    }
    for (const t of during(0, passage('camp') - 0.03)) expect(onTile(at('bilbo', t)), `Bilbo is not in the camp yet at ${t}`).toBe(false);
  });

  it('sends a man west to look for him before he can be seen', () => {
    const man = bearer();
    expect(man.faction).toBe('men-of-lake-town');
    expect(man.size).toBe('one');
    const asks = said('gandalf', 'Has anyone seen');
    const goes = first((t) => crowd(man, t).moving);
    expect(asks).toBeLessThan(goes);
    expect(goes).toBeLessThan(passage('camp') - 0.08);
    expect(crowd(man, passage('camp')).x, 'out at the west edge').toBeLessThan(-5.4);
    expect(apart(crowd(man, passage('camp')), at('bilbo', passage('camp') + 0.02)), 'beside where the hobbit is').toBeLessThan(0.9);
  });

  it('has Bilbo unseen at the edge until he takes off the Ring', () => {
    expect(onTile(at('bilbo', passage('camp')))).toBe(true);
    const off = first((t) => unseen(t) < 0.01, passage('camp'));
    for (const t of during(0, off - 0.03)) if (onTile(at('bilbo', t))) expect(unseen(t), `${t}`).toBeGreaterThan(0.99);
    for (const t of during(off, 1)) expect(unseen(t), `${t}`).toBeLessThan(0.01);
  });

  it.each(CLOCKS)('takes the Ring off as the words say he slips it off (%s)', (_name, lang, clock) => {
    const c = clock();
    const slips = told(c, lang, 'camp', lang === 'en' ? 'He slipped' : 'Se quitó');
    const off = first((t) => unseen(t) < 0.5, passage('camp'));
    const lag = c.secondsAt(off) - c.secondsAt(slips);
    expect(lag, 'not before it is told, nor long after').toBeGreaterThan(0);
    expect(lag).toBeLessThan(2.2);
  });

  it('has the man carry him down on his shoulder, to where Gandalf is', () => {
    const man = bearer();
    const up = first((t) => at('bilbo', t).action === 'sit' && poseHeight(at('bilbo', t), ground) > 0.4, passage('camp'));
    const down = first((t) => at('bilbo', t).action !== 'sit', up);
    expect(up).toBeGreaterThan(first((t) => unseen(t) < 0.01, passage('camp')));
    expect(down).toBeLessThan(passage('words'));
    expect((down - up) * scene.durationSeconds, 'seconds on the man\'s back').toBeGreaterThan(4);
    const moving = during(up + 0.01, down - 0.002).filter((t) => crowd(man, t).moving);
    expect(moving.length).toBeGreaterThan(50);
    for (const t of moving) {
      const p = at('bilbo', t), m = crowd(man, t);
      expect(apart(p, m), `on his back at ${t}`).toBeLessThan(0.45);
      expect(poseHeight(p, ground) - ground(p.x, p.z), `off the ground at ${t}`).toBeGreaterThan(0.3);
    }
    expect(apart(at('bilbo', down), at('gandalf', down)), 'set down by Gandalf').toBeLessThan(1.4);
  });

  // Riding at the man's back he was behind him from the camera, a sliver of face at his shoulder.
  it('keeps the carried hobbit in sight, not behind the man who carries him', () => {
    const made = hosts();
    const index = armies().indexOf(bearer());
    const up = first((t) => at('bilbo', t).action === 'sit' && poseHeight(at('bilbo', t), ground) > 0.4, passage('camp'));
    const down = first((t) => at('bilbo', t).action !== 'sit', up);
    const ray = new THREE.Raycaster();
    for (let t = up; t < down - 0.005; t += 0.005) {
      made.at(t);
      const man = made.solids(index);
      const seen = body('bilbo', t).filter((v) => v.bone !== 'thigh.L' && v.bone !== 'thigh.R' && v.bone !== 'shin.L' && v.bone !== 'shin.R');
      expect(seen.length).toBeGreaterThan(50);
      const sample = seen.filter((_, i) => i % 9 === 0);
      const hidden = sample.filter(({ v }) => { ray.set(v, TO_CAMERA); return ray.intersectObjects(man, false).length > 0; });
      expect(hidden.length / sample.length, `behind the man at ${t.toFixed(3)}`).toBeLessThan(0.2);
    }
  });

  // On the near shoulder the hobbit sat in front of the man’s face, and the two were one hobbit-headed
  // man (review of PR 483): he rides the far one, behind the head.
  it('leaves the head of the man who carries him in sight for the whole ride', () => {
    const made = hosts();
    const index = armies().indexOf(bearer());
    const up = first((t) => at('bilbo', t).action === 'sit' && poseHeight(at('bilbo', t), ground) > 0.4, passage('camp'));
    const down = first((t) => at('bilbo', t).action !== 'sit', up);
    const ray = new THREE.Raycaster();
    for (let t = up; t < down - 0.005; t += 0.002) {
      made.at(t);
      const points = partCorners(made.made.figures(index)[0]!, 'head');
      const centre = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3());
      const facing = points.filter((p) => p.clone().sub(centre).dot(TO_CAMERA) > 0);
      expect(facing.length).toBeGreaterThan(6);
      const posed = body('bilbo', t);
      const geo = new THREE.BufferGeometry().setFromPoints(posed.map((v) => v.v));
      geo.setIndex(faces(models.get(fileOf('bilbo', t))!).flat());
      const bilbo = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      const hidden = facing.filter((p) => { ray.set(p, TO_CAMERA); return ray.intersectObject(bilbo, false).length > 0; });
      expect(hidden.length / facing.length, `the man's head behind the hobbit at ${t.toFixed(3)}`).toBeLessThan(0.08);
    }
  });

  it.each(CLOCKS)('has him carried only once that is told (%s)', (_name, lang, clock) => {
    const c = clock();
    const carried = told(c, lang, 'camp', lang === 'en' ? 'carried him' : 'lo llevó');
    const off = first((t) => at('bilbo', t).moving, first((t) => at('bilbo', t).action === 'sit', passage('camp')) + 0.012);
    expect(off).toBeGreaterThanOrEqual(carried - 0.015);
  });

  it('has Gandalf greet him and lead him into the tent, while the man goes back the way he came', () => {
    const greets = said('gandalf', 'There you are');
    const leads = first((t) => at('gandalf', t).moving, greets);
    const follows = first((t) => at('bilbo', t).moving, leads);
    expect(follows).toBeGreaterThan(leads);
    const inside = first((t) => at('bilbo', t).x > TENT.x0 && at('bilbo', t).z < TENT.z1, follows);
    expect(inside).toBeLessThan(passage('words') + 0.04);
    for (const t of during(inside, passage('words') + 0.06)) expect(apart(at('gandalf', t), { x: TENT.x0, z: TENT.z1 }), `by the door at ${t}`).toBeLessThan(1);
    const home = crowd(bearer(), passage('words'));
    expect(home.x, 'gone back out to the west').toBeLessThan(-5.5);
  });

  it.each(CLOCKS)('opens the tent as the words reach it (%s)', (_name, lang, clock) => {
    const c = clock();
    const took = told(c, lang, 'camp', lang === 'en' ? 'took him to a tent' : 'que lo condujo');
    const opens = first((t) => lifted(t) > 0.02);
    const open = first((t) => lifted(t) >= 0.99);
    expect(opens).toBeGreaterThanOrEqual(took - 0.02);
    expect(open, 'open before the words begin').toBeLessThan(passage('words'));
    expect(open).toBeLessThan(first((t) => at('bilbo', t).x > TENT.x0 && at('bilbo', t).z < TENT.z1));
  });

  it('keeps Thorin lying on his pallet from first to last', () => {
    for (const t of during(0, 1)) {
      const p = at('thorin', t);
      expect(p.action, `${t}`).toBe('lie');
      expect(apart(p, PALLET), `${t}`).toBeLessThan(0.1);
      expect(poseHeight(p, ground) - ground(p.x, p.z), `${t}`).toBeCloseTo(PALLET.top, 2);
    }
  });

  it('has Bilbo kneel at his shoulder before Thorin speaks of parting', () => {
    const kneels = first((t) => wears('bilbo', t) === GRIEVING);
    expect(kneels).toBeGreaterThan(passage('words') - 0.04);
    expect(kneels).toBeLessThan(said('thorin', 'Not as enemies') - 0.02);
    for (const t of during(kneels, passage('grief'))) {
      const p = at('bilbo', t);
      expect(wears('bilbo', t), `${t}`).toBe(GRIEVING);
      expect(['idle', 'talk'], `${t}`).toContain(p.action);
      expect(p.x, `beside the pallet at ${t}`).toBeLessThan(PALLET.x - PALLET.halfX);
      expect(apart(p, PALLET), `at its side at ${t}`).toBeLessThan(0.9);
      expect(p.z, `toward the pillow at ${t}`).toBeLessThan(PALLET.z - 0.1);
      expect(offLook('bilbo', t, { x: PALLET.x, z: p.z }), `looking at him at ${t}`).toBeLessThan(25);
    }
  });

  it('has Thorin say his peace in the words passage and his praise in the next', () => {
    expect(said('thorin', 'Where is the burglar')).toBeGreaterThan(passage('camp'));
    expect(said('thorin', 'Not as enemies')).toBeGreaterThan(passage('words'));
    expect(said('thorin', 'Not as enemies')).toBeLessThan(passage('wisdom'));
    expect(said('thorin', 'A full table')).toBeGreaterThan(passage('wisdom'));
    expect(said('thorin', 'Farewell')).toBeLessThan(passage('grief'));
  });

  it.each(CLOCKS)('bows Bilbo only as Thorin’s death is told, and holds him there (%s)', (_name, lang, clock) => {
    const c = clock();
    const died = told(c, lang, 'grief', lang === 'en' ? 'Thorin died' : 'Thorin murió');
    const bows = first((t) => at('bilbo', t).action === 'hide', passage('words') + 0.05);
    expect(bows).toBeGreaterThanOrEqual(died);
    expect(c.secondsAt(bows) - c.secondsAt(died)).toBeLessThan(2.5);
  });

  it('has Gandalf stay while Bilbo goes out alone', () => {
    const leaves = first((t) => at('bilbo', t).moving, passage('grief'));
    for (const t of during(leaves, 1)) {
      expect(at('gandalf', t).moving, `${t}`).toBe(false);
      expect(wears('bilbo', t), `${t}`).toBeDefined();
    }
    const sits = first((t) => at('bilbo', t).action === 'sit', leaves);
    for (const t of during(sits, 1)) {
      expect(apart(at('gandalf', t), at('bilbo', t)), `alone at ${t}`).toBeGreaterThan(2);
      for (const a of armies()) expect(apart(crowd(a, t), at('bilbo', t)), `alone at ${t}`).toBeGreaterThan(2);
    }
  });

  it('seats him on the flat stone under the camp’s blanket, which is gone from the stone that instant', () => {
    const wraps = first((t) => sunk('sink-blanket', t) === 1);
    expect(sunk('sink-blanket', 0)).toBe(0);
    for (const t of during(0, wraps - 0.001)) expect(sunk('sink-blanket', t), `${t}`).toBe(0);
    for (const t of during(wraps, 1)) {
      expect(sunk('sink-blanket', t), `${t}`).toBe(1);
      expect(wears('bilbo', t), `wrapped in it at ${t}`).toBe(GRIEVING);
      expect(at('bilbo', t).action, `${t}`).toBe('sit');
      expect(apart(at('bilbo', t), SEAT), `${t}`).toBeLessThan(0.15);
      expect(at('bilbo', t).y, `${t}`).toBeCloseTo(sitY(SEAT.top, 'hobbit', 1), 2);
    }
    // the kneeling model's blanket never shows beside the folded one
    for (const t of during(0, wraps - 0.001)) if (wears('bilbo', t) === GRIEVING) expect(at('bilbo', t).action, `${t}`).not.toBe('sit');
    expectSeated(scene, ['bilbo'], wraps, 1, { body: 'hobbit', height: SEAT.top });
    expect(sunk('sink-arkenstone', 0), 'the stone is under the Mountain’s king now, not on show').toBe(1);
    expect(sunk('sink-after', 0)).toBe(0);
  });

  it.each(CLOCKS)('gives him a long while on the stone, sat before the words are out (%s)', (_name, lang, clock) => {
    const c = clock();
    const sits = first((t) => at('bilbo', t).action === 'sit', passage('grief'));
    const thankful = told(c, lang, 'grief', lang === 'en' ? 'thankful' : 'agradecía');
    // at a walking pace from the bedside he is down on it just after the word
    expect(sits).toBeLessThan(thankful + 0.02);
    expect(c.duration - c.secondsAt(sits), 'seconds on the stone').toBeGreaterThan(2.3);
    expect(said('bilbo', 'glad I was here')).toBeGreaterThanOrEqual(thankful - 0.02);
    expect(c.duration - c.secondsAt(said('bilbo', 'glad I was here')), 'time to read it').toBeGreaterThan(2);
  });

  it.each(CLOCKS)('keeps each line ahead of what it brings about (%s)', (_name, _lang, clock) => {
    const c = clock();
    const man = bearer();
    const pairs: [string, number, number, number][] = [
      ['“has anyone seen” before the man sets off', said('gandalf', 'Has anyone seen'), first((t) => crowd(man, t).moving), 0.5],
      ['“here I am” before he is taken up', said('bilbo', 'Here I am'), first((t) => at('bilbo', t).action === 'sit', passage('camp')), 1],
      ['“there you are” before Gandalf leads', said('gandalf', 'There you are'), first((t) => at('gandalf', t).moving, said('gandalf', 'There you are')), 1.5],
      ['Bilbo on his knees before Thorin’s peace', first((t) => wears('bilbo', t) === GRIEVING), said('thorin', 'Not as enemies'), 1],
    ];
    for (const [what, line, deed, least] of pairs) expect(c.secondsAt(deed) - c.secondsAt(line), what).toBeGreaterThan(least);
  });
});

describe('Thorin\'s farewell, on the camp as built', () => {
  it('has nobody walk through a fire, a wall of the tent or a ruin', () => {
    const made = hosts();
    const wrong = new Map<string, string>();
    const note = (who: string, why: string, t: number) => { if (!wrong.has(who + why)) wrong.set(who + why, `${who} ${why} at ${t}`); };
    const stood = new Map<string, number>();
    /** How high the kit stands over the ground within a hand of (x, z), its covers off. */
    const standing = (x: number, z: number) => {
      const key = `${x.toFixed(2)},${z.toFixed(2)}`;
      let top = stood.get(key);
      if (top !== undefined) return top;
      const meshes = solid.filter((m) => !under(m, 'cover-tent') && !under(m, 'sink-after') && !under(m, 'sink-arkenstone') && !under(m, 'sink-blanket'));
      const ray = new THREE.Raycaster();
      top = 0;
      for (const [dx, dz] of [[0, 0], [0.14, 0], [-0.14, 0], [0, 0.14], [0, -0.14]]) {
        const base = ground(x + dx!, z + dz!);
        ray.set(new THREE.Vector3(x + dx!, base + 1, z + dz!), new THREE.Vector3(0, -1, 0));
        const hit = ray.intersectObjects(meshes, false)[0];
        if (hit) top = Math.max(top, hit.point.y - base);
      }
      stood.set(key, top);
      return top;
    };
    for (const t of COARSE) {
      const figures = [
        ...scene.tracks.map((k) => ({ who: k.characterId, ...at(k.characterId, t) })).filter((p) => !['sit', 'lie'].includes(p.action!)),
        ...made.at(t).filter((f) => f.shown && armies()[f.army]!.keyframes[0]!.action !== 'fall').map((f) => ({ who: `army ${f.army}`, x: f.x, z: f.z })),
      ].filter((f) => Math.abs(f.x) < 6.9 && Math.abs(f.z) < 6.9);
      for (const f of figures) {
        if (apart(f, FIRE) < 0.75) note(f.who, 'is in the great fire', t);
        if (WATCH_FIRES.some((w) => apart(f, w) < 0.55)) note(f.who, 'is in a watch fire', t);
        // the step up to the stone is its own
        if (apart(f, SEAT) > 0.55 && standing(f.x, f.z) > 0.14) note(f.who, `has something ${standing(f.x, f.z).toFixed(2)} high through it (${f.x.toFixed(2)}, ${f.z.toFixed(2)})`, t);
      }
    }
    expect([...wrong.values()]).toEqual([]);
  });

  it('can be read muted and has nobody standing in anybody, marching on the spot or on a loop', () => {
    expectReadable(scene);
    expectNoCrowding(scene, undefined, (x, z) => ground(x, z));
    expectNoMarkingTime(scene);
    expectNoTiedLoops(scene);
  });

  it('has no crowd figure inside anybody named, but the man under his burden', () => {
    const made = hosts();
    const man = armies().indexOf(bearer());
    const worst = new Map<string, string>();
    for (const t of SAMPLES) {
      for (const f of made.at(t).filter((x) => x.shown && armies()[x.army]!.keyframes[0]!.action !== 'fall')) {
        for (const k of scene.tracks) {
          const p = at(k.characterId, t);
          if (!onTile(p) || (f.army === man && k.characterId === 'bilbo')) continue;
          const d = apart(f, p);
          if (d < 0.42 && !worst.has(k.characterId)) worst.set(k.characterId, `army ${f.army} and ${k.characterId}: ${d.toFixed(2)} at ${t}`);
        }
      }
    }
    expect([...worst.values()]).toEqual([]);
  });

  it('walks the man at a walking pace, muted, and never turns him in a frame', () => {
    const METRES = 1.05 / 0.82;
    const clock = new EventClock(scene, null);
    const a = bearer();
    let was = crowd(a, 0).heading;
    for (let i = 1; i <= 4000; i++) {
      const t = i / 4000, now = crowd(a, t);
      const rate = Math.abs(Math.atan2(Math.sin(now.heading - was), Math.cos(now.heading - was))) * 180 / Math.PI / (scene.durationSeconds / 4000);
      expect(rate, `turns at ${t}`).toBeLessThan(360);
      was = now.heading;
    }
    a.keyframes.slice(1).forEach((k, i) => {
      const from = a.keyframes[i]!, d = apart(k, from);
      if (d < 0.1 || !(onTile(k) || onTile(from))) return;
      const speed = (d * METRES) / (clock.secondsAt(k.t) - clock.secondsAt(from.t));
      expect(speed, `from ${from.t}`).toBeGreaterThanOrEqual(1);
      expect(speed, `from ${from.t}`).toBeLessThanOrEqual(1.6);
    });
  });

  it('has everyone facing somewhere before play is pressed', () => {
    for (const k of scene.tracks) if (onTile(k.keyframes[0]!)) expect(k.keyframes[0]!.look, k.characterId).toBeDefined();
    expect(track('thorin').keyframes[0]!.look).toBeDefined();
  });
});

describe('Thorin\'s farewell, seen', () => {
  const lum = (c: string) => {
    const n = parseInt(c.slice(1), 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const onFigure = (l: Light) => l.hemiIntensity * lum(l.sky) + l.fillIntensity * lum(l.fill) + 0.5 * l.sunIntensity * lum(l.sun);

  it('keeps the brief’s hours, and every face lit', () => {
    for (const t of SAMPLES) expect(onFigure(graded(lightAt(scene.light, t), gradeFor(scene.place))), `t ${t}`).toBeGreaterThan(0.69);
    expect(lightAt(scene.light, 0).lamps, 'morning').toBe(0);
    expect(lightAt(scene.light, 1).lamps, 'evening').toBeGreaterThan(0);
  });

  // What each passage names, at its own `t` and at the moments it is told.
  const HELD: [number, string[]][] = [
    [0, ['gandalf']],
    [passage('camp'), ['bilbo']],
    [0.19, ['bilbo']],
    [0.24, ['bilbo']],
    [0.3, ['bilbo']],
    [0.35, ['bilbo', 'gandalf']],
    [0.4, ['bilbo', 'gandalf']],
    [passage('words'), ['bilbo', 'thorin']],
    [0.5, ['bilbo', 'thorin']],
    [0.56, ['bilbo', 'thorin']],
    [passage('wisdom'), ['bilbo', 'thorin']],
    [0.7, ['bilbo', 'thorin']],
    [0.76, ['bilbo', 'thorin']],
    [passage('grief'), ['bilbo', 'thorin']],
    [0.82, ['bilbo', 'thorin']],
    [0.91, ['bilbo']],
    [0.95, ['bilbo']],
    [1, ['bilbo']],
  ];
  // The closing tent is what tells a muted visitor that he has died, so it has to be on their screen.
  it('holds Thorin’s tent on screen while its roof closes, on a monitor and a phone', () => {
    const closing = during(passage('grief'), 1).filter((t) => lifted(t) > 0.05 && lifted(t) < 0.95);
    expect(closing.length).toBeGreaterThan(20);
    for (const t of closing) {
      expectInFrame(scene, t, ['thorin']);
      expectOnPhone(scene, t, ['thorin']);
    }
  });

  it.each(HELD)('holds them at t = %s on a monitor and a phone', (t, ids) => {
    expectInFrame(scene, t, ids);
    expectOnPhone(scene, t, ids);
  });

  /** Five points about a figure's head as it is drawn at t. */
  const face = (id: string, t: number) => {
    const head = new THREE.Box3().setFromPoints(body(id, t).filter((v) => v.bone === 'head').map((v) => v.v));
    const c = head.getCenter(new THREE.Vector3()), r = head.getSize(new THREE.Vector3()).multiplyScalar(0.25);
    return {
      size: head.getSize(new THREE.Vector3()).y,
      points: [c, c.clone().add(new THREE.Vector3(r.x, 0, -r.z)), c.clone().add(new THREE.Vector3(-r.x, 0, r.z)),
        c.clone().add(new THREE.Vector3(0, r.y, 0)), c.clone().add(new THREE.Vector3(0, -r.y, 0))],
    };
  };

  // Bilbo's and Thorin's faces through the peace and the death, and Bilbo's alone on the stone: clear
  // of the camp, the tent and everybody else, and big enough to read on a phone.
  const FACES: [number, string][] = [
    ...[0.48, 0.55, passage('wisdom'), 0.7, 0.76, passage('grief'), 0.81].flatMap((t): [number, string][] => [[t, 'bilbo'], [t, 'thorin']]),
    [0.932, 'bilbo'], [0.96, 'bilbo'],
  ];
  it.each(FACES)('at t = %s shows %s’s face, with nobody and nothing before it', (t, id) => {
    const made = hosts();
    made.at(t);
    const others = scene.tracks.filter((k) => k.characterId !== id && onTile(at(k.characterId, t))).map((k) => {
      const geo = new THREE.BufferGeometry().setFromPoints(body(k.characterId, t).map((v) => v.v));
      const model = models.get(fileOf(k.characterId, t))!;
      const index: number[] = [];
      let offset = 0;
      model.scene.traverse((o) => {
        const mesh = o as THREE.SkinnedMesh;
        if (!mesh.isSkinnedMesh) return;
        for (const i of mesh.geometry.index!.array) index.push(offset + i);
        offset += mesh.geometry.getAttribute('position').count;
      });
      geo.setIndex(index);
      return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    });
    const before = [...shown(t), ...others, ...made.solids()];
    const hidden = face(id, t).points.filter((v) => new THREE.Raycaster(v.clone().addScaledVector(TO_CAMERA, 0.12), TO_CAMERA, 0, 40)
      .intersectObjects(before, true).length > 0);
    expect(hidden.length, `${id}'s face at ${t}`).toBeLessThanOrEqual(1);
  });

  it.each(FACES)('at t = %s draws %s’s head large enough on a phone to read', (t, id) => {
    const shot = framingAt(scene.camera, t)!;
    const ppu = (422 * zoomForShot(shot, PHONE_ASPECT)) / HALF_HEIGHT;
    const head = new THREE.Box3().setFromPoints(body(id, t).filter((v) => v.bone === 'head').map((v) => v.v));
    const size = head.getSize(new THREE.Vector3());
    expect(Math.max(size.x, size.y, size.z) * ppu, 'pixels').toBeGreaterThan(18);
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

  it('shows the roof off the tent for as long as anybody in it is looked at', () => {
    for (const [t, ids] of HELD) {
      if (ids.some((id) => at(id, t).x > TENT.x0 && at(id, t).z < TENT.z1)) expect(lifted(t), `${t}`).toBe(1);
    }
  });

  // #503: by the bed Gandalf stood with half of him off the left edge of a phone.
  it('keeps all of Gandalf on a phone’s screen for as long as the shot is close on the bed', () => {
    const off: string[] = [];
    for (const t of during(passage('words'), 0.875)) {
      const shot = framingAt(scene.camera, t)!;
      const half = (HALF_HEIGHT * PHONE_ASPECT) / zoomForShot(shot, PHONE_ASPECT);
      const worst = Math.max(...body('gandalf', t).map(({ v }) => Math.abs((v.x - shot.x - (v.z - shot.z)) / Math.SQRT2) - half));
      if (worst > 0) off.push(`${worst.toFixed(2)} past the edge at ${t.toFixed(3)}`);
    }
    expect(off.slice(0, 5)).toEqual([]);
  });

  it('closes the tent on Thorin once Bilbo has left him', () => {
    const out = first((t) => at('bilbo', t).z > TENT.z1 + 0.3, passage('grief'));
    for (const t of during(passage('words'), out)) expect(lifted(t), `${t}`).toBe(1);
    expect(lifted(1)).toBe(0);
    expect(first((t) => lifted(t) < 0.98, passage('words')), 'not while he is still inside').toBeGreaterThanOrEqual(out);
  });

  it('wears Bilbo’s travelling cloak whenever he is not on his knees or under the blanket', () => {
    expect(track('bilbo').model).toBe(TRAVEL);
    for (const b of track('bilbo').becomes ?? []) expect([undefined, GRIEVING]).toContain(b.model);
  });
});

// The review of PR 475: what a close look at the frames found.
describe('Thorin\'s farewell, close to', () => {
  /** The first sample with him up off the ground, and the first after it with him down again. */
  const off = (t: number) => poseHeight(at('bilbo', t), ground) - ground(at('bilbo', t).x, at('bilbo', t).z);
  const FINE = Array.from({ length: 16001 }, (_, i) => i / 16000);
  const ride = () => {
    const up = FINE.find((t) => t > passage('camp') && at('bilbo', t).action === 'sit' && off(t) > 0.9)!;
    const down = FINE.find((t) => t > up && off(t) < 0.5)!;
    return { up, down };
  };
  const wraps = () => first((t) => sunk('sink-blanket', t) === 1);

  it('puts him on the man’s shoulder and down again in a frame, never floating between', () => {
    const { up, down } = ride();
    expect(up, 'he is taken up').toBeGreaterThan(passage('camp'));
    expect(down).toBeLessThan(passage('words'));
    const rising = FINE.filter((t) => t > passage('camp') && t < passage('words') && off(t) > 0.05 && off(t) < 0.9);
    // each way takes under a sixtieth of a second on the muted clock
    expect(rising.length / (FINE.length - 1) * scene.durationSeconds, 'seconds between ground and shoulder').toBeLessThan(2 / 60);
    // and he is never drawn sitting on nothing, with his feet on the ground
    const sitting = FINE.filter((t) => t > passage('camp') && t < passage('words') && at('bilbo', t).action === 'sit' && off(t) < 0.9);
    expect(sitting.length / (FINE.length - 1) * scene.durationSeconds, 'seconds seated on the air').toBeLessThan(2 / 60);
  });

  // A seat beside the shoulder is a hobbit sitting on the air.
  it('has the man under him the whole ride', () => {
    const made = hosts();
    const index = armies().indexOf(bearer());
    const { up, down } = ride();
    const ray = new THREE.Raycaster();
    for (let t = up; t < down; t += 0.002) {
      made.at(t);
      const man = made.solids(index);
      const p = at('bilbo', t), h = headingAt(track('bilbo'), t, scene.durationSeconds), c = Math.cos(h), s = Math.sin(h);
      const seat = poseHeight(p, ground) + sitY(0, 'hobbit', 1) * -1;
      let held = 0;
      for (const dx of [-0.07, -0.035, 0, 0.035, 0.07]) {
        for (const dz of [-0.05, -0.01, 0.03, 0.07, 0.11]) {
          ray.set(new THREE.Vector3(p.x + dx * c + dz * s, seat + 0.05, p.z + dz * c - dx * s), new THREE.Vector3(0, -1, 0));
          const hit = ray.intersectObjects(man, false)[0];
          if (hit && hit.distance < 0.2) held++;
        }
      }
      expect(held, `points of his seat with the man under them at ${t.toFixed(3)}`).toBeGreaterThanOrEqual(10);
    }
  });

  // A step of two centimetres back on the shoulder turned him round, his back to the camera.
  it('keeps him facing the way he is carried, from the climb to the setting down', () => {
    const { up, down } = ride();
    for (const t of during(up + 0.001, down - 0.001)) expect(offLook('bilbo', t, { x: at('bilbo', t).x + 1, z: at('bilbo', t).z }), `facing east at ${t}`).toBeLessThan(40);
  });

  it('takes him up from the open, not from behind the ruined wall', () => {
    const { up } = ride();
    for (const t of during(said('bilbo', 'Here I am'), up - 0.005)) {
      if (t % 0.01 > 0.0005) continue;
      const seen = body('bilbo', t).filter((_, i) => i % 9 === 0);
      const behind = seen.filter(({ v }) => new THREE.Raycaster(v, TO_CAMERA).intersectObjects(shown(t), false).length > 0);
      expect(behind.length / seen.length, `hidden at ${t}`).toBeLessThan(0.08);
    }
  });

  it('sits him with his soles on the stone and nothing of him inside it', () => {
    // only what is about the stone, and only what is low enough on him to be in it
    const about = new THREE.Box3(new THREE.Vector3(SEAT.x - 0.8, 0.05, SEAT.z - 0.8), new THREE.Vector3(SEAT.x + 0.8, 0.75, SEAT.z + 0.8));
    for (const t of [wraps() + 0.004, 0.95, 0.96, 0.975, 1]) {
      const near = shown(t).filter((m) => !under(m, 'cover-tent') && new THREE.Box3().setFromObject(m).intersectsBox(about));
      const all = body('bilbo', t);
      const buried = all.filter((v) => v.v.y < SEAT.top + 0.06).filter((v) => {
        const hit = new THREE.Raycaster(new THREE.Vector3(v.v.x, 0.75, v.v.z), new THREE.Vector3(0, -1, 0)).intersectObjects(near, false)[0];
        return (hit ? hit.point.y : ground(v.v.x, v.v.z)) > v.v.y + 0.02;
      });
      expect([...new Set(buried.map((v) => v.bone))], `parts inside the stone at ${t}`).toEqual([]);
      const soles = Math.min(...all.filter((v) => v.bone.startsWith('foot')).map((v) => v.v.y));
      expect(soles, `soles at ${t}`).toBeGreaterThan(SEAT.top - 0.02);
      expect(soles, `soles at ${t}`).toBeLessThan(SEAT.top + 0.04);
    }
  });

  // His shins went through its near edge for most of a second, the walk rising evenly to the top (#313).
  it('lifts him onto the stone, never through its edge', () => {
    const about = new THREE.Box3(new THREE.Vector3(SEAT.x - 0.8, 0.05, SEAT.z - 0.8), new THREE.Vector3(SEAT.x + 0.8, 0.75, SEAT.z + 0.8));
    const arrives = track('bilbo').keyframes.find((k) => k.action === 'sit' && k.t > passage('grief'))!.t;
    const near = shown(1).filter((m) => !under(m, 'cover-tent') && new THREE.Box3().setFromObject(m).intersectsBox(about));
    const worst: string[] = [];
    for (const t of during(arrives - 0.015, arrives + 0.004).filter((_, i) => i % 2 === 0)) {
      const low = body('bilbo', t).filter(({ v }) => v.y < SEAT.top + 0.06 && apart(v, SEAT) < 0.7);
      const buried = low.filter(({ v }) => {
        const hit = new THREE.Raycaster(new THREE.Vector3(v.x, 0.75, v.z), new THREE.Vector3(0, -1, 0)).intersectObjects(near, false)[0];
        return !!hit && hit.point.y > v.y + 0.04;
      });
      if (buried.length) worst.push(`t=${t.toFixed(4)}: ${buried.length} vertices of ${[...new Set(buried.map((v) => v.bone))].join(', ')}`);
    }
    expect(worst, 'parts inside the stone').toEqual([]);
  }, 90_000);

  /** The grieving model as it sits, in drawn units: its blanket's faces and the rest of him. */
  const wrapped = (f: number) => {
    const model = models.get(GRIEVING)!;
    const all = posedBy(model, 'sit', f).all.map((v) => ({ bone: v.bone, v: v.p.clone().multiplyScalar(FIGURE_HEIGHT) }));
    const tris = faces(model);
    const cloth = tris.filter(([a]) => all[a]!.bone === 'blanket');
    const geo = new THREE.BufferGeometry().setFromPoints(all.map((v) => v.v));
    geo.setIndex(cloth.flat());
    return {
      all, cloth,
      mesh: new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })),
    };
  };
  const covered = (w: ReturnType<typeof wrapped>, bones: RegExp, toward: THREE.Vector3) => {
    const of = w.all.filter((v) => bones.test(v.bone));
    expect(of.length).toBeGreaterThan(10);
    return of.filter(({ v }) => new THREE.Raycaster(v, toward).intersectObject(w.mesh).length > 0).length / of.length;
  };

  // It was a wide shell standing behind him, his chest, arms and legs all outside it.
  it.each([0, 0.25, 0.6])('wraps him in the blanket, over his shoulders and across his front (clip at %s)', (f) => {
    const w = wrapped(f);
    expect(w.cloth.length).toBeGreaterThan(20);
    const ahead = new THREE.Vector3(0, 0.35, 1).normalize(), above = new THREE.Vector3(0, 1, 0);
    // It parts low down over his shins and feet, as cloth held round a sitter does.
    expect(covered(w, /^(chest|upper_arm)/, ahead), 'his chest and arms from the front').toBeGreaterThan(0.85);
    expect(covered(w, /^thigh/, ahead), 'his thighs from the front').toBeGreaterThan(0.6);
    expect(covered(w, /^upper_arm/, above), 'over his shoulders').toBeGreaterThan(0.6);
    expect(covered(w, /^head/, ahead), 'but not over his face').toBeLessThan(0.25);
    expect(covered(w, /^cloak/, new THREE.Vector3(0, 0.35, -1).normalize()), 'his own cloak stays under it').toBeGreaterThan(0.95);
  });

  // It stood out from him all round, a drum and then a bell with his head on top.
  it('lets the blanket fall close about him, not standing out like a bell', () => {
    const { all } = wrapped(0.25);
    const cloth = all.filter((v) => v.bone === 'blanket').map((v) => v.v);
    const him = all.filter((v) => !/^(blanket|cloak|root)/.test(v.bone)).map((v) => v.v);
    const low = Math.min(...cloth.map((v) => v.y)), high = Math.max(...cloth.map((v) => v.y));
    for (const at of [0.1, 0.3, 0.5, 0.7]) {
      const y = low + (high - low) * at;
      const half = (of: THREE.Vector3[]) => Math.max(...of.filter((v) => Math.abs(v.y - y) < 0.05).map((v) => Math.abs(v.x)));
      expect(half(cloth) - half(him), `wider than him ${at} of the way up`).toBeLessThan(0.045);
    }
  });

  // The weeping came two or three seconds after the words, and the bow over him lasted one.
  it.each(CLOCKS)('weeps without a break from the death, bowed, on the way out and on the stone (%s)', (name, lang, clock) => {
    const c = clock();
    const cried = told(c, lang, 'grief', lang === 'en' ? 'cried' : 'llorando');
    const bows = first((t) => at('bilbo', t).action === 'hide', passage('words') + 0.05);
    expect(bows).toBeLessThan(cried);
    for (const t of during(bows, 1)) {
      expect(wears('bilbo', t), `${t}`).toBe(GRIEVING);
      expect(['hide', 'walk', 'sit'], `${t}`).toContain(at('bilbo', t).action);
    }
    const leaves = first((t) => at('bilbo', t).moving, bows);
    // as long as the walk to the stone allows: a faster reader than any take gets less of it
    expect(c.secondsAt(leaves) - c.secondsAt(bows), 'bowed over him').toBeGreaterThan(/^(muted|take)/.test(name) ? 1.8 : 1.2);
  });

  it.each(['hide', 'walk', 'sit'])('has a hand to his eyes as he weeps (%s)', (clip) => {
    for (const f of [0, 0.3, 0.7]) {
      const all = posedBy(models.get(GRIEVING)!, clip, f).all.map((v) => ({ bone: v.bone, v: v.p.clone().multiplyScalar(FIGURE_HEIGHT) }));
      const head = all.filter((v) => v.bone === 'head');
      let near = Infinity;
      for (const h of all.filter((v) => v.bone === 'handR')) for (const v of head) near = Math.min(near, h.v.distanceTo(v.v));
      expect(near, `at ${f}`).toBeLessThan(0.035);
    }
  });

  it('closes Thorin’s eyes when he dies', () => {
    const lids = (t: number) => {
      const names = new Set<string>();
      models.get(fileOf('thorin', t))!.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) names.add(material(o)); });
      return { open: names.has('eye'), shut: names.has('lid') };
    };
    const dies = first((t) => !lids(t).open, passage('grief') - 0.01);
    expect(dies, 'as it is told').toBeLessThan(passage('grief') + 0.02);
    for (const t of during(0, passage('grief') - 0.001)) expect(lids(t), `${t}`).toEqual({ open: true, shut: false });
    for (const t of during(dies, 1)) expect(lids(t), `${t}`).toEqual({ open: false, shut: true });
  });

  it('leaves Gandalf clear of him as they greet', () => {
    for (const t of during(said('gandalf', 'There you are'), first((u) => at('bilbo', u).moving, said('gandalf', 'There you are') + 0.01) + 0.005)) {
      const g = body('gandalf', t);
      const geo = new THREE.BufferGeometry().setFromPoints(g.map((v) => v.v));
      geo.setIndex(faces(models.get(fileOf('gandalf', t))!).flat());
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      const seen = body('bilbo', t).filter((_, i) => i % 9 === 0);
      const behind = seen.filter(({ v }) => new THREE.Raycaster(v, TO_CAMERA).intersectObject(mesh).length > 0);
      expect(behind.length / seen.length, `behind Gandalf at ${t}`).toBeLessThan(0.08);
    }
  });

  // Put away by scaling to nothing, a bone with another on it blended into a long green spike.
  it('keeps all of him about him as he sits down and the blanket goes on', () => {
    const model = models.get(GRIEVING)!;
    const clip = (name: string) => model.clips.find((c) => c.name === name)!;
    const mixer = new THREE.AnimationMixer(model.scene);
    for (const w of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      mixer.stopAllAction();
      mixer.clipAction(clip('walk')).setEffectiveWeight(1 - w).play();
      mixer.clipAction(clip('sit')).setEffectiveWeight(w).play();
      mixer.update(0);
      const height = model.box.max.y - model.box.min.y;
      const far = Math.max(...vertices(model.scene).map((v) => Math.hypot(v.p.x, v.p.z) / height));
      expect(far, `furthest from him, ${w} of the way down`).toBeLessThan(0.6);
    }
    mixer.stopAllAction();
  });

  // His own hood lay between the wounded dwarf's face and the camera: a red heap.
  it('shows the face of each of the wounded', () => {
    const made = hosts();
    made.at(0);
    const ray = new THREE.Raycaster();
    for (const a of wounded()) {
      const [figure] = made.made.figures(armies().indexOf(a));
      const points = partCorners(figure, 'head');
      const centre = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3());
      const facing = points.filter((p) => p.clone().sub(centre).dot(TO_CAMERA) > 0);
      expect(facing.length).toBeGreaterThan(6);
      const others = [...made.solids(), ...shown(0)];
      const clear = facing.filter((p) => {
        // from just off the head, so it does not count itself
        ray.set(p.clone().addScaledVector(TO_CAMERA, 0.06), TO_CAMERA);
        return ray.intersectObjects(others, false).length === 0;
      });
      expect(clear.length / facing.length, `${a.faction}'s face`).toBeGreaterThan(0.6);
    }
  });
});
