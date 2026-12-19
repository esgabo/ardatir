// Do walkers go through what a kit built, with their sides (#365)? A figure is 0.2–0.45 units to a
// side, so a middle that passes a wall is not a body that does (docs/ART.md, item 2). Each figure's
// half-width, measured on the model it wears, against the kit's triangles.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import type { EventDetail, Keyframe, Track } from '../../src/data/types.ts';
import { groundHeight } from '../../src/scene/diorama.ts';
import { kitAt, sinkMatrix } from '../../src/scene/kitState.ts';
import { parseModel } from '../../src/scene/models.ts';
import { FIGURE_HEIGHT } from '../../src/scene/seats.ts';
import { headingAt, modelAt, onTile, poseHeight, samplePose } from '../../src/timeline.ts';
import { vertices } from './model.ts';

const ROOT = path.resolve(import.meta.dirname, '../..');
/** What a kit draws over its ground and is walked on or through: paths, paving, mud. */
const SKIN = 0.15;
/** What a figure may walk among. */
const GROWING = /^(bracken|flower|clover|leaf|moss)/;
/** The side of a cell of the faces' lookup, in tile units. */
const CELL = 0.5;
/** Steeper than this, the ground is a wall (terrain is rock in the caves and halls). */
const WALL = 0.7;
/** How near its seat a walk is sitting down, and how much of a rise is a climb, in tile units. */
const SEAT_STEP = 0.65;
const CLIMB = 0.2;
const RESTS = new Set(['sit', 'play', 'sleep', 'lie']);

interface Face { of: string; sink?: string; burn?: string; triangle: THREE.Triangle }

export interface KitSolids {
  tile: THREE.Group;
  near(x: number, z: number, r: number, amounts: ReadonlyMap<string, number>): { of: string; triangle: THREE.Triangle }[];
  /**
   * How far inside `half` of (x, z) the kit reaches between `low` and `high`, and with what: a
   * depth of `half` is a thing through the middle. Parts are asked where `amounts` has them.
   */
  reach(x: number, z: number, low: number, high: number, half: number, amounts: ReadonlyMap<string, number>): { depth: number } | undefined;
}

const parse = (file: string) => {
  const b = fs.readFileSync(file);
  return parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
};

/** The nearest `p` comes to what of `triangle` lies between two heights, seen from above; Infinity if none does. */
function distance(triangle: THREE.Triangle, low: number, high: number, x: number, z: number): number {
  let shape = [triangle.a, triangle.b, triangle.c];
  for (const [limit, keep] of [[low, 1], [high, -1]] as const) {
    const next: THREE.Vector3[] = [];
    for (let i = 0; i < shape.length; i++) {
      const a = shape[i]!, b = shape[(i + 1) % shape.length]!;
      const da = (a.y - limit) * keep, db = (b.y - limit) * keep;
      if (da >= 0) next.push(a);
      if (da * db < 0) next.push(a.clone().lerp(b, da / (da - db)));
    }
    shape = next;
    if (!shape.length) return Infinity;
  }
  let inside = false, best = Infinity;
  for (let i = 0; i < shape.length; i++) {
    const a = shape[i]!, b = shape[(i + 1) % shape.length]!;
    if ((a.z > z) !== (b.z > z) && x < a.x + ((z - a.z) / (b.z - a.z)) * (b.x - a.x)) inside = !inside;
    const dx = b.x - a.x, dz = b.z - a.z, length = dx * dx + dz * dz;
    const u = length > 0 ? Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / length)) : 0;
    best = Math.min(best, Math.hypot(x - a.x - u * dx, z - a.z - u * dz));
  }
  return inside ? 0 : best;
}

export async function loadSolids(set: string): Promise<KitSolids> {
  const tile = new THREE.Group();
  tile.add((await parse(path.join(ROOT, 'assets', set.replace(/^data\/models\//, '')))).scene);
  tile.updateMatrixWorld(true);
  const cells = new Map<string, Face[]>();
  const moving: Face[] = [];
  const sunk = new Map<string, { foot: THREE.Vector3; height: number }>();
  const gather = (o: THREE.Object3D, ground: boolean, sink?: string, burn?: string) => {
    // Lids lift and doors swing open for whoever comes.
    if (o.name.startsWith('cover-') || o.name.startsWith('door') || o.name === 'sink-flowers') return;
    ground ||= o.name === 'terrain' || o.name === 'walk';
    if (o.name.startsWith('sink-') && !sink) {
      sink = o.name;
      const box = new THREE.Box3().setFromObject(o);
      sunk.set(sink, { foot: box.getCenter(new THREE.Vector3()).setY(box.min.y), height: box.max.y - box.min.y });
    }
    if (o.name.startsWith('burn-')) burn ??= o.name;
    const mesh = o as THREE.Mesh;
    const of = mesh.isMesh ? (mesh.material as THREE.Material).name : '';
    if (mesh.isMesh && !GROWING.test(of)) {
      const position = mesh.geometry.getAttribute('position'), index = mesh.geometry.index!;
      for (let i = 0; i < index.count; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, index.getX(i + k)).applyMatrix4(mesh.matrixWorld));
        const triangle = new THREE.Triangle(a, b, c);
        if (ground && Math.abs(triangle.getNormal(new THREE.Vector3()).y) >= WALL) continue;
        const face = { of, sink, burn, triangle };
        if (sink) { moving.push(face); continue; }
        for (let x = Math.floor(Math.min(a!.x, b!.x, c!.x) / CELL); x <= Math.floor(Math.max(a!.x, b!.x, c!.x) / CELL); x++) {
          for (let z = Math.floor(Math.min(a!.z, b!.z, c!.z) / CELL); z <= Math.floor(Math.max(a!.z, b!.z, c!.z) / CELL); z++) {
            const cell = cells.get(`${x},${z}`);
            if (cell) cell.push(face); else cells.set(`${x},${z}`, [face]);
          }
        }
      }
    }
    for (const child of o.children) gather(child, ground, sink, burn);
  };
  gather(tile, false);
  const moved = new Map<string, Face[]>();
  const movedBy = (part: string, amount: number) => {
    const key = `${part} ${amount.toFixed(2)}`;
    let out = moved.get(key);
    if (!out) {
      const at = sunk.get(part)!;
      const m = sinkMatrix(part, at.foot, at.height, amount);
      moved.set(key, out = moving.filter((f) => f.sink === part).map((f) => ({
        ...f, triangle: new THREE.Triangle(...[f.triangle.a, f.triangle.b, f.triangle.c].map((v) => v.clone().applyMatrix4(m)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]),
      })));
    }
    return out;
  };

  /** The faces that may be within `r` of (x, z), where `amounts` has their parts. */
  function near(x: number, z: number, r: number, amounts: ReadonlyMap<string, number>): Face[] {
    const out = new Set<Face>();
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) {
      for (let k = Math.floor((z - r) / CELL); k <= Math.floor((z + r) / CELL); k++) for (const f of cells.get(`${i},${k}`) ?? []) out.add(f);
    }
    for (const part of sunk.keys()) {
      const amount = amounts.get(part) ?? 0;
      if (amount >= 0.99) continue;
      for (const f of amount > 0 ? movedBy(part, amount) : moving.filter((f) => f.sink === part)) out.add(f);
    }
    // Flames are not there until their part burns.
    return [...out].filter((f) => !(f.burn && f.of.startsWith('glow-fire') && !(amounts.get(f.burn) ?? 0)));
  }

  return {
    tile,
    near,
    reach(x, z, low, high, half, amounts) {
      let worst: { depth: number } | undefined;
      for (const f of near(x, z, half, amounts)) {
        const depth = half - distance(f.triangle, low, high, x, z);
        if (depth > (worst?.depth ?? 0)) worst = { depth };
      }
      return worst;
    },
  };
}

const widths = new Map<string, Promise<number>>();

/**
 * Half the width of the widest stride of the model at `file` (under assets/), below 0.6 of its
 * height, for a figure drawn `scale` big: how far it reaches to either side of its middle. A
 * variant with no gait is measured as it stands.
 */
function halfWidthOf(file: string, scale: number): Promise<number> {
  const key = `${file} ${scale}`;
  let width = widths.get(key);
  if (!width) {
    widths.set(key, width = (async () => {
      const model = await parse(path.join(ROOT, 'assets', file));
      const tall = model.box.max.y - model.box.min.y;
      const size = (FIGURE_HEIGHT * scale) / tall;
      const gaits = model.clips.filter((c) => c.name === 'walk' || c.name === 'run');
      let half = 0;
      const look = () => {
        for (const v of vertices(model.scene)) {
          if ((v.p.y - model.box.min.y) / tall < 0.6 && !v.bone.startsWith('instrument')) half = Math.max(half, Math.abs(v.p.x) * size);
        }
      };
      if (!gaits.length) look();
      for (const clip of gaits) {
        const mixer = new THREE.AnimationMixer(model.scene);
        mixer.clipAction(clip).play();
        for (let i = 0; i < 8; i++) {
          mixer.setTime((clip.duration * i) / 8);
          look();
        }
        mixer.stopAllAction();
      }
      return half;
    })());
  }
  return width;
}

const clouds = new Map<string, Promise<THREE.Vector3[]>>();

/** The corners of the model at `file` through its walk, facing +z, feet at 0, `scale` big. */
function walkingCorners(file: string, scale: number): Promise<THREE.Vector3[]> {
  const key = `${file} ${scale}`;
  let cloud = clouds.get(key);
  if (!cloud) {
    clouds.set(key, cloud = (async () => {
      const model = await parse(path.join(ROOT, 'assets', file));
      const size = (FIGURE_HEIGHT * scale) / (model.box.max.y - model.box.min.y);
      const clip = model.clips.find((c) => c.name === 'walk' || c.name === 'run');
      // one corner to each 2 cm of the tile is enough of a body
      const out = new Map<string, THREE.Vector3>();
      const mixer = new THREE.AnimationMixer(model.scene);
      if (clip) mixer.clipAction(clip).play();
      for (let i = 0; i < 4; i++) {
        if (clip) mixer.setTime((clip.duration * i) / 4);
        for (const v of vertices(model.scene)) {
          if (v.bone.startsWith('instrument')) continue;
          const p = new THREE.Vector3(v.p.x, v.p.y - model.box.min.y, v.p.z).multiplyScalar(size);
          out.set(p.toArray().map((n) => Math.round(n / 0.02)).join(), p);
        }
      }
      return [...out.values()];
    })());
  }
  return cloud;
}

/**
 * How far the drawn body itself is through the kit: from the figure's own middle out to each of its
 * corners, the furthest a corner lies behind a face in the way, of those `counts` says count. Feet
 * are left to the ground's own tests.
 */
function through(
  kit: KitSolids, corners: THREE.Vector3[], at: THREE.Vector3, heading: number, amounts: ReadonlyMap<string, number>,
  counts: (of: string, depth: number) => boolean,
) {
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading);
  const points = corners.filter((p) => p.y > SKIN).map((p) => p.clone().applyQuaternion(turn).add(at));
  const reach = Math.max(0, ...points.map((p) => Math.hypot(p.x - at.x, p.z - at.z)));
  const near = kit.near(at.x, at.z, reach, amounts).map((f) => ({ ...f, box: new THREE.Box3().setFromPoints([f.triangle.a, f.triangle.b, f.triangle.c]) }))
    .filter((f) => f.box.max.x >= at.x - reach && f.box.min.x <= at.x + reach && f.box.max.z >= at.z - reach && f.box.min.z <= at.z + reach && f.box.max.y >= at.y + SKIN);
  let worst: { depth: number; of: string } | undefined;
  const ray = new THREE.Ray(), hit = new THREE.Vector3();
  for (const p of points) {
    const length = Math.hypot(p.x - at.x, p.z - at.z);
    if (length <= (worst?.depth ?? 0)) continue;
    ray.origin.set(at.x, p.y, at.z);
    ray.direction.set((p.x - at.x) / length, 0, (p.z - at.z) / length);
    for (const f of near) {
      if (f.box.min.y > p.y || f.box.max.y < p.y || !ray.intersectTriangle(f.triangle.a, f.triangle.b, f.triangle.c, false, hit)) continue;
      const depth = length - hit.distanceTo(ray.origin);
      if (depth > (worst?.depth ?? 0) && counts(f.of, depth)) worst = { depth, of: f.of };
    }
  }
  return worst;
}

export interface Contact {
  who: string;
  /** The kit's finish it is in. */
  of: string;
  /** How far the drawn body is through it, at its worst. */
  depth: number;
  t: number;
  x: number;
  z: number;
}

/** One hit, asked of the caller's allowances. */
export type Hit = Contact;

/**
 * Every walk, run or creep of every track of `detail` against its kit, `samples` times through the
 * event: the worst contact of each figure with each finish, among the hits deeper than `brush` that
 * `allowed` does not excuse. The figure's half-width is asked first, which is cheap, and its posed
 * corners only where that says something is near enough.
 */
export async function walkContacts(
  detail: EventDetail, kit: KitSolids, character: (id: string) => { scale?: number; model?: string },
  { brush, allowed, samples }: { brush: number; allowed: (hit: Hit) => boolean; samples: number },
): Promise<Contact[]> {
  const found = new Map<string, Contact>();
  for (const track of detail.tracks) {
    const { scale = 1, model } = character(track.characterId);
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const p = samplePose(track, t);
      if (!p.moving || !onTile(p) || p.aloft || p.mounted || !(p.action === 'walk' || p.action === 'run' || p.action === 'hide')) continue;
      if (sitting(track, t, p) || climbing(track, t)) continue;
      const worn = modelOf(track, t, model);
      if (!worn) continue;
      const half = await halfWidthOf(worn, scale);
      const feet = poseHeight(p, (x, z) => groundHeight(kit.tile, x, z));
      const amounts = kitAt(detail.kit, t);
      const close = kit.reach(p.x, p.z, feet + SKIN, feet + 0.6 * FIGURE_HEIGHT * scale, half, amounts);
      if (!close || close.depth <= brush) continue;
      const who = track.characterId;
      const hit = through(
        kit, await walkingCorners(worn, scale), new THREE.Vector3(p.x, feet, p.z), headingAt(track, t, detail.durationSeconds), amounts,
        (of, depth) => depth > brush && !allowed({ who, of, depth, t, x: p.x, z: p.z }),
      );
      if (!hit) continue;
      const key = `${who} ${hit.of}`;
      if (hit.depth > (found.get(key)?.depth ?? 0)) found.set(key, { who, of: hit.of, depth: hit.depth, t, x: p.x, z: p.z });
    }
  }
  return [...found.values()];
}

/** The keyframes a figure is between at t. */
function segment(track: Track, t: number): [Keyframe, Keyframe] {
  const ks = track.keyframes;
  let i = 0;
  while (i < ks.length - 1 && ks[i + 1]!.t <= t) i++;
  return [ks[i]!, ks[Math.min(i + 1, ks.length - 1)]!];
}

/**
 * Is this the last step onto a seat or a bed, or the first off it? There is no clip for sitting
 * down, so the walk ends in the thing sat on: that is the seat, not a wall.
 */
function sitting(track: Track, t: number, p: { x: number; z: number }): boolean {
  return segment(track, t).some((k) => RESTS.has(k.action ?? 'idle') && Math.hypot(p.x - k.x, p.z - k.z) <= SEAT_STEP);
}

/** Is this a climb (a wall being mounted, a stair taken in one go)? What is climbed is touched. */
function climbing(track: Track, t: number): boolean {
  const [a, b] = segment(track, t);
  return Math.abs((b.y ?? 0) - (a.y ?? 0)) > CLIMB;
}

/** The file (under assets/) of the model a figure is drawn with at t: its `becomes`, its track's or its own. */
function modelOf(track: Track, t: number, own: string | undefined): string | undefined {
  const worn = modelAt(track, t) ?? track.model ?? own;
  return worn && worn !== 'placeholder' ? worn.replace(/^data\/models\//, '') : undefined;
}
