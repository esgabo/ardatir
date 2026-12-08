// The kit events, staged on the kits' real ground (#208): nobody at rest is inside what the kit
// built, whoever sits is on the seat, and the supper table and the bridge are gone round and over.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { EventDetail, Track } from '../src/data/types.ts';
import { groundHeight } from '../src/scene/diorama.ts';
import { FIGURE_HEIGHT } from '../src/scene/figure.ts';
import { parseModel } from '../src/scene/models.ts';
import { SIT_HIP } from '../src/scene/seats.ts';
import { onTile, samplePose } from '../src/timeline.ts';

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

interface Kit {
  tile: THREE.Group;
  /** What a ray dropped from `from` lands on. */
  under(x: number, z: number, from: number): { y: number; of: string } | undefined;
  /** What has a face inside `column`, plants apart: a post through a figure, not only a stump under it. */
  crossing(column: THREE.Box3): string | undefined;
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
    if (o.name === 'terrain' || o.name.startsWith('cover-') || o.name.startsWith('door')) return;
    if ((o as THREE.Mesh).isMesh) built.push(o as THREE.Mesh);
    o.children.forEach(gather);
  };
  gather(tile);
  const ray = new THREE.Raycaster();
  const faces = built.flatMap((mesh) => {
    const of = (mesh.material as THREE.Material).name;
    if (GROWING.test(of)) return [];
    const position = mesh.geometry.getAttribute('position');
    const index = mesh.geometry.index!;
    return Array.from({ length: index.count / 3 }, (_, i) => {
      const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, index.getX(3 * i + k)).applyMatrix4(mesh.matrixWorld));
      const triangle = new THREE.Triangle(a, b, c);
      return { of, triangle, box: new THREE.Box3().setFromPoints([a, b, c]) };
    });
  });
  const crossed = new Map<string, string | undefined>();
  // Figures at rest ask about the same spot at every sample: ask the kit once.
  const asked = new Map<string, { y: number; of: string } | undefined>();
  return {
    tile,
    under(x, z, from) {
      const spot = `${x.toFixed(3)} ${z.toFixed(3)} ${from.toFixed(3)}`;
      if (!asked.has(spot)) {
        ray.set(new THREE.Vector3(x, from, z), new THREE.Vector3(0, -1, 0));
        const hit = ray.intersectObjects(built, false)[0];
        asked.set(spot, hit && { y: hit.point.y, of: ((hit.object as THREE.Mesh).material as THREE.Material).name });
      }
      return asked.get(spot);
    },
    crossing(column) {
      const spot = [...column.min.toArray(), ...column.max.toArray()].map((n) => n.toFixed(3)).join(' ');
      if (!crossed.has(spot)) {
        crossed.set(spot, faces.find((f) => column.intersectsBox(f.box) && column.intersectsTriangle(f.triangle))?.of);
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
  const feet = groundHeight(kit.tile, pose.x, pose.z) + pose.y;
  const built = kit.under(pose.x, pose.z, feet + 0.55 * height(track));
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
          // Bilbo looks out of his own round door, with the bank of the hole in front of him.
          if (e.id === 'bilbo-runs-to-the-green-dragon' && track.characterId === 'bilbo' && t < 0.2) continue;
          const kit = kits.get(e.set!)!;
          const feet = groundHeight(kit.tile, p.x, p.z) + p.y;
          // The figure's own middle, from over its shins to its chest: standing against a rail or
          // beside a stump is fine, standing in one is not.
          const half = 0.05 * height(track);
          const of = kit.crossing(new THREE.Box3(
            new THREE.Vector3(p.x - half, feet + SKIN, p.z - half),
            new THREE.Vector3(p.x + half, feet + Math.max(0.6 * height(track), SKIN + 0.05), p.z + half),
          ));
          if (!of) continue;
          const key = `${e.id}/${track.characterId}/${p.x.toFixed(1)},${p.z.toFixed(1)}`;
          if (!wrong.has(key)) wrong.set(key, where(e, track, t, of));
        }
      }
    }
    expect([...wrong.values()]).toEqual([]);
  });

  it('whoever sits is on the seat', () => {
    const wrong = new Map<string, string>();
    let sat = 0;
    for (const e of events) {
      for (const track of e.tracks) {
        const body = characters.get(track.characterId)!.kind;
        if (body !== 'dwarf' && body !== 'hobbit') continue;
        for (const t of SAMPLES) {
          const p = samplePose(track, t);
          if (p.moving || (p.action !== 'sit' && p.action !== 'play')) continue;
          const { feet, built } = at(e, track, t);
          sat++;
          const gap = (built?.y ?? -Infinity) - (feet + SIT_HIP[body] * height(track));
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
          if (p.x > -0.5 && p.x < 3 && p.z > -4.3 && p.z < -3.75) wrong.add(`${e.id}/${track.characterId}`);
        }
      }
    }
    expect([...wrong]).toEqual([]);
  });

  // scripts/models/blender/bywater.py: bridge(), a deck 1.3 by 0.96 where the lane crosses the brook
  it('the bridge at Bywater is crossed on its deck, between the parapets', () => {
    const e = event('bilbo-runs-to-the-green-dragon');
    const BRIDGE = { x: -1.94, z: 0.97 };
    for (const id of ['bilbo', 'gandalf']) {
      const track = e.tracks.find((k) => k.characterId === id)!;
      let crossed = 0;
      for (const t of SAMPLES) {
        const p = samplePose(track, t);
        if (Math.abs(p.x - BRIDGE.x) > 0.55 || Math.abs(p.z - BRIDGE.z) > 0.55) continue;
        const { feet, built } = at(e, track, t);
        expect(built, where(e, track, t)).toBeDefined();
        expect(Math.abs(built!.y - feet), where(e, track, t, built!.of)).toBeLessThan(0.05);
        crossed++;
      }
      expect(crossed, `${id} crosses`).toBeGreaterThan(5);
    }
  });
});
