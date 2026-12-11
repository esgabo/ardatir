// "A Chance Meeting in Bree" (#287), read as the site reads it: who is where at each passage (the
// scene's order, docs/ART.md "Lessons from the Unexpected Party"), and that the way in to the table
// is through the door and round the chair, never through it. Pure samplers on the real staging.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { EventDetail } from '../src/data/types.ts';
import { FIGURE_HEIGHT } from '../src/scene/figure.ts';
import { parseModel } from '../src/scene/models.ts';
import { revealAt } from '../src/scene/reveal.ts';
import { headingAt, onTile, poseHeight, samplePose } from '../src/timeline.ts';
import { groundHeight } from '../src/scene/diorama.ts';
import { expectInFrame, expectOnPhone, expectSeated } from './helpers/scene.ts';

// The kit as authored: the bake joins faces under one name and this wants to know which are wood.
vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'meeting-in-bree') as EventDetail;

const track = (id: string) => scene.tracks.find((t) => t.characterId === id)!;
const at = (id: string, t: number) => samplePose(track(id), t);
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const endOf = (id: string) => scene.narration[scene.narration.findIndex((n) => n.id === id) + 1]?.t ?? 1;
const SAMPLES = Array.from({ length: 2001 }, (_, i) => i / 2000);
const between = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t <= to);
const first = (is: (t: number) => boolean) => SAMPLES.find(is) ?? NaN;
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const scaleOf = (id: string) => (built.index.characters.find((c) => c.id === id) as { scale?: number }).scale ?? 1;

/** The front door of the inn (scripts/models/blender/bree.py): its centre x, and the wall's z. */
const DOOR = { x: -1.5, z: -1.7 };
/** The table by the fire, with the high chair at its west end and the stool at its east. */
const CHAIR = { x: -3.85, z: -3.5 };
const STOOL = { x: -1.45, z: -3.5 };
const ROAD_Z = 0.5;
/** The floor of the inn, and how high the seat of its high chair is above it with its thickness: nothing above is the seat's. */
const FLOOR = 0.42;
const SEAT_TOP = 0.5;

/** Is `who` turned toward `to` at t (within 30°)? */
const faces = (who: string, to: { x: number; z: number }, t: number) => {
  const p = at(who, t);
  const off = headingAt(track(who), t, scene.durationSeconds) - Math.atan2(to.x - p.x, to.z - p.z);
  return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < Math.PI / 6;
};

describe('the order of the scene', () => {
  it('worry: Gandalf is on the tile from the first frame, walks west along the Road and stops, troubled', () => {
    expect(onTile(at('gandalf', 0))).toBe(true);
    expect(at('gandalf', 0).moving).toBe(true);
    expect(at('gandalf', 0).x).toBeGreaterThan(4);
    expect(at('gandalf', 0).z).toBeGreaterThan(ROAD_Z - 0.8);
    expect(at('gandalf', 0).z).toBeLessThan(ROAD_Z + 0.8);
    for (const t of between(0.07, 0.17)) expect(at('gandalf', t).moving, `${t}`).toBe(false);
    // his eyes on the north
    const stopped = at('gandalf', 0.1);
    expect(Math.abs(Math.sin(headingAt(track('gandalf'), 0.1, scene.durationSeconds))), 'faces north').toBeLessThan(0.3);
    expect(Math.cos(headingAt(track('gandalf'), 0.1, scene.durationSeconds))).toBeLessThan(-0.9);
    expect(stopped.thought?.en).toMatch(/Sauron/);
  });

  it('worry: nobody else is on the tile, and the one who comes next is behind him', () => {
    for (const t of between(0, 0.14)) expect(onTile(at('thorin', t)), `${t}`).toBe(false);
    // Thorin comes up the Road from the east, behind Gandalf, never ahead of him
    for (const t of between(0, passage('inn'))) expect(at('thorin', t).x, `${t}`).toBeGreaterThan(at('gandalf', t).x);
    const enters = first((t) => onTile(at('thorin', t)));
    expect(enters).toBeGreaterThanOrEqual(passage('road') - 0.01);
    expect(enters).toBeLessThan(passage('road') + 0.06);
  });

  it('road: Thorin catches him up on the Road and they talk, face to face', () => {
    const t = passage('road') + 0.16;
    const g = at('gandalf', t), th = at('thorin', t);
    expect(apart(g, th)).toBeLessThan(2);
    expect(apart(g, th)).toBeGreaterThan(1);
    expect(g.moving || th.moving).toBe(false);
    expect(faces('gandalf', th, t), 'Gandalf faces Thorin').toBe(true);
    expect(faces('thorin', g, t), 'Thorin faces Gandalf').toBe(true);
    expect(at('thorin', passage('road') + 0.01).thought).toBeUndefined();
  });

  it('inn: they go west along the Road, up to the door and in, Gandalf first, and sit at the table', () => {
    const before = passage('inn') + 0.03;
    for (const id of ['gandalf', 'thorin']) expect(at(id, before).z, `${id} is on the Road`).toBeGreaterThan(-0.5);
    const through = (id: string) => first((t) => t > passage('inn') && at(id, t).z < DOOR.z - 0.2);
    expect(through('gandalf')).toBeLessThan(through('thorin'));
    for (const id of ['gandalf', 'thorin']) expect(Math.abs(at(id, through(id)).x - DOOR.x), `${id} at the door`).toBeLessThan(0.3);
    // the lid is off before either is inside and behind the wall
    for (const id of ['gandalf', 'thorin']) {
      expect(revealAt(scene.reveal, through(id) + 0.01).front, `front at ${id} inside`).toBeGreaterThan(0.85);
      expect(revealAt(scene.reveal, through(id) + 0.03).roof, `roof at ${id} inside`).toBeGreaterThan(0.3);
    }
    const sat = (id: string) => first((t) => t > passage('inn') && at(id, t).action === 'sit');
    expect(sat('gandalf')).toBeLessThan(passage('plan'));
    expect(sat('thorin')).toBeLessThan(passage('plan'));
    expect(apart(at('gandalf', passage('plan')), CHAIR)).toBeLessThan(0.05);
    expect(apart(at('thorin', passage('plan')), STOOL)).toBeLessThan(0.05);
    expect(scene.sound?.find((s) => s.cue === 'door')?.t).toBeGreaterThan(through('gandalf') - 0.02);
    expect(scene.sound?.find((s) => s.cue === 'door')?.t).toBeLessThan(through('gandalf') + 0.02);
  });

  it('plan: Thorin speaks of an army and Gandalf of stealth, each thought after what it answers', () => {
    const army = first((t) => /army/.test(at('thorin', t).thought?.en ?? ''));
    const stealth = first((t) => /Stealth/.test(at('gandalf', t).thought?.en ?? ''));
    expect(army).toBeGreaterThan(passage('plan'));
    expect(stealth).toBeGreaterThan(passage('plan'));
    expect(Math.max(army, stealth)).toBeLessThan(passage('burglar'));
  });

  it('burglar: Gandalf names Bilbo, and Thorin, still in his seat, is doubtful', () => {
    const bilbo = first((t) => /Bilbo/.test(at('gandalf', t).thought?.en ?? ''));
    const doubt = first((t) => /hobbit/.test(at('thorin', t).thought?.en ?? ''));
    expect(bilbo).toBeGreaterThan(passage('burglar'));
    expect(doubt).toBeGreaterThan(bilbo - 0.001);
    for (const id of ['gandalf', 'thorin']) {
      expect(at(id, 1).action, id).toBe('sit');
      expect(at(id, doubt).moving, id).toBe(false);
    }
  });

  it('seats: Gandalf sits in the chair and Thorin on the stool, each facing the other', () => {
    const t = passage('plan') + 0.05;
    expectSeated(scene, ['gandalf'], t, t, { body: 'tallfolk', height: 0.44 });
    expectSeated(scene, ['thorin'], t, t, { body: 'dwarf', height: 0.36 });
    expect(faces('gandalf', STOOL, t), 'Gandalf faces the stool').toBe(true);
    expect(faces('thorin', CHAIR, t), 'Thorin faces the chair').toBe(true);
  });
});

describe('what is seen', () => {
  const NAMED: Record<string, string[]> = {
    worry: ['gandalf'], road: ['gandalf', 'thorin'], inn: ['gandalf', 'thorin'], plan: ['gandalf', 'thorin'], burglar: ['gandalf', 'thorin'],
  };

  it('names every passage', () => expect(Object.keys(NAMED)).toEqual(scene.narration.map((n) => n.id)));

  it.each(Object.entries(NAMED))('%s: whoever it names is in frame, and whole on a phone', (id, ids) => {
    for (const t of [passage(id), (passage(id) + endOf(id)) / 2, endOf(id) - 0.005]) {
      // Thorin is still coming up the Road when the telling of him begins: he is looked for once he is on the tile.
      const here = ids.filter((who) => onTile(at(who, t)));
      expect(here.length, `${id} at ${t} has someone to look for`).toBeGreaterThan(0);
      if (id === 'road' && t === passage(id)) expect(here).toEqual(['gandalf']);
      expectInFrame(scene, t, here);
      expectOnPhone(scene, t, here);
    }
  });

  it('every shot is written for a phone', () => {
    expect(scene.camera!.length).toBeGreaterThan(0);
    for (const k of scene.camera!) expect(k.portrait, `camera at ${k.t}`).toBeDefined();
    for (const k of scene.camera!.filter((c) => c.t >= passage('plan'))) expect(k.portrait!, `camera at ${k.t}`).toBeLessThan(3.5);
  });

  it('the hour goes from evening to the fire: dark outside by the door, the hearth the light of the table', () => {
    expect(scene.light![0].preset).toBe('evening');
    expect(scene.light!.at(-1)!.preset).toBe('firelight');
    const lit = scene.light!.find((k) => k.preset === 'firelight')!.t;
    expect(lit).toBeLessThan(passage('plan'));
  });
});

describe('the way in is round the furniture, not through it', () => {
  let faces: { triangle: THREE.Triangle; box: THREE.Box3; of: string }[] = [];
  let tile: THREE.Group;
  beforeAll(async () => {
    const b = fs.readFileSync(path.join(root, 'assets', scene.set!.replace(/^data\/models\//, '')));
    tile = new THREE.Group();
    tile.add((await parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)).scene);
    tile.updateMatrixWorld(true);
    tile.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || /^(terrain|walk|door)/.test(o.name) || /^cover-/.test(o.parent?.name ?? '') || o.name.startsWith('cover-')) return;
      const position = mesh.geometry.getAttribute('position');
      const index = mesh.geometry.index!;
      for (let i = 0; i < index.count / 3; i++) {
        const [a, b2, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, index.getX(3 * i + k)).applyMatrix4(mesh.matrixWorld));
        faces.push({ triangle: new THREE.Triangle(a, b2, c), box: new THREE.Box3().setFromPoints([a, b2, c]), of: (mesh.material as THREE.Material).name });
      }
    });
  });

  it.each(['gandalf', 'thorin'])('%s: from the door to the seat, nothing the kit built is through their middle', (id) => {
    const height = FIGURE_HEIGHT * scaleOf(id);
    const wrong = new Set<string>();
    // up to the seat; the last stretch is the figure lowering itself onto it, so there only what
    // stands above the seat (the arms of a chair) counts: the seat itself is under them
    const ks = track(id).keyframes;
    const sitting = ks.find((k) => k.action === 'sit')!.t;
    const walked = ks[ks.indexOf(ks.find((k) => k.action === 'sit')!) - 1].t;
    for (const t of between(passage('inn'), sitting)) {
      const p = at(id, t);
      if (!onTile(p)) continue;
      const feet = poseHeight(p, (x, z) => groundHeight(tile, x, z));
      const half = 0.05 * height;
      const column = new THREE.Box3(new THREE.Vector3(p.x - half, feet + 0.12, p.z - half), new THREE.Vector3(p.x + half, feet + 0.6 * height, p.z + half));
      const hit = faces.find((f) => (t <= walked || f.box.min.y > FLOOR + SEAT_TOP) && !/^(leaf|flower|clover)/.test(f.of) && column.intersectsBox(f.box) && column.intersectsTriangle(f.triangle));
      if (hit) wrong.add(`${id} at t=${t.toFixed(3)} (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) in ${hit.of}`);
    }
    expect([...wrong].slice(0, 3)).toEqual([]);
  });
});

describe('what hangs on a lid goes with it (the review of PR 376)', () => {
  it.each([['sign_board', 'cover-roof'], ['pony_white', 'cover-roof'], ['cloak_green', 'cover-front']])('%s is in %s, so it is not left in the air when the cover lifts', async (material, cover) => {
    const b = fs.readFileSync(path.join(root, 'assets', scene.set!.replace(/^data\/models\//, '')));
    const kit = (await parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)).scene;
    const owners = new Set<string>();
    kit.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || (mesh.material as THREE.Material).name !== material) return;
      let up: THREE.Object3D | null = o;
      while (up && !up.name.startsWith('cover-')) up = up.parent;
      owners.add(up?.name ?? 'the tile');
    });
    expect([...owners]).toEqual([cover]);
  });
});
