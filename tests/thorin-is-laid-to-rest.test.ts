// "Thorin Is Laid to Rest" (#306; The Hobbit ch. 18), read as the site reads it: dwarves of the company
// bear him into the chamber with Dáin walking by, lay him on his tomb, Bard lays the Arkenstone on his
// breast, the Elvenking sets Orcrist on the tomb, all stand, Dáin takes up the kingdom and Bard his
// share, and there is peace. Read from the real staging and the packed kit
// (scripts/models/blender/erebor_hall.py --tomb) and models.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { LANGS, type EventDetail, type Lang, type Track } from '../src/data/types.ts';
import { captionCut, EventClock } from '../src/eventClock.ts';
import { armyHeadings, createArmies, sampleArmy } from '../src/scene/armies.ts';
import { groundHeight } from '../src/scene/diorama.ts';
import { framingAt, HALF_HEIGHT, inFrame, onScreen, PHONE_ASPECT, PHONE_CHROME, zoomForShot } from '../src/scene/framing.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { parseModel, type Model } from '../src/scene/models.ts';
import { scapeFor, SCAPES } from '../src/sound/scape.ts';
import { facingAt, headingAt, modelAt, onTile, poseHeight, samplePose } from '../src/timeline.ts';
import { faces, loadCharacter, posedBy } from './helpers/model.ts';
import {
  expectInFrame, expectNoCrowding, expectNoMarkingTime, expectNoTiedLoops, expectOnPhone, expectReadable, oldTakeClock,
} from './helpers/scene.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'thorin-is-laid-to-rest') as EventDetail;

// The tile's own numbers (scripts/models/blender/erebor_hall.py --tomb).
const TOMB = { x: 0, z: -1.55, top: 0.56, halfX: 0.95, halfZ: 0.525 };
const LAID = { x: 0, z: -1.75 };
const ARCH = { x: 2.6, z: -5.2 };
const CHEST = { x: 4.45, z: -0.7 };                     // Bard's share, standing open
const BEARER = 0.5;                                     // a bearer's height over the hips, at least
const METRES = 1.05 / 0.82;

const SAMPLES = Array.from({ length: 2001 }, (_, i) => i / 2000);
const during = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t <= to);
const first = (is: (t: number) => boolean, from = 0) => SAMPLES.find((t) => t >= from && is(t)) ?? NaN;
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const scaleOf = (id: string) => built.index.characters.find((c) => c.id === id)!.scale ?? 1;
const track = (id: string) => scene.tracks.find((t) => t.characterId === id) as Track;
const at = (id: string, t: number) => samplePose(track(id), t);
const usual = (id: string) => track(id).model ?? built.index.characters.find((c) => c.id === id)!.model!;
const wears = (id: string, t: number) => modelAt(track(id), t) ?? usual(id);
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const sunk = (part: string, t: number) => kitAt(scene.kit, t).get(part) ?? 0;
const offLook = (id: string, t: number, to: { x: number; z: number }) => {
  const p = at(id, t);
  const d = Math.atan2(to.x - p.x, to.z - p.z) - headingAt(track(id), t, scene.durationSeconds);
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 180 / Math.PI;
};
const said = (id: string, words: string) => {
  const k = track(id).keyframes.find((f) => f.thought?.en.includes(words));
  if (!k) throw new Error(`${id} never thinks "${words}"`);
  return k.t;
};

/** The clocks the scene plays on: muted and each take's (both stale, so estimated from them). */
const CLOCKS: [string, Lang, () => EventClock][] = [
  ...LANGS.map((l): [string, Lang, () => EventClock] => [`muted ${l}`, l, () => new EventClock(scene, null)]),
  ...LANGS.map((l): [string, Lang, () => EventClock] => [`take ${l}`, l, () => (scene.audioFiles[l] ? new EventClock(scene, l) : oldTakeClock(scene, l))]),
];
/** A voice reading every passage at `rate` words a second. */
const readingAt = (lang: Lang, rate: number) => {
  const starts: number[] = [];
  let duration = 0;
  for (const n of scene.narration) {
    starts.push(duration);
    duration += n.text[lang]!.split(/\s+/).length / rate;
  }
  return new EventClock({ ...scene, audioFiles: { [lang]: { src: '', starts, duration } } }, lang);
};
const RATES = [1.8, 2.2, 2.6, 3.0];
const ALL_CLOCKS: [string, Lang, () => EventClock][] = [...CLOCKS,
  ...LANGS.flatMap((l) => RATES.map((r): [string, Lang, () => EventClock] => [`${l} at ${r} words a second`, l, () => readingAt(l, r)]))];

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

let tile: THREE.Group;
const ground = (x: number, z: number) => groundHeight(tile, x, z);
const under = (o: THREE.Object3D, name: string): boolean => o.name === name || (!!o.parent && under(o.parent, name));
/** Everything built on the tile that is not walked on. */
let solid: THREE.Mesh[] = [];
const figures = new Map<string, Model>();
const fileOf = (model: string) => /characters\/([^/]+)\/(.+)\.glb$/.exec(model)!;

beforeAll(async () => {
  const bytes = fs.readFileSync(path.join(root, 'assets/kits/erebor/thorins-tomb.glb'));
  tile = new THREE.Group();
  tile.add((await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene);
  tile.updateMatrixWorld(true);
  tile.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !['terrain', 'walk', 'plinth'].some((n) => under(o, n))) solid.push(mesh);
  });
  for (const k of scene.tracks) {
    const models = [usual(k.characterId), ...(k.becomes ?? []).map((b) => b.model)].filter((m): m is string => !!m);
    for (const m of models) if (!figures.has(m)) figures.set(m, await loadCharacter(fileOf(m)[1]!, fileOf(m)[2]!));
  }
});

const poses = new Map<string, ReturnType<typeof posedBy>>();
/** A named figure as the site draws it at t. */
function drawn(id: string, t: number) {
  const pose = at(id, t), file = wears(id, t)!, model = figures.get(file)!;
  const clip = model.clips.some((c) => c.name === pose.action) ? pose.action : 'idle';
  const key = `${file} ${clip}`;
  const posed = poses.get(key) ?? posedBy(model, clip, 0);
  poses.set(key, posed);
  const turn = new THREE.Vector3(0, 1, 0), heading = facingAt(track(id), t, scene.durationSeconds).heading;
  const origin = new THREE.Vector3(pose.x, poseHeight(pose, ground), pose.z);
  const all = posed.all.map((v) => ({ bone: v.bone, p: v.p.clone().multiplyScalar(0.82 * scaleOf(id)).applyAxisAngle(turn, heading).add(origin) }));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(all.flatMap((v) => v.p.toArray()), 3));
  geometry.setIndex(faces(model).flat());
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.updateMatrixWorld(true);
  return { id, pose, all, mesh };
}

/** The company's dwarves, drawn by the stage as crowds of one. */
const armies = () => scene.armies ?? [];
const headings = () => armies().map(armyHeadings);
function crowd(t: number) {
  const h = headings();
  return armies().map((a, i) => ({ army: i, ...sampleArmy(a, t, h[i]!) }));
}
/** The crowd's drawn meshes at t, and where each figure stands. */
function host() {
  const seed = [...scene.id].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 97;
  const factions = new Map(built.index.factions.map((f) => [f.id, f]));
  const made = createArmies(armies(), factions, tile, seed, { banners: false, seconds: scene.durationSeconds });
  return (t: number) => {
    made.update(t, 0);
    made.group.updateMatrixWorld(true);
    for (const m of made.group.children as THREE.InstancedMesh[]) m.computeBoundingSphere();
    return made.group;
  };
}
// The diorama looks from the south-east, about 35 degrees down (dioramaStage.ts).
const EL = (35 * Math.PI) / 180;
const TO_CAMERA = new THREE.Vector3(Math.cos(EL) / Math.SQRT2, Math.sin(EL), Math.cos(EL) / Math.SQRT2);
const hidden = (p: THREE.Vector3, meshes: THREE.Object3D[]) =>
  new THREE.Raycaster(p.clone().addScaledVector(TO_CAMERA, 0.02), TO_CAMERA, 0, 40).intersectObjects(meshes, true).length > 0;

const bearers = () => crowd(0).filter((c) => apart(c, at('thorin', 0)) < 1.1).map((c) => c.army);

describe('Thorin is laid to rest, passage by passage', () => {
  it('has a set, the chamber’s warm light, its own indoor sound and one man to a figure in the company', () => {
    expect(scene.set).toContain('kits/erebor/thorins-tomb.glb');
    expect(scene.scape).toBe('cave');
    expect(scapeFor(scene.place, scene.scape)).toBe(SCAPES.cave);
    for (const a of armies()) {
      expect(a.faction).toBe('thorins-company');
      expect(a.size).toBe('one');
      expect(a.unarmed).toBe(true);
    }
    expect(armies().length).toBeGreaterThanOrEqual(5);
  });

  it('opens on the bearers bringing him in from the arch, Dáin walking with them', () => {
    const p = at('thorin', 0);
    expect(p.action).toBe('lie');
    expect(apart(p, ARCH), 'just come in').toBeLessThan(1.8);
    expect(p.y, 'held up').toBeGreaterThan(BEARER);
    expect(bearers(), 'one at his head and one at his feet').toHaveLength(2);
    const [head, foot] = bearers().map((i) => crowd(0)[i]!).sort((a, b) => a.x - b.x);
    expect(head!.x).toBeLessThan(p.x - 0.55);
    expect(foot!.x).toBeGreaterThan(p.x + 0.55);
    for (const c of [head!, foot!]) expect(Math.abs(c.z - p.z), 'in line with him').toBeLessThan(0.1);
    expect(at('dain', 0.01).moving).toBe(true);
    // head to the west, as he will lie on the tomb
    for (const t of SAMPLES) expect(Math.abs(Math.sin(facingAt(track('thorin'), t, scene.durationSeconds).heading) - 1), `${t}`).toBeLessThan(0.01);
  });

  it('never lets him fall: he lies from the first moment to the last', () => {
    for (const t of SAMPLES) expect(at('thorin', t).action, `${t}`).toBe('lie');
  });

  it('keeps the bearers with him, in step, until they stop behind the tomb', () => {
    const stop = first((t) => crowd(t)[bearers()[0]!]!.moving === false && crowd(t)[bearers()[1]!]!.moving === false, 0.01);
    expect(stop).toBeGreaterThan(0.06);
    for (const t of during(0.001, stop - 0.001)) {
      const p = at('thorin', t);
      for (const i of bearers()) {
        const c = crowd(t)[i]!;
        expect(Math.abs(Math.abs(c.x - p.x) - 0.72), `bearer ${i} at ${t}`).toBeLessThan(0.05);
        expect(Math.abs(c.z - p.z), `bearer ${i} at ${t}`).toBeLessThan(0.08);
      }
    }
  });

  it.each(CLOCKS)('carries him while the words carry him, and lays him down as they lay him (%s)', (_name, lang, clock) => {
    const c = clock();
    const lays = told(c, lang, 'tomb', lang === 'en' ? 'and laid him' : 'y lo depositaron');
    expect(at('thorin', lays - 0.01).moving, 'still on the way').toBe(true);
    const laid = first((t) => !at('thorin', t).moving, lays);
    expect(c.secondsAt(laid) - c.secondsAt(lays), 'set down as it is said').toBeLessThan(2.5);
    expect(laid).toBeGreaterThan(lays);
    for (const t of during(laid, 1)) {
      const p = at('thorin', t);
      expect([p.x, p.z], `${t}`).toEqual([LAID.x, LAID.z]);
      expect(poseHeight(p, ground), `${t}`).toBeCloseTo(TOMB.top, 2);
    }
  });

  it('is never sunk into the tomb or the floor on the way down', () => {
    let low = Infinity;
    for (const t of during(0, 0.14)) {
      const me = drawn('thorin', t);
      for (const v of me.all) {
        if (Math.abs(v.p.x - TOMB.x) > TOMB.halfX || Math.abs(v.p.z - TOMB.z) > TOMB.halfZ) continue;
        low = Math.min(low, v.p.y - TOMB.top);
      }
    }
    expect(low).toBeGreaterThan(-0.03);
  });

  it('brings the Arkenstone in Bard’s hands, and it lies on his breast in the instant Bard’s hands are empty', () => {
    const set = first((t) => sunk('sink-arkenstone', t) === 0);
    expect(sunk('sink-arkenstone', 0)).toBe(1);
    expect(set).toBeGreaterThan(passage('stone'));
    for (const t of during(0, set - 0.001)) expect(wears('bard', t), `${t}`).toContain('bard-stone.glb');
    for (const t of during(set, 1)) {
      expect(wears('bard', t), `${t}`).not.toContain('bard-stone');
      expect(sunk('sink-arkenstone', t), `${t}`).toBe(0);
    }
    expect(at('bard', set - 0.005).moving, 'standing by the tomb').toBe(false);
    expect(apart(at('bard', set), { x: -0.055, z: -1.75 }), 'within reach').toBeLessThan(0.8);
    expect(offLook('bard', set, { x: -0.055, z: -1.75 })).toBeLessThan(20);
  });

  it('brings Orcrist in the Elvenking’s hands, and it lies on the tomb in the instant his are empty', () => {
    const set = first((t) => sunk('sink-orcrist', t) === 0);
    expect(sunk('sink-orcrist', 0)).toBe(1);
    expect(set).toBeGreaterThan(passage('sword'));
    for (const t of during(0, set - 0.001)) expect(wears('thranduil', t), `${t}`).toContain('thranduil-orcrist.glb');
    for (const t of during(set, 1)) {
      expect(wears('thranduil', t), `${t}`).not.toContain('orcrist');
      expect(sunk('sink-orcrist', t), `${t}`).toBe(0);
    }
    expect(at('thranduil', set - 0.005).moving).toBe(false);
    expect(apart(at('thranduil', set), { x: 0.6, z: -1.3 }), 'within reach of the strip’s end').toBeLessThan(1.2);
    expect(offLook('thranduil', set, { x: 0, z: -1.2 })).toBeLessThan(25);
  });

  it.each(ALL_CLOCKS)('lays each gift as its words are told, and leaves it to be seen (%s)', (_name, lang, clock) => {
    const c = clock();
    const stone = first((t) => sunk('sink-arkenstone', t) === 0);
    const sword = first((t) => sunk('sink-orcrist', t) === 0);
    const placed = told(c, lang, 'stone', lang === 'en' ? 'placed' : 'colocó');
    const breast = told(c, lang, 'stone', lang === 'en' ? 'to lie' : 'para que');
    expect(stone, 'not before Bard is said to place it').toBeGreaterThan(placed);
    expect(c.secondsAt(stone) - c.secondsAt(breast), 'nor long after').toBeLessThan(1.2);
    const sets = told(c, lang, 'sword', lang === 'en' ? 'set Orcrist' : 'puso a Orcrist');
    const taken = told(c, lang, 'sword', lang === 'en' ? 'which his' : 'la espada');
    expect(sword).toBeGreaterThan(sets);
    expect(c.secondsAt(sword) - c.secondsAt(taken)).toBeLessThan(1.5);
    expect(c.secondsAt(passage('mourning')) - c.secondsAt(sword), 'the sword is looked at').toBeGreaterThan(6);
  });

  it('has everyone stand still while Fíli and Kíli are mourned', () => {
    for (const t of during(passage('mourning') + 0.004, passage('dain') - 0.002)) {
      for (const k of scene.tracks) {
        const p = at(k.characterId, t);
        if (k.characterId === 'thorin') continue;
        expect(p.moving, `${k.characterId} at ${t}`).toBe(false);
        expect(['idle', 'talk'], `${k.characterId} at ${t}`).toContain(p.action);
      }
      expect(crowd(t).filter((f) => f.moving).map((f) => f.army), `${t}`).toEqual([]);
    }
  });

  it.each(CLOCKS)('makes Dáin king before the company, then gives Bard his share as it is told (%s)', (_name, lang, clock) => {
    const c = clock();
    expect(first((t) => at('dain', t).moving, passage('dain'))).toBeLessThan(passage('dain') + 0.02);
    const fair = told(c, lang, 'dain', lang === 'en' ? 'He shared' : 'Repartió');
    expect(at('dain', fair + 0.01).action, 'he speaks as he shares it out').toBe('talk');
    const share = told(c, lang, 'dain', lang === 'en' ? 'Bard had' : 'Bardo recibió');
    for (const t of [share, share + 0.015]) {
      expect(apart(at('bard', t), CHEST), `Bard at the chest at ${t}`).toBeLessThan(1);
      expectInFrame(scene, t, ['bard', 'dain']);
      expectOnPhone(scene, t, ['bard', 'dain']);
    }
    const thanks = said('bard', 'My share');
    expect(thanks, 'thanked only once it is given').toBeGreaterThan(said('dain', 'Share the treasure'));
    expect(thanks).toBeGreaterThanOrEqual(share - 0.01);
  });

  it('ends with the king, the lord of Dale and the Elvenking together, and Bilbo looking west', () => {
    for (const t of during(passage('peace') + 0.03, 1)) {
      for (const [a, b] of [['dain', 'bard'], ['dain', 'thranduil'], ['bard', 'thranduil']]) {
        expect(apart(at(a!, t), at(b!, t)), `${a} and ${b} at ${t}`).toBeLessThan(2);
      }
      expect(offLook('bilbo', t, { x: at('bilbo', t).x - 10, z: at('bilbo', t).z }), `${t}`).toBeLessThan(15);
      expect(at('bilbo', t).moving).toBe(false);
    }
  });

  it('keeps every line after what it answers, on the muted clock and on each take’s', () => {
    for (const [name, , clock] of CLOCKS) {
      const c = clock();
      const s = (t: number) => c.secondsAt(t);
      expect(s(said('bard', 'Take the Arkenstone')), name).toBeGreaterThan(s(passage('stone')));
      expect(s(said('thranduil', 'Take this blade')), name).toBeGreaterThan(s(passage('sword')));
      expect(s(said('bard', 'My share')) - s(said('dain', 'Share the treasure')), name).toBeGreaterThan(2);
      expect(s(said('bilbo', 'go home')), name).toBeGreaterThanOrEqual(s(passage('peace')));
    }
  });
});

describe('Thorin is laid to rest, on the tomb as built', () => {
  it('has nobody walk through a torch stand, a pillar, a chest or the tomb', () => {
    const rays = (x: number, z: number, r: number) => {
      const ray = new THREE.Raycaster();
      let top = 0;
      for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r * 0.7, r * 0.7], [-r * 0.7, -r * 0.7], [r * 0.7, -r * 0.7], [-r * 0.7, r * 0.7]]) {
        const base = ground(x + dx!, z + dz!);
        ray.set(new THREE.Vector3(x + dx!, base + 1.0, z + dz!), new THREE.Vector3(0, -1, 0));
        const hit = ray.intersectObjects(solid.filter((m) => !/sink-/.test(m.parent?.name ?? '')), false)[0];
        if (hit) top = Math.max(top, hit.point.y - base);
      }
      return top;
    };
    const made = new Map<string, number>();
    const standing = (x: number, z: number, r: number) => {
      const key = `${x.toFixed(2)},${z.toFixed(2)},${r}`;
      let h = made.get(key);
      if (h === undefined) made.set(key, h = rays(x, z, r));
      return h;
    };
    const wrong = new Map<string, string>();
    for (const t of SAMPLES.filter((_, i) => i % 4 === 0)) {
      const all = [
        ...scene.tracks.filter((k) => k.characterId !== 'thorin').map((k) => ({ who: k.characterId, r: 0.22, ...at(k.characterId, t) })),
        ...crowd(t).map((f) => ({ who: `dwarf ${f.army}`, r: 0.28, x: f.x, z: f.z })),
      ].filter(onTile);
      for (const f of all) {
        const h = standing(f.x, f.z, f.r);
        if (h > 0.14 && !wrong.has(f.who)) wrong.set(f.who, `${f.who} has something ${h.toFixed(2)} high in them at ${t} (${f.x.toFixed(2)}, ${f.z.toFixed(2)})`);
      }
    }
    expect([...wrong.values()]).toEqual([]);
  });

  it('has no dwarf of the company inside another, or inside anybody named', () => {
    const worst = new Map<string, string>();
    for (const t of SAMPLES) {
      const figs = crowd(t).filter(onTile);
      const named = scene.tracks.map((k) => k.characterId).filter((id) => id !== 'thorin' && onTile(at(id, t)));
      figs.forEach((a, i) => {
        for (const b of figs.slice(i + 1)) if (apart(a, b) < 0.62) worst.set(`${a.army}/${b.army}`, `dwarves ${a.army} and ${b.army}: ${apart(a, b).toFixed(2)} at ${t}`);
        for (const id of named) if (apart(a, at(id, t)) < 0.52) worst.set(`${a.army}/${id}`, `dwarf ${a.army} and ${id}: ${apart(a, at(id, t)).toFixed(2)} at ${t}`);
      });
    }
    expect([...worst.values()]).toEqual([]);
  });

  it('walks the company at a walking pace on every clock it has, and no dwarf turns in a frame', () => {
    for (const [name, , clock] of CLOCKS) {
      const c = clock();
      armies().forEach((a, n) => {
        a.keyframes.slice(1).forEach((k, i) => {
          const from = a.keyframes[i]!, d = apart(k, from);
          if (d < 1e-3) return;
          const speed = (d * METRES) / (c.secondsAt(k.t) - c.secondsAt(from.t));
          expect(speed, `dwarf ${n} from ${from.t} (${name})`).toBeGreaterThanOrEqual(0.9);
          expect(speed, `dwarf ${n} from ${from.t} (${name})`).toBeLessThanOrEqual(1.6);
        });
      });
    }
    armies().forEach((a, n) => {
      const h = armyHeadings(a);
      let was = sampleArmy(a, 0, h).heading;
      for (let i = 1; i <= 4000; i++) {
        const now = sampleArmy(a, i / 4000, h).heading;
        const rate = Math.abs(Math.atan2(Math.sin(now - was), Math.cos(now - was))) * 180 / Math.PI / (scene.durationSeconds / 4000);
        expect(rate, `dwarf ${n} turns at ${i / 4000}`).toBeLessThan(360);
        was = now;
      }
    });
  });

  it('can be read muted, with nobody standing in anybody, marching on the spot or on a loop', () => {
    expectReadable(scene);
    expectNoCrowding(scene, undefined, (x, z) => ground(x, z));
    expectNoMarkingTime(scene);
    expectNoTiedLoops(scene);
  });

  it('has everyone facing somewhere before play is pressed', () => {
    for (const k of scene.tracks) if (onTile(k.keyframes[0]!)) expect(k.keyframes[0]!.look, k.characterId).toBeDefined();
    for (const a of armies()) expect(a.keyframes.length).toBeGreaterThan(0);
  });
});

describe('Thorin is laid to rest, seen', () => {
  // Nobody hides Thorin: most of his body is in sight at every moment, the face above all.
  it('has nobody hide Thorin, on the way in or on the tomb', () => {
    const group = host();
    const worst: string[] = [];
    for (const t of during(0, 1).filter((_, i) => i % 40 === 0)) {
      const me = drawn('thorin', t);
      const others = [group(t), ...scene.tracks.filter((k) => k.characterId !== 'thorin').map((k) => drawn(k.characterId, t).mesh)];
      const body = me.all.filter((_, i) => i % 12 === 0).map((v) => v.p);
      const head = me.all.filter((v) => v.bone === 'head').filter((_, i) => i % 3 === 0).map((v) => v.p);
      const seen = (ps: THREE.Vector3[]) => ps.filter((p) => !hidden(p, [...others, ...solid.filter((m) => !under(m, 'sink-arkenstone') && !under(m, 'sink-orcrist'))])).length / ps.length;
      const b = seen(body), h = seen(head);
      if (b < 0.7 || h < 0.75) worst.push(`t=${t.toFixed(3)}: ${(b * 100).toFixed(0)}% of him, ${(h * 100).toFixed(0)}% of his head`);
    }
    expect(worst).toEqual([]);
  }, 60_000);

  // What each passage names, at its own `t` and at the moments it is told.
  const HELD: [number, string[]][] = [
    [0.0, ['thorin', 'dain']],
    [0.04, ['thorin', 'dain']],
    [0.09, ['thorin']],
    [passage('stone'), ['thorin']],
    [0.2, ['thorin', 'bard']],
    [0.25, ['thorin', 'bard']],
    [passage('sword'), ['thorin']],
    [0.35, ['thorin', 'thranduil']],
    [0.45, ['thorin', 'thranduil']],
    [0.55, ['thorin', 'thranduil']],
    [passage('mourning'), ['thorin', 'bard', 'thranduil', 'dain', 'bilbo']],
    [0.64, ['thorin', 'bard', 'thranduil', 'dain', 'bilbo']],
    [passage('dain'), ['thorin', 'dain']],
    [0.77, ['dain', 'bard']],
    [0.81, ['dain', 'bard']],
    [passage('peace'), ['dain', 'bard', 'thranduil']],
    [0.92, ['dain', 'bard', 'thranduil', 'bilbo']],
    [1, ['thorin', 'dain', 'bard', 'thranduil', 'bilbo']],
  ];
  it.each(HELD)('holds them at t = %s on a monitor and a phone', (t, ids) => {
    expectInFrame(scene, t, ids);
    expectOnPhone(scene, t, ids);
  });

  it('keeps the camera calm: close enough to read faces, moving slowly', () => {
    for (const t of during(passage('stone') + 0.03, passage('dain') - 0.01)) {
      expect(framingAt(scene.camera, t)!.portrait ?? framingAt(scene.camera, t)!.width, `${t}`).toBeLessThanOrEqual(5);
    }
    const c = new EventClock(scene, null);
    for (const t of SAMPLES.slice(1)) {
      const a = framingAt(scene.camera, t - 0.0005)!, b = framingAt(scene.camera, t)!;
      const speed = apart(a, b) / (c.secondsAt(t) - c.secondsAt(t - 0.0005));
      expect(speed, `the camera at ${t}`).toBeLessThan(1.2);
    }
  });

  it('frames the arch at the start', () => {
    const shot = framingAt(scene.camera, 0)!;
    expect(inFrame(shot, ARCH.x, ARCH.z + 0.2, 0)).toBe(true);
    expect(onScreen(shot, ARCH.x, ARCH.z + 0.2, PHONE_ASPECT, 0, PHONE_CHROME)).toBe(true);
  });

  // The app's own layout at 1280x800 (src/style.css): the stage starts right of the sidebar, the
  // event's card floats over it and the caption begins about 590 px down.
  const CAPTION_TOP = 590;
  it.each([['open', 380], ['closed', 76]] as const)('keeps what a passage names clear of the card and the caption, sidebar %s', (_name, sidebar) => {
    const card = { left: sidebar + 20, right: sidebar + 340, top: 68, bottom: 250 };
    for (const [t, ids] of HELD) {
      const shot = framingAt(scene.camera, t)!;
      const ppu = (400 * zoomForShot(shot, (1280 - sidebar) / 800)) / HALF_HEIGHT;
      const screen = (x: number, y: number, z: number) => ({
        x: sidebar + (1280 - sidebar) / 2 + ((x - shot.x - (z - shot.z)) / Math.SQRT2) * ppu,
        y: 400 - (-(x - shot.x + z - shot.z) / Math.sqrt(6) + (y - 0.9) * Math.sqrt(2 / 3)) * ppu,
      });
      for (const id of ids) {
        const p = at(id, t), y = poseHeight(p, ground), tall = id === 'thorin' ? 0.45 : 0.82 * scaleOf(id);
        const foot = screen(p.x, y, p.z), head = screen(p.x, y + tall, p.z).y, half = 0.25;
        const clear = foot.x - half * ppu > card.right || foot.x + half * ppu < card.left || head > card.bottom || foot.y < card.top;
        expect(clear, `${id} behind the card at ${t}`).toBe(true);
        expect(foot.y, `${id} under the caption at ${t}`).toBeLessThan(CAPTION_TOP + 20);
        expect(foot.x - half * ppu, `${id} past the sidebar at ${t}`).toBeGreaterThan(sidebar);
        expect(foot.x + half * ppu, `${id} past the edge at ${t}`).toBeLessThan(1280);
      }
    }
  });
});

// The two carried things are variants of the figures who bring them (#256).
describe('the gifts in their hands', () => {
  const carried = async (id: string, file: string) => {
    const model = await loadCharacter(id, file);
    expect(model.clips.map((c) => c.name).sort()).toEqual(['idle', 'talk', 'walk']);
    return posedBy(model, 'idle', 0);
  };
  it('has Bard hold the stone before his chest, and the Elvenking the sword across both hands', async () => {
    const bard = await carried('bard', 'bard-stone');
    const elf = await carried('thranduil', 'thranduil-orcrist');
    const prop = elf.of(/^prop/);
    expect(prop.max.x - prop.min.x, 'the sword lies across him').toBeGreaterThan(0.35);
    expect(prop.max.z - prop.min.z, 'not pointing out of him').toBeLessThan(0.2);
    for (const side of ['hand.L', 'hand.R']) {
      const hand = elf.of(new RegExp(`^${side.replace('.', '\\.?')}$`));
      expect(prop.max.x, side).toBeGreaterThan(hand.min.x);
      expect(prop.min.x, side).toBeLessThan(hand.max.x);
      expect(Math.abs((prop.min.y + prop.max.y) / 2 - (hand.min.y + hand.max.y) / 2), side).toBeLessThan(0.1);
    }
    const stone = bard.of(/^prop/);
    expect(stone.min.y, 'at his breast').toBeGreaterThan(0.5);
    expect(stone.max.y).toBeLessThan(0.8);
    expect(stone.max.z, 'before him').toBeGreaterThan(0.1);
  });
});
