// "The Spiders of Mirkwood" (#292), read as the site reads it: the order of the scene passage by
// passage (docs/ART.md "Lessons from the Unexpected Party"), twelve cocoons hung from the kit's own
// points and cut free one at a time, the Ring's veil from the rescue to the cuts, and a file of
// walkers that never meets a trunk. Pure samplers on the real staging and the real kit.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { EventDetail } from '../src/data/types.ts';
import { groundHeight } from '../src/scene/diorama.ts';
import { FIGURE_HEIGHT } from '../src/scene/figure.ts';
import { parseModel } from '../src/scene/models.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { modelAt, onTile, poseHeight, samplePose, unseenAt } from '../src/timeline.ts';
import { expectInFrame, expectOnPhone, expectReadable } from './helpers/scene.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'spiders-of-mirkwood') as EventDetail;
const scaleOf = (id: string) => built.index.characters.find((c) => c.id === id)?.scale ?? 1;

const track = (id: string) => scene.tracks.find((t) => t.characterId === id)!;
const at = (id: string, t: number) => samplePose(track(id), t);
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const SAMPLES = Array.from({ length: 4001 }, (_, i) => i / 4000);
const between = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t <= to);
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

// Thorin is not here: the spiders have him (the thorin passage ends the scene without him).
const DWARVES = ['balin', 'dwalin', 'fili', 'kili', 'dori', 'nori', 'ori', 'oin', 'gloin', 'bifur', 'bofur', 'bombur'];
const COMPANY = [...DWARVES, 'bilbo'];
const COCOON = 'data/models/props/cocoon/cocoon.glb';
// The cocoon is `becomes` from the hoist, and the dwarf's own model returns at the cut.
const hoist = (id: string) => track(id).becomes!.find((b) => b.model)!.t;
const cut = (id: string) => track(id).becomes!.find((b, i) => !b.model && i > 0)!.t;

describe('the order of the scene', () => {
  it('hunger: twelve dwarves and Bilbo file in along the path, Bilbo last, and nobody is Thorin', () => {
    expect(scene.tracks.map((t) => t.characterId).sort()).toEqual([...COMPANY].sort());
    for (const id of COMPANY) expect(between(0, 0.3).some((t) => onTile(at(id, t))), `${id} comes in`).toBe(true);
    const last = COMPANY.map((id) => ({ id, s: between(0, 0.3).find((t) => onTile(at(id, t))) ?? 1 })).sort((a, b) => b.s - a.s)[0];
    expect(last.id).toBe('bilbo');
  });

  it('lights: the dwarves run to the feast while the lights show, and the fires are out when the dark falls', () => {
    // `sink-feast` is the feast going under: 0 while it stands, 1 when the dark has taken it
    const feast = (t: number) => kitAt(scene.kit, t).get('sink-feast') ?? 0;
    expect(feast(passage('lights') + 0.01)).toBe(0);
    expect(feast(0.3)).toBe(1);
    for (const id of DWARVES) expect(between(passage('lights'), 0.2).some((t) => at(id, t).action === 'run'), `${id} runs to the lights`).toBe(true);
  });

  it('web: Bilbo sleeps apart, wakes and fights the spider alone, and the dwarves are not on his side of the glade', () => {
    expect(between(0.26, 0.31).some((t) => at('bilbo', t).action === 'sleep')).toBe(true);
    expect(at('bilbo', passage('web') + 0.05).action).toBe('fight');
    for (const id of DWARVES) expect(apart(at(id, passage('web') + 0.05), at('bilbo', passage('web') + 0.05)), id).toBeGreaterThan(2);
  });

  it('sting: he names it after the fight, not at the same instant', () => {
    const thought = track('bilbo').keyframes.find((k) => /Sting/.test(k.thought?.en ?? ''))!;
    const end = between(passage('web'), 1).find((t) => at('bilbo', t).action !== 'fight' && t > passage('web') + 0.05)!;
    expect(thought.t).toBeGreaterThanOrEqual(end);
    expect(thought.t).toBeGreaterThanOrEqual(passage('sting'));
  });

  it('bundles: twelve cocoons hang by the time he finds them, each from its own point, 0.7 or more apart', () => {
    const t = passage('bundles') + 0.02;
    const hung = DWARVES.map((id) => ({ id, p: at(id, t), model: modelAt(track(id), t) }));
    for (const h of hung) {
      expect(h.model, `${h.id} is a cocoon`).toBe(COCOON);
      expect(h.p.y ?? 0, `${h.id} hangs above the ground`).toBeGreaterThan(0.5);
    }
    for (let i = 0; i < hung.length; i++) for (let j = i + 1; j < hung.length; j++) {
      expect(apart(hung[i].p, hung[j].p), `${hung[i].id} and ${hung[j].id}`).toBeGreaterThanOrEqual(0.7);
    }
  });

  it('bundles: the dwarves are hoisted in the dark, never before the lights have gone out', () => {
    for (const id of DWARVES) expect(hoist(id), id).toBeGreaterThan(0.28);
  });

  it('rescue: the Ring goes on after he has seen them, and comes off at the last cut, not before', () => {
    const on = SAMPLES.find((t) => unseenAt(track('bilbo'), t, scene.durationSeconds) > 0.5)!;
    const off = SAMPLES.find((t) => t > on && unseenAt(track('bilbo'), t, scene.durationSeconds) <= 0.5)!;
    expect(on).toBeGreaterThanOrEqual(passage('rescue') - 0.01);
    expect(on).toBeGreaterThan(passage('bundles'));
    expect(off).toBeGreaterThan(Math.max(...DWARVES.map(cut)) - 0.02);
    expect(off).toBeLessThanOrEqual(passage('thorin') + 0.01);
  });

  it('rescue: the cuts come in a row, one dwarf at a time, the nearest end of the line first', () => {
    const order = DWARVES.map((id) => ({ id, t: cut(id) })).sort((a, b) => a.t - b.t);
    for (let i = 1; i < order.length; i++) expect(order[i].t - order[i - 1].t, `${order[i - 1].id} then ${order[i].id}`).toBeGreaterThan(0.002);
    // each is cut with Bilbo beside it
    for (const { id, t } of order) {
      const hang = at(id, t - 0.001);
      expect(apart(at('bilbo', t), hang), `Bilbo is at ${id}'s bundle when it is cut`).toBeLessThan(1.6);
    }
  });

  it('thorin: the freed ring round Bilbo, and the thoughts follow what they answer (lesson 3)', () => {
    const when = (id: string, re: RegExp) => track(id).keyframes.find((k) => re.test(k.thought?.en ?? ''))!.t;
    expect(when('bilbo', /We are out/)).toBeGreaterThanOrEqual(passage('thorin'));
    expect(when('balin', /Wrapped tight/)).toBeGreaterThan(hoist('balin'));
    expect(when('bilbo', /There they hang/)).toBeGreaterThanOrEqual(passage('bundles'));
    for (const id of DWARVES) expect(onTile(at(id, 1)), `${id} is on the tile at the end`).toBe(true);
    expect(DWARVES.filter((id) => apart(at(id, 1), at('bilbo', 1)) < 4).length).toBeGreaterThan(6);
  });
});

describe('who is in sight, on a monitor and a phone', () => {
  it.each([
    ['hunger', 0.05, ['balin']],
    ['lights', passage('lights') + 0.01, DWARVES],
    ['web', passage('web') + 0.02, ['bilbo']],
    ['sting', passage('sting') + 0.02, ['bilbo']],
    ['bundles', passage('bundles') + 0.02, ['bilbo', 'balin', 'bombur']],
    ['rescue', passage('rescue') + 0.02, ['bilbo']],
    ['thorin', passage('thorin') + 0.02, ['bilbo', ...DWARVES]],
  ] as const)('%s (t = %s): who the passage names is in the shot', (_id, t, ids) => {
    expectInFrame(scene, t, ids);
    expectOnPhone(scene, t, ids);
  });

  it('can be read muted', () => expectReadable(scene));
});

// The trunks, ivy and rocks of the glade: what a walker may not pass through.
describe('the file walks clear of the glade’s trees', () => {
  const OBSTACLE = /^(mirk_bark|mirk_bark_pale|ivy|ivy_dark|lichen|rock_dark)$/;
  const faces: { triangle: THREE.Triangle; box: THREE.Box3; of: string }[] = [];
  let tile: THREE.Group;

  beforeAll(async () => {
    const bytes = fs.readFileSync(path.join(root, 'assets/kits/mirkwood/mirkwood.glb'));
    tile = new THREE.Group();
    tile.add((await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene);
    tile.updateMatrixWorld(true);
    tile.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !OBSTACLE.test((mesh.material as THREE.Material).name)) return;
      const position = mesh.geometry.getAttribute('position');
      const index = mesh.geometry.index!;
      for (let i = 0; i < index.count; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, index.getX(i + k)).applyMatrix4(mesh.matrixWorld));
        faces.push({ triangle: new THREE.Triangle(a, b, c), box: new THREE.Box3().setFromPoints([a, b, c]), of: (mesh.material as THREE.Material).name });
      }
    });
  });

  it('the kit has trunks to keep clear of', () => expect(faces.length).toBeGreaterThan(500));

  it.each(COMPANY)('%s never has a trunk, a bough or a rock in their width while on the ground', (id) => {
    const half = 0.246 * scaleOf(id);
    const tall = FIGURE_HEIGHT * scaleOf(id);
    const hits: string[] = [];
    for (const t of SAMPLES) {
      const p = at(id, t);
      if (!onTile(p) || (p.y ?? 0) > 0.5) continue;
      const feet = poseHeight(p, (x, z) => groundHeight(tile, x, z));
      const column = new THREE.Box3(new THREE.Vector3(p.x - half, feet + 0.15, p.z - half), new THREE.Vector3(p.x + half, feet + 0.9 * tall, p.z + half));
      const hit = faces.find((f) => column.intersectsBox(f.box) && column.intersectsTriangle(f.triangle));
      if (hit) hits.push(`${t.toFixed(3)} (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) ${hit.of}`);
    }
    expect(hits.slice(0, 5).join('; '), `${id} through the trees`).toBe('');
  });
});
