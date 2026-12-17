// The Lonely Mountain's secret door (#277; The Hobbit ch. 11): the hidden bay on the western side, the
// smooth wall with a door nobody can see, the flake that falls from the keyhole in the last light and
// the leaf that swings inward. Read from the packed kit, which the staging (#296) will stand on.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { parseModel } from '../src/scene/models.ts';
import { loadSet } from '../src/scene/sets.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));
// The set reads this kit from disk instead of the network.
vi.mock('../src/scene/models', async (original) => {
  const real = await original<typeof import('../src/scene/models')>();
  const fs = await import('node:fs'), path = await import('node:path');
  return { ...real, loadModel: () => {
    const b = fs.readFileSync(path.join(import.meta.dirname, '../assets/kits/erebor/secret-door.glb'));
    return real.parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
  } };
});

const root = path.resolve(import.meta.dirname, '..');
const details = buildContent(path.join(root, 'content')).details;
const KIT = 'assets/kits/erebor/secret-door.glb';
const SET = 'data/models/kits/erebor/secret-door.glb';

// The tile's own numbers (scripts/models/blender/erebor_door.py, docs/MODELS.md).
const WALL_Z = -4.8;                               // the smooth wall's face
const DOOR = { x0: 0.05, x1: 0.8, height: 1.2 };   // three feet by five (ch. 11)
const KEYHOLE = { x: 0.23, y: 0.72 };              // three feet from the ground, by the leaf's free edge
const STONE = { x: -1.1, z: -2.9, top: 0.32 };     // the grey stone the thrush knocks on
const STEP = { x: -3.7, z: 0.9, top: 0.2 };       // the step Bilbo sits on, looking west
const EDGE = 7;                                     // the tile is 14 units across
const LEAVES = ['sink-door-shut', 'sink-door-a1', 'sink-door-a2', 'sink-door-open'];

const events = details.filter((d) => d.set === SET);
let tile: THREE.Group;

beforeAll(async () => {
  const bytes = fs.readFileSync(path.join(root, KIT));
  tile = (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene as THREE.Group;
  tile.updateMatrixWorld(true);
});

const node = (name: string) => {
  const o = tile.getObjectByName(name);
  if (!o) throw new Error(`no node ${name}`);
  return o;
};
const meshesUnder = (o: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  o.traverse((c) => { if ((c as THREE.Mesh).isMesh) out.push(c as THREE.Mesh); });
  return out;
};
const box = (name: string) => new THREE.Box3().setFromObject(node(name), true);

/** The meshes on screen with `parts` shown of those a staging switches. */
function shown(parts: readonly string[]): THREE.Mesh[] {
  const switched = [...LEAVES, 'sink-flake', 'burn-ray'];
  return meshesUnder(tile).filter((m) => {
    for (let p: THREE.Object3D | null = m; p; p = p.parent) if (switched.includes(p.name)) return parts.includes(p.name);
    return true;
  });
}

// The diorama looks from the south-east, about 35 degrees down (dioramaStage.ts).
const EL = (35 * Math.PI) / 180;
const TO_CAMERA = new THREE.Vector3(Math.cos(EL) / Math.SQRT2, Math.sin(EL), Math.cos(EL) / Math.SQRT2);
const firstFromCamera = (at: THREE.Vector3, meshes: THREE.Mesh[]) => {
  const ray = new THREE.Raycaster(at.clone().addScaledVector(TO_CAMERA, 30), TO_CAMERA.clone().negate(), 0, 30 + 0.02);
  return ray.intersectObjects(meshes, false)[0];
};
const under = (o: THREE.Object3D, name: string): boolean => o.name === name || (!!o.parent && under(o.parent, name));

describe('the secret door kit', () => {
  it('is the secret door’s set and within the kit budget', () => {
    expect(events.map((e) => e.id)).toContain('the-secret-door');
    expect(fs.statSync(path.join(root, KIT)).size).toBeLessThanOrEqual(MODEL_BUDGETS.kits);
  });

  it('has the ground, the path, the leaf at four angles, the flake, the last ray and its fire marker', () => {
    for (const n of ['terrain', 'walk', ...LEAVES, 'sink-flake', 'burn-ray', 'fx-fire-ray']) expect(tile.getObjectByName(n), n).toBeDefined();
    expect(under(node('fx-fire-ray'), 'burn-ray')).toBe(true);
    // nothing opens by itself when a dwarf walks up to the wall (`door*` swings on proximity)
    const byProximity: string[] = [];
    tile.traverse((o) => { if (o.name.startsWith('door')) byProximity.push(o.name); });
    expect(byProximity).toEqual([]);
  });

  it('lights the ray and the keyhole’s rim as one fire, with nothing in it that would only char', () => {
    const names = meshesUnder(node('burn-ray')).map((m) => (m.material as THREE.Material).name);
    expect(names.length).toBeGreaterThan(0);
    expect(names.filter((n) => !n.startsWith('glow-fire'))).toEqual([]);
  });

  it('shows no sign of a door: the shut leaf lies in the wall’s face, in the wall’s own colour', () => {
    const leaf = box('sink-door-shut');
    expect(Math.abs(leaf.max.z - WALL_Z)).toBeLessThan(0.02);
    expect(leaf.min.x).toBeCloseTo(DOOR.x0, 1);
    expect(leaf.max.x).toBeCloseTo(DOOR.x1, 1);
    expect(leaf.max.y - Math.max(0, leaf.min.y)).toBeCloseTo(DOOR.height, 1);
    // What the camera sees either side of the jamb is one plane and one colour.
    const meshes = shown(['sink-door-shut']);
    const seen = (x: number, y: number) => {
      const ray = new THREE.Raycaster(new THREE.Vector3(x, y, 0), new THREE.Vector3(0, 0, -1));
      const hit = ray.intersectObjects(meshes, false)[0];
      const mesh = hit.object as THREE.Mesh;
      const colour = mesh.geometry.getAttribute('color');
      const base = (mesh.material as THREE.MeshStandardMaterial).color.clone();
      if (colour) base.multiply(new THREE.Color(colour.getX(hit.face!.a), colour.getY(hit.face!.a), colour.getZ(hit.face!.a)));
      return { z: hit.point.z, colour: base };
    };
    for (const [inside, outside] of [[DOOR.x0 + 0.08, DOOR.x0 - 0.08], [DOOR.x1 - 0.08, DOOR.x1 + 0.08]]) {
      const a = seen(inside, 0.4), b = seen(outside, 0.4);
      expect(Math.abs(a.z - b.z)).toBeLessThan(0.01);
      for (const k of ['r', 'g', 'b'] as const) expect(Math.abs(a.colour[k] - b.colour[k])).toBeLessThan(0.012);
    }
  });

  // Packed apart from the wall, a leaf that only meets the doorway's edge leaves a hairline round itself; and a
  // thick scale over the keyhole is outlined by the light. Both point at what nobody has found yet.
  it('laps the leaf behind the doorway’s edges and lays the flake close on the face', () => {
    const leaf = box('sink-door-shut');
    expect(leaf.min.x).toBeLessThan(DOOR.x0 - 0.01);
    expect(leaf.max.x).toBeGreaterThan(DOOR.x1 + 0.01);
    expect(leaf.max.y).toBeGreaterThan(DOOR.height + 0.01);
    expect(box('sink-flake').max.z - WALL_Z).toBeLessThan(0.06);
  });

  it('swings the leaf inward a step at a time', () => {
    const reach = LEAVES.map((n) => box(n).min.z);
    for (let i = 1; i < reach.length; i++) expect(reach[i], LEAVES[i]).toBeLessThan(reach[i - 1] - 0.15);
  });

  // Hinged on the east jamb, so the swung leaf turns its back on the camera and the opening reads dark.
  it('opens onto the dark: the camera looks past the open leaf into a tunnel', () => {
    for (const [x, y] of [[0.2, 0.4], [0.3, 0.6], [0.4, 0.8]]) {
      // from just in front of the wall's face, on along the camera's line of sight
      const ray = new THREE.Raycaster(new THREE.Vector3(x, y, WALL_Z + 0.001), TO_CAMERA.clone().negate());
      const behind = ray.intersectObjects(shown(['sink-door-open']), false)[0];
      expect((behind.object as THREE.Mesh).material, `${x},${y}`).toMatchObject({ name: 'tunnel_dark' });
    }
  });

  // A seam down the wall from a jamb would draw the door's outline for anyone to see.
  it('runs no edge of rock up the wall from the jambs', () => {
    const seams: string[] = [];
    for (const m of shown(['sink-door-shut'])) {
      if ((m.material as THREE.Material).name !== 'smooth_rock') continue;
      const p = m.geometry.getAttribute('position'), index = m.geometry.index!;
      for (let i = 0; i < index.count; i += 3) {
        const v = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, index.getX(i + k)).applyMatrix4(m.matrixWorld));
        for (const x of [DOOR.x0, DOOR.x1]) {
          if (v.every((q) => Math.abs(q.x - x) < 0.01) && Math.max(...v.map((q) => q.y)) > DOOR.height + 0.05) seams.push(`x = ${x}`);
        }
      }
    }
    expect(seams).toEqual([]);
  });

  it('hides the keyhole under the flake, and shows it to the camera once the flake has gone', () => {
    const at = new THREE.Vector3(KEYHOLE.x, KEYHOLE.y, WALL_Z + 0.012);
    const covered = firstFromCamera(at, shown(['sink-door-shut', 'sink-flake']))!;
    expect(under(covered.object, 'sink-flake')).toBe(true);
    const bare = firstFromCamera(at, shown(['sink-door-shut']))!;
    expect(under(bare.object, 'sink-door-shut')).toBe(true);
    expect(bare.point.distanceTo(at)).toBeLessThan(0.03);
  });

  it('keeps the grey stone clear for the thrush, its top where the recipe says', () => {
    const meshes = shown(['sink-door-shut']);
    const down = new THREE.Raycaster(new THREE.Vector3(STONE.x, 5, STONE.z), new THREE.Vector3(0, -1, 0));
    expect(down.intersectObjects(meshes, false)[0].point.y).toBeCloseTo(STONE.top, 1);
    const at = new THREE.Vector3(STONE.x, STONE.top + 0.12, STONE.z);
    expect(firstFromCamera(at, meshes)).toBeUndefined();
  });

  it('lets the camera over its own side: the whole floor of the bay and the path are in sight', () => {
    const meshes = shown(['sink-door-shut']);
    const floor = meshesUnder(node('terrain')).concat(meshesUnder(node('walk')));
    const hidden: string[] = [];
    let looked = 0;
    for (let x = -3; x <= 3.01; x += 1) {
      for (let z = -3.8; z <= 3.01; z += 0.85) {
        if (Math.hypot(x - STONE.x, z - STONE.z) < 0.9) continue;
        const ray = new THREE.Raycaster(new THREE.Vector3(x, 5, z), new THREE.Vector3(0, -1, 0));
        const y = ray.intersectObjects(floor, false)[0].point.y;
        const hit = firstFromCamera(new THREE.Vector3(x, y + 0.4, z), meshes);
        looked++;
        if (hit) hidden.push(`${x},${z.toFixed(2)} behind ${(hit.object as THREE.Mesh).parent?.name}`);
      }
    }
    expect(looked).toBeGreaterThan(40);
    expect(hidden).toEqual([]);
  });

  it('has a low step off to the west of the door for Bilbo to sit on, looking out', () => {
    const meshes = shown(['sink-door-shut']);
    const down = (x: number, z: number) => new THREE.Raycaster(new THREE.Vector3(x, 5, z), new THREE.Vector3(0, -1, 0)).intersectObjects(meshes, false)[0];
    // flat enough for a seat: the same height either way along it
    for (const z of [STEP.z - 0.4, STEP.z, STEP.z + 0.4]) {
      const hit = down(STEP.x, z);
      expect((hit.object as THREE.Mesh).material, `z=${z}`).toMatchObject({ name: 'step_rock' });
      expect(hit.point.y).toBeCloseTo(STEP.top, 2);
    }
    expect(DOOR.x0 - STEP.x).toBeGreaterThan(2);                 // nowhere near the doorway, so it marks nothing
    const head = new THREE.Vector3(STEP.x, STEP.top + 0.45, STEP.z);
    expect(firstFromCamera(head, meshes)).toBeUndefined();
    expect(new THREE.Raycaster(head, new THREE.Vector3(-1, 0, 0)).intersectObjects(meshes, false)).toEqual([]);
  });

  it('keeps every rock on the tile and above the foot of its cut sides', () => {
    const floor = box('plinth').min.y;
    const size = new THREE.Box3().setFromObject(tile, true);
    for (const v of [-size.min.x, size.max.x, -size.min.z, size.max.z]) expect(v).toBeLessThanOrEqual(EDGE + 0.001);
    expect(size.min.y).toBeGreaterThanOrEqual(floor - 0.001);
  });

  it('casts no shadow of the flake: one-sided, so the sun on the wall draws nothing round the keyhole', () => {
    for (const m of meshesUnder(node('sink-flake'))) expect((m.material as THREE.Material).side).toBe(THREE.FrontSide);
  });

  it('draws the last ray soft, with its glow on the keyhole', () => {
    const at = node('fx-fire-ray').getWorldPosition(new THREE.Vector3());
    expect(Math.hypot(at.x - KEYHOLE.x, at.y - KEYHOLE.y)).toBeLessThan(0.1);
    // every part of the band is see-through; only the rim round the hole is solid
    const mats = meshesUnder(node('burn-ray')).map((m) => m.material as THREE.Material);
    const band = mats.filter((m) => m.name.startsWith('glow-fire-ray'));
    expect(band.length).toBeGreaterThan(1);
    for (const m of band) {
      expect(m.transparent).toBe(true);
      expect(m.opacity).toBeLessThan(0.5);
    }
  });

  // Both are see-through, and the ray writes no depth: the shut leaf, a part that can sink and so drawn
  // see-through too, painted over the ray wherever it crossed the door, ending it short of the keyhole.
  it('draws the last ray after the leaf it lies on', async () => {
    const set = await loadSet(SET);
    const meshes = (name: string) => meshesUnder(set.object.getObjectByName(name)!);
    const band = meshes('burn-ray').filter((m) => (m.material as THREE.Material).transparent);
    expect(band.length).toBeGreaterThan(0);
    for (const leaf of [...LEAVES, 'sink-flake'].flatMap(meshes)) {
      for (const m of band) expect(m.renderOrder).toBeGreaterThan(leaf.renderOrder);
    }
  });

  it('thins the path out where it ends in the grass', () => {
    const across = (x: number, z: number) => {
      // across the path's last stretch, which runs north-west
      const side = new THREE.Vector3(1, 0, -1).normalize();
      let wide = 0;
      for (let s = -0.8; s <= 0.8; s += 0.02) {
        const from = new THREE.Vector3(x, 3, z).addScaledVector(side, s);
        if (new THREE.Raycaster(from, new THREE.Vector3(0, -1, 0)).intersectObjects(meshesUnder(node('walk')), false).length) wide += 0.02;
      }
      return wide;
    };
    expect(across(4.6, 4.8)).toBeGreaterThan(0.6);
    expect(across(3.1, 3.3)).toBeLessThan(0.35);
  });

  it('keeps every staged figure out of the cliff', () => {
    expect(events.length).toBeGreaterThan(0);
    const inside = events.flatMap((e) => e.tracks.flatMap((k) => k.keyframes
      .filter((f) => f.z < WALL_Z + 0.25)
      .map((f) => `${e.id}: ${k.characterId} at t=${f.t}`)));
    expect(inside).toEqual([]);
  });

  // The parts start shown (docs/MODELS.md): a staging that forgets one has four doors at once.
  it('is staged with one leaf at a time, shut until the door passage and open at the end', () => {
    for (const e of events) {
      const opens = e.narration.find((n) => n.id === 'door')!.t;
      for (let i = 0; i <= 1000; i++) {
        const t = i / 1000, at = kitAt(e.kit, t);
        const standing = LEAVES.filter((n) => (at.get(n) ?? 0) === 0);
        expect(standing.length, `${e.id} at ${t}: ${LEAVES.map((n) => at.get(n) ?? 0)}`).toBe(1);
        if (t < opens) expect(standing).toEqual(['sink-door-shut']);
      }
      expect(kitAt(e.kit, 1).get('sink-door-open') ?? 0).toBe(0);
      expect(kitAt(e.kit, 1).get('sink-flake')).toBe(1);
    }
  });

  it('is staged with the flake falling and the ray on it at the keyhole passage, not before', () => {
    for (const e of events) {
      const keyhole = e.narration.find((n) => n.id === 'keyhole')!.t, opens = e.narration.find((n) => n.id === 'door')!.t;
      expect(kitAt(e.kit, keyhole - 0.001).get('burn-ray') ?? 0).toBe(0);
      expect(kitAt(e.kit, keyhole - 0.001).get('sink-flake') ?? 0).toBe(0);
      expect(kitAt(e.kit, (keyhole + opens) / 2).get('burn-ray')).toBe(1);
      expect(kitAt(e.kit, (keyhole + opens) / 2).get('sink-flake')).toBe(1);
      expect(kitAt(e.kit, 1).get('burn-ray')).toBe(0);
    }
  });
});
