// "Gandalf Leaves at the Forest Gate" (#291), read as the site reads it: who is where at each
// passage (the scene's order, docs/ART.md "Lessons from the Unexpected Party"), the ponies that go
// home, the horse he mounts, and a file of walkers that never touches the gate trees. Pure samplers
// on the real staging and the real kit.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { Beast, EventDetail } from '../src/data/types.ts';
import { EventClock } from '../src/eventClock.ts';
import { groundHeight } from '../src/scene/diorama.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { parseModel } from '../src/scene/models.ts';
import { FIGURE_HEIGHT } from '../src/scene/figure.ts';
import { onTile, poseHeight, samplePose } from '../src/timeline.ts';
import { expectInFrame, expectOnPhone, expectReadable } from './helpers/scene.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'gandalf-leaves-the-company') as EventDetail;
const scaleOf = (id: string) => built.index.characters.find((c) => c.id === id)?.scale ?? 1;

const track = (id: string) => scene.tracks.find((t) => t.characterId === id)!;
const at = (id: string, t: number) => samplePose(track(id), t);
const beast = (id: string) => scene.beasts!.find((b) => b.id === id)!;
const beastAt = (b: Beast, t: number) => samplePose({ characterId: b.id, keyframes: b.keyframes }, t);
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const SAMPLES = Array.from({ length: 4001 }, (_, i) => i / 4000);
const between = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t <= to);
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

const DWARVES = ['thorin', 'balin', 'dwalin', 'fili', 'kili', 'dori', 'nori', 'ori', 'oin', 'gloin', 'bifur', 'bofur', 'bombur'];
const COMPANY = [...DWARVES, 'bilbo'];
const PONIES = ['pony-bay', 'pony-dun', 'pony-grey'];
// The kit's places (scripts/models/blender/forest_gate.py): the middle of the gate, the great
// trees' roots (1.45 either side of it, across the path), and the way in.
const ARCH = { x: -4.3, z: -4.2 };

describe('the order of the scene', () => {
  it('edge: the company comes in at the near corner, with the ponies and Gandalf’s horse, and halts', () => {
    for (const id of [...COMPANY, 'gandalf']) {
      expect(onTile(at(id, 0)), `${id} starts on the tile`).toBe(true);
      expect(between(0, 0.1).some((t) => at(id, t).moving), `${id} walks in`).toBe(true);
      expect(at(id, 0.12).moving, `${id} has halted`).toBe(false);
    }
    expect(scene.beasts).toHaveLength(4);
    for (const b of scene.beasts!) expect(between(0, 0.1).some((t) => beastAt(b, t).moving), `${b.id} walks in`).toBe(true);
  });

  it('ponies: the packs are put down, the ponies are sent back the way they came and are gone before Gandalf speaks', () => {
    const packs = (t: number) => kitAt(scene.kit, t).get('sink-packs') ?? 0;
    expect([packs(passage('ponies') - 0.01), packs(passage('ponies') + 0.07)]).toEqual([1, 0]);
    for (const id of PONIES) {
      const b = beast(id);
      expect(beastAt(b, passage('ponies') + 0.02).moving, `${id} stands to be unloaded`).toBe(false);
      expect(between(passage('ponies'), passage('leaving')).some((t) => beastAt(b, t).moving), `${id} walks away`).toBe(true);
      expect(onTile(beastAt(b, passage('leaving'))), `${id} is gone`).toBe(false);
    }
  });

  it('leaving: Thorin and Bilbo stand nearest Gandalf', () => {
    const t = passage('leaving') + 0.05;
    const near = COMPANY.map((id) => ({ id, d: apart(at(id, t), at('gandalf', t)) })).sort((a, b) => a.d - b.d).slice(0, 2).map((n) => n.id);
    expect(near.sort()).toEqual(['bilbo', 'thorin']);
    expect(at('gandalf', t).action).toBe('talk');
  });

  it('leaving: Bilbo thinks after what he answers, not at the same instant (lesson 3)', () => {
    const when = (id: string, re: RegExp) => track(id).keyframes.find((k) => re.test(k.thought?.en ?? ''))!.t;
    expect(when('bilbo', /Gandalf, leaving/)).toBeGreaterThan(when('gandalf', /Urgent business/));
    expect(when('thorin', /We keep our promise/)).toBeGreaterThan(when('gandalf', /Stay on the path/));
    expect(when('bilbo', /kettle/)).toBeGreaterThan(passage('into'));
  });

  it('warning: he mounts his horse, and calls back from a little way off, turned towards them', () => {
    const horse = beast('horse-gandalf');
    expect(horse.model).toBe('data/models/props/pony/pony-grey.glb');
    expect(horse.scale).toBe(1.2);
    expect(horse.rider).toBe('gandalf');
    const early = at('gandalf', passage('warning') + 0.001);
    expect(early.mounted ?? false, 'still on foot as the warning begins').toBe(false);
    const t = passage('warning') + 0.12;
    expect(at('gandalf', t).mounted).toBe(true);
    expect(Math.min(...COMPANY.map((id) => apart(at('gandalf', t), at(id, t)))), 'a little way off').toBeGreaterThan(2.5);
    expect(horse.keyframes.some((k) => k.look && k.t > passage('warning')), 'faces them to say it').toBe(true);
  });

  it('into: Gandalf rides out of the tile before the company has gone far, Thorin leads the file', () => {
    expect(onTile(at('gandalf', 0.9))).toBe(false);
    const gate = (id: string) => SAMPLES.find((t) => t >= passage('into') && apart(at(id, t), ARCH) < 0.5) ?? Infinity;
    expect(gate('thorin')).toBeLessThan(1);
    for (const id of COMPANY.filter((c) => c !== 'thorin')) expect(gate(id), `${id} follows Thorin`).toBeGreaterThan(gate('thorin'));
    // nobody has gone in before the packs are taken up
    const taken = changes('sink-packs')[1];
    for (const id of COMPANY) expect(apart(at(id, taken), ARCH), `${id} is far from the arch when the packs go`).toBeGreaterThan(5);
    const packs = (t: number) => kitAt(scene.kit, t).get('sink-packs') ?? 0;
    expect([packs(passage('into') - 0.01), packs(passage('into') + 0.01)]).toEqual([0, 1]);
  });
});

// The heap of packs shows and goes as someone reaches it (the review of PR 392): never from nowhere.
const HEAP = { x: 4.5, z: 1.4 };   // forest_gate.py, PACKS
const REACH = 1.2;
function changes(part: string): number[] {
  const keys = scene.kit!.filter((k) => k.part === part);
  return keys.filter((k, i) => i > 0 && k.t === keys[i - 1].t && k.amount !== keys[i - 1].amount).map((k) => k.t);
}
describe('the heap of packs', () => {
  it('shows once and goes once', () => expect(changes('sink-packs')).toHaveLength(2));
  it.each([['appears', 0], ['vanishes', 1]])('%s with somebody within reach of it', (_, i) => {
    const t = changes('sink-packs')[i];
    const near = COMPANY.filter((id) => apart(at(id, t), HEAP) <= REACH);
    expect(near.length, `at ${t} the nearest is ${Math.min(...COMPANY.map((id) => apart(at(id, t), HEAP))).toFixed(2)} away`).toBeGreaterThan(0);
  });
  it('is unloaded after the ponies passage begins and taken up before the file reaches the path', () => {
    const [on, off] = changes('sink-packs');
    expect(on).toBeGreaterThan(passage('ponies'));
    expect(on).toBeLessThan(passage('leaving'));
    expect(off).toBeGreaterThan(passage('warning'));
    expect(off).toBeLessThanOrEqual(passage('into'));
  });
});

describe('who is in sight, on a monitor and a phone', () => {
  const FIGURES = [...COMPANY, 'gandalf'];
  it.each([
    ['edge', 0.001, FIGURES], ['edge', 0.08, FIGURES],
    ['ponies', passage('ponies') + 0.01, FIGURES], ['leaving', passage('leaving') + 0.01, FIGURES],
    // on a phone the warning is Gandalf and the two he spoke to; the rest are off its side
    ['warning', passage('warning') + 0.01, ['gandalf', 'thorin', 'bilbo']], ['into', passage('into') + 0.01, ['gandalf', 'thorin', 'bilbo']],
    ['into', 0.93, ['thorin', 'dwalin', 'bilbo', 'balin']],
  ] as const)('%s (t = %s): everyone the passage names is in the shot', (_id, t, ids) => {
    expectInFrame(scene, t, ids);
    expectOnPhone(scene, t, ids);
  });

  it('can be read muted', () => expectReadable(scene));
});

describe('the ponies and the horse', () => {
  it('walk at a walking pace on the muted clock', () => {
    const METRES = 1.05 / 0.82;
    const clock = new EventClock(scene, null);
    for (const b of scene.beasts!) {
      b.keyframes.slice(1).forEach((to, i) => {
        const from = b.keyframes[i];
        const gone = apart(from, to);
        if (gone < 1e-3) return;
        const speed = (gone * METRES) / (clock.secondsAt(to.t) - clock.secondsAt(from.t));
        expect(speed, `${b.id} ${from.t}-${to.t}`).toBeGreaterThanOrEqual(1);
        expect(speed, `${b.id} ${from.t}-${to.t}`).toBeLessThanOrEqual(1.6);
      });
    }
  });
});

// The gate trees' trunks, ivy and lichen, and the rocks on the path: what a walker may not pass through
// (the review of PR 387: Kili and Bifur walked through a trunk).
describe('the file walks clear of the gate trees', () => {
  const OBSTACLE = /^(mirk_bark|mirk_bark_pale|ivy|ivy_dark|lichen|rock_dark)$/;
  const faces: { triangle: THREE.Triangle; box: THREE.Box3; of: string }[] = [];
  let tile: THREE.Group;

  beforeAll(async () => {
    const bytes = fs.readFileSync(path.join(root, 'assets/kits/mirkwood/forest-gate.glb'));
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

  it('the kit has trunks to keep clear of', () => expect(faces.length).toBeGreaterThan(1000));

  it.each([...COMPANY, 'gandalf'])('%s never has a trunk, a bough or a rock in their width', (id) => {
    const half = 0.246 * scaleOf(id);                                 // what the build gives a figure
    const tall = FIGURE_HEIGHT * scaleOf(id);
    const hits: string[] = [];
    for (const t of SAMPLES) {
      const p = at(id, t);
      if (!onTile(p)) continue;
      const feet = poseHeight(p, (x, z) => groundHeight(tile, x, z));
      const column = new THREE.Box3(new THREE.Vector3(p.x - half, feet + 0.15, p.z - half), new THREE.Vector3(p.x + half, feet + 0.9 * tall, p.z + half));
      const hit = faces.find((f) => column.intersectsBox(f.box) && column.intersectsTriangle(f.triangle));
      if (hit) hits.push(`${t.toFixed(3)} (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) ${hit.of}`);
    }
    expect(hits.slice(0, 5).join('; '), `${id} through the gate trees`).toBe('');
  });

  it('under the arch they keep to the way in, a shoulder either side of its middle', () => {
    const toward = { x: -Math.SQRT1_2, z: -Math.SQRT1_2 };
    const across = (p: { x: number; z: number }) => Math.abs((p.x - ARCH.x) * -toward.z + (p.z - ARCH.z) * toward.x);
    let under = 0;
    for (const id of COMPANY) {
      for (const t of between(passage('into'), 1)) {
        const p = at(id, t);
        if (apart(p, ARCH) > 1.6) continue;
        under++;
        expect(across(p), `${id} at ${t} under the arch`).toBeLessThanOrEqual(0.4);
      }
    }
    expect(under, 'someone goes in').toBeGreaterThan(0);
  });

});
