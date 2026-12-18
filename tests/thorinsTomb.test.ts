// Thorin's tomb deep under the Mountain (#279; The Hobbit ch. 18): a chamber with a chest tomb on a
// low dais, Thorin laid on it, the Arkenstone on his breast and Orcrist beside him on its top, torches,
// and room for the mourners. Read from the packed kit, which the staging (#306) will stand on, and
// drawn with the figures the staging puts there (#306 is tests/thorin-is-laid-to-rest.test.ts).

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { MODEL_BUDGETS } from '../scripts/content/models.ts';
import { PHONE_ASPECT, PHONE_CHROME, framingAt, inFrame, onScreen } from '../src/scene/framing.ts';
import { groundHeight } from '../src/scene/diorama.ts';
import { GRADES, graded } from '../src/scene/grade.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { LIGHTS, lightAt } from '../src/scene/lighting.ts';
import { parseModel } from '../src/scene/models.ts';
import { facingAt, onTile, poseHeight, samplePose } from '../src/timeline.ts';
import { faces, loadCharacter, posedBy } from './helpers/model.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const KIT = 'assets/kits/erebor/thorins-tomb.glb';
const SET = 'data/models/kits/erebor/thorins-tomb.glb';
const event = built.details.find((d) => d.id === 'thorin-is-laid-to-rest')!;

// The tile's own numbers (scripts/models/blender/erebor_hall.py --tomb, docs/MODELS.md).
const TOMB = { x: 0, z: -1.55, top: 0.56, halfX: 0.95, halfZ: 0.525 };
const LAID = { x: 0, z: -1.75 };                    // where the staging lays Thorin's middle
const DOOR = { x: 2.6, z: -5.2 };                   // the arched way in, in the back wall
const PARTS = ['sink-arkenstone', 'sink-stonelight', 'sink-orcrist'];
const LAID_BY = 0.11;                               // he is carried in first and set down by then (#306)

const scaleOf = (id: string) => built.index.characters.find((c) => c.id === id)!.scale ?? 1;
let tile: THREE.Group;
const figures = new Map<string, Awaited<ReturnType<typeof loadCharacter>>>();

beforeAll(async () => {
  const bytes = fs.readFileSync(path.join(root, KIT));
  tile = new THREE.Group();
  tile.add((await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene);
  tile.updateMatrixWorld(true);
  for (const track of event.tracks) {
    const file = /characters\/([^/]+)\/(.+)\.glb$/.exec(track.model ?? '');
    figures.set(track.characterId, await loadCharacter(file?.[1] ?? track.characterId, file?.[2]));
  }
});

const node = (name: string) => {
  const o = tile.getObjectByName(name);
  if (!o) throw new Error(`no node ${name}`);
  return o;
};
const under = (o: THREE.Object3D, name: string): boolean => o.name === name || (!!o.parent && under(o.parent, name));
const meshesUnder = (o: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  o.traverse((c) => { if ((c as THREE.Mesh).isMesh) out.push(c as THREE.Mesh); });
  return out;
};
const materialOf = (m: THREE.Mesh) => (m.material as THREE.MeshStandardMaterial).name;
const points = (meshes: THREE.Mesh[]) => meshes.flatMap((m) => {
  const p = m.geometry.getAttribute('position');
  return Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld));
});
const height = (x: number, z: number) => groundHeight(tile, x, z);
/** What a ray dropped from `from` lands on, the ground counted, `skip`'s own meshes left out. */
const below = (x: number, z: number, from: number, skip: string[] = []) => new THREE.Raycaster(
  new THREE.Vector3(x, from, z), new THREE.Vector3(0, -1, 0))
  .intersectObjects(meshesUnder(tile).filter((m) => !skip.some((s) => under(m, s))), false)[0];

// The diorama looks from the south-east, about 35 degrees down (dioramaStage.ts).
const EL = (35 * Math.PI) / 180;
const TO_CAMERA = new THREE.Vector3(Math.cos(EL) / Math.SQRT2, Math.sin(EL), Math.cos(EL) / Math.SQRT2);
const inTheWay = (at: THREE.Vector3, meshes: THREE.Mesh[]) =>
  new THREE.Raycaster(at.clone().addScaledVector(TO_CAMERA, 0.02), TO_CAMERA, 0, 30).intersectObjects(meshes, false)[0];

/** Each model posed once per clip: skinning every vertex again for every moment costs seconds. */
const poses = new Map<string, ReturnType<typeof posedBy>>();

/** A staged figure as the site draws it at t: its posed mesh, and its vertices by bone. */
function drawn(id: string, t: number) {
  const track = event.tracks.find((k) => k.characterId === id)!;
  const pose = samplePose(track, t);
  const model = figures.get(id)!;
  const clip = model.clips.some((c) => c.name === pose.action) ? pose.action : 'idle';
  const posed = poses.get(`${id} ${clip}`) ?? posedBy(model, clip, 0);
  poses.set(`${id} ${clip}`, posed);
  const turn = new THREE.Vector3(0, 1, 0), heading = facingAt(track, t, event.durationSeconds).heading;
  const at = new THREE.Vector3(pose.x, poseHeight(pose, height), pose.z);
  const all = posed.all.map((v) => ({ bone: v.bone, p: v.p.clone().multiplyScalar(0.82 * scaleOf(id)).applyAxisAngle(turn, heading).add(at) }));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(all.flatMap((v) => v.p.toArray()), 3));
  geometry.setIndex(faces(model).flat());
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.updateMatrixWorld(true);
  return { id, pose, all, mesh };
}

/** When each part is first shown, and every moment from then to the end. */
const shownFrom = (part: string) => {
  const moments = Array.from({ length: 401 }, (_, i) => i / 400).filter((t) => (kitAt(event.kit, t).get(part) ?? 0) === 0);
  if (!moments.length) throw new Error(`${part} is never shown`);
  return moments;
};

/** The points of a part a visitor reads it by: its top, every few of its vertices. */
const topOf = (part: string) => {
  const all = points(meshesUnder(node(part)));
  const box = new THREE.Box3().setFromPoints(all);
  return all.filter((p) => p.y > box.max.y - 0.06);
};

describe("Thorin's tomb kit", () => {
  it('is the event\'s set and within the kit budget', () => {
    expect(event.set).toBe(SET);
    expect(fs.statSync(path.join(root, KIT)).size).toBeLessThanOrEqual(MODEL_BUDGETS.kits);
  });

  it('has the ground, the dais to walk up, a part for each thing laid on him, and its fire and lamps', () => {
    for (const n of ['terrain', 'walk', 'fx-fire', ...PARTS]) expect(tile.getObjectByName(n), n).toBeDefined();
    expect(under(node('fx-lamp-stone'), 'sink-stonelight')).toBe(true);
    expect(meshesUnder(tile).some((m) => materialOf(m).startsWith('glow-fire')), 'torch flames').toBe(true);
    const lamps: string[] = [];
    tile.traverse((o) => { if (o.name.startsWith('fx-lamp-')) lamps.push(o.name); });
    expect(lamps.length).toBeGreaterThanOrEqual(2);
  });

  it('lays a flat top on a low dais for Thorin, and the staging lays him on it', () => {
    for (const dx of [-0.8, -0.4, 0, 0.4, 0.8]) {
      for (const dz of [-0.35, -0.1, 0.1]) {
        const hit = below(TOMB.x + dx, TOMB.z + dz, 3, PARTS);
        expect(hit?.point.y, `${dx},${dz}`).toBeCloseTo(TOMB.top, 2);
      }
    }
    const thorin = drawn('thorin', LAID_BY);
    expect(thorin.pose.action).toBe('lie');
    expect([thorin.pose.x, thorin.pose.z]).toEqual([LAID.x, LAID.z]);
    const box = new THREE.Box3().setFromPoints(thorin.all.map((v) => v.p));
    expect(box.min.y).toBeGreaterThan(TOMB.top - 0.02);
    expect(box.min.y).toBeLessThan(TOMB.top + 0.03);
    expect(box.min.x).toBeGreaterThan(TOMB.x - TOMB.halfX);
    expect(box.max.x).toBeLessThan(TOMB.x + TOMB.halfX);
    expect(box.min.z).toBeGreaterThan(TOMB.z - TOMB.halfZ);
    // head at the west end
    const head = thorin.all.filter((v) => v.bone === 'head');
    expect(head.reduce((a, v) => a + v.p.x, 0) / head.length).toBeLessThan(LAID.x - 0.25);
    for (const t of [LAID_BY, 0.25, 0.5, 0.75, 1]) expect(samplePose(event.tracks.find((k) => k.characterId === 'thorin')!, t).action).toBe('lie');
  });

  it('rests the Arkenstone on his breast, on top of his folded hands, shining of itself', () => {
    const stone = new THREE.Box3().setFromObject(node('sink-arkenstone'), true);
    const middle = stone.getCenter(new THREE.Vector3());
    const thorin = drawn('thorin', LAID_BY);
    const beneath = thorin.all.filter((v) => v.p.x >= stone.min.x && v.p.x <= stone.max.x && v.p.z >= stone.min.z && v.p.z <= stone.max.z);
    expect(beneath.length, 'over his body').toBeGreaterThan(5);
    const breast = Math.max(...beneath.map((v) => v.p.y));
    expect(stone.min.y, 'not through him').toBeGreaterThan(breast - 0.08);
    expect(stone.min.y, 'not floating').toBeLessThan(breast + 0.03);
    expect(middle.x, 'toward his head from his middle').toBeLessThan(LAID.x - 0.04);
    expect(Math.abs(middle.z - LAID.z)).toBeLessThan(0.08);
    expect(Math.max(...stone.getSize(new THREE.Vector3()).toArray()), 'big enough to see').toBeGreaterThanOrEqual(0.2);
    expect(meshesUnder(node('sink-arkenstone')).map(materialOf).some((n) => n.startsWith('glow-'))).toBe(true);
  });

  it('leaves his face and beard clear of the stone (a far corner of the beard apart)', () => {
    const thorin = drawn('thorin', LAID_BY);
    const face = thorin.all.filter((v) => v.bone === 'head' || v.bone === 'beard');
    expect(face.length).toBeGreaterThan(100);
    const stone = meshesUnder(node('sink-arkenstone'));
    expect(face.filter((v) => inTheWay(v.p, stone)).length / face.length).toBeLessThan(0.01);
  });

  it('lays Orcrist on the tomb beside him, on the camera\'s side, pale on dark stone', () => {
    const all = points(meshesUnder(node('sink-orcrist')));
    const box = new THREE.Box3().setFromPoints(all);
    const size = box.getSize(new THREE.Vector3());
    expect(size.x, 'a sword as long as he is, lying along the tomb').toBeGreaterThanOrEqual(1.05);
    expect(size.z, 'wide enough to read: the guard').toBeGreaterThanOrEqual(0.25);
    expect(box.min.x).toBeGreaterThan(TOMB.x - TOMB.halfX);
    expect(box.max.x).toBeLessThan(TOMB.x + TOMB.halfX);
    expect(box.max.z).toBeLessThan(TOMB.z + TOMB.halfZ);
    const thorin = new THREE.Box3().setFromPoints(drawn('thorin', LAID_BY).all.map((v) => v.p));
    expect(box.min.z, 'clear of him').toBeGreaterThan(thorin.max.z);
    const strip = below((box.min.x + box.max.x) / 2, box.getCenter(new THREE.Vector3()).z, 3, ['sink-orcrist'])!;
    expect(box.min.y - strip.point.y, 'lies on the stone').toBeGreaterThan(-0.01);
    expect(box.min.y - strip.point.y).toBeLessThan(0.02);
    const lum = (m: THREE.Mesh) => { const c = (m.material as THREE.MeshStandardMaterial).color; return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; };
    const steel = meshesUnder(node('sink-orcrist')).find((m) => materialOf(m) === 'elf_steel')!;
    expect(lum(steel), 'against the strip it lies on').toBeGreaterThan(5 * lum(strip.object as THREE.Mesh));
  });

  it('opens a way in at the back, climbing out of the chamber, with an arch over it', () => {
    const z = [DOOR.z + 0.6, DOOR.z, DOOR.z - 0.5, DOOR.z - 1.0, DOOR.z - 1.5];
    const at = z.map((v) => height(DOOR.x, v));
    expect(Math.abs(at[0])).toBeLessThan(0.1);
    for (let i = 2; i < at.length; i++) expect(at[i], `${at}`).toBeGreaterThan(at[i - 1] + 0.08);
    for (const side of [-1.3, 1.3]) expect(height(DOOR.x + side, DOOR.z - 1), 'rock either side').toBeGreaterThan(2);
    const lintel = below(DOOR.x, DOOR.z - 0.05, 8, []);
    expect(lintel.point.y, 'arch and rock over the way').toBeGreaterThan(1.9);
  });

  it('stands tall at the back and low on the camera\'s side, all on its tile', () => {
    expect(height(-6, 0)).toBeGreaterThan(2.5);
    expect(height(0, -6)).toBeGreaterThan(2.5);
    expect(height(6, 2)).toBeLessThan(1);
    expect(height(0, 6.3)).toBeLessThan(1);
    const size = new THREE.Box3().setFromObject(tile, true);
    for (const v of [-size.min.x, size.max.x, -size.min.z, size.max.z]) expect(v).toBeLessThanOrEqual(7.001);
  });

  it('leaves the mourners a level floor to stand on, in sight of the camera and clear of the tomb', () => {
    const spots: [number, number][] = [];
    for (const x of [-3.6, -2.4]) for (const z of [-2.6, -1.4, -0.2]) spots.push([x, z]);
    for (const x of [-2.4, -1.2, 0, 1.2, 2.4, 3.2]) for (const z of [1.0, 2.2]) spots.push([x, z]);
    const meshes = meshesUnder(tile);
    const solid = meshes.filter((m) => !under(m, 'terrain') && !under(m, 'walk'));
    for (const [x, z] of spots) {
      expect(Math.abs(height(x, z)), `floor at ${x},${z}`).toBeLessThan(0.1);
      const room = new THREE.Box3(new THREE.Vector3(x - 0.3, height(x, z) + 0.12, z - 0.3), new THREE.Vector3(x + 0.3, 1.5, z + 0.3));
      const crowded = solid.filter((m) => {
        const p = points([m]), index = m.geometry.index!;
        for (let i = 0; i < index.count; i += 3) {
          if (room.intersectsTriangle(new THREE.Triangle(p[index.getX(i)], p[index.getX(i + 1)], p[index.getX(i + 2)]))) return true;
        }
        return false;
      });
      expect(crowded.map(materialOf), `${x},${z}`).toEqual([]);
      expect(inTheWay(new THREE.Vector3(x, height(x, z) + 0.8, z), meshes), `${x},${z} seen`).toBeUndefined();
    }
  });
});

// What the visitor must see (#279): the stone and the sword, plainly, and the faces at the tomb.
describe('the tomb as it is laid', () => {
  const kitWithout = (part: string) => meshesUnder(tile).filter((m) => !under(m, part));

  it('shows the Arkenstone from the passage that lays it, and Orcrist from the one that sets it', () => {
    const at = (id: string) => event.narration.find((n) => n.id === id)!.t;
    for (const [part, passage, next] of [['sink-arkenstone', 'stone', 'sword'], ['sink-orcrist', 'sword', 'mourning']]) {
      const first = shownFrom(part)[0];
      expect(first, part).toBeGreaterThan(at(passage));
      expect(first, part).toBeLessThan(at(next));
      expect(shownFrom(part).at(-1), part).toBe(1);
      expect(shownFrom(part).length, `${part} stays`).toBe(401 - Math.round(first * 400));
    }
    expect(shownFrom('sink-stonelight')[0]).toBe(shownFrom('sink-arkenstone')[0]);
  });

  it.each(['sink-arkenstone', 'sink-orcrist'])('nothing stands before %s: not the tomb, not the chamber, not anybody', (part) => {
    const at = topOf(part);
    expect(at.length).toBeGreaterThan(3);
    const moments = shownFrom(part).filter((_, i) => i % 8 === 0).concat(1);
    const kit = kitWithout(part);
    const hidden: string[] = [];
    for (const t of moments) {
      const meshes = [...kit, ...event.tracks.filter((k) => onTile(samplePose(k, t))).map((k) => drawn(k.characterId, t).mesh)];
      for (const p of at) {
        const hit = inTheWay(p, meshes);
        if (hit) hidden.push(`t=${t.toFixed(3)} ${p.toArray().map((n) => n.toFixed(2))}`);
      }
    }
    expect(hidden.slice(0, 5)).toEqual([]);
  }, 30_000);

  it('keeps the faces at the tomb in sight: Thorin\'s and each of the givers\'', () => {
    const solid = meshesUnder(tile);
    // after the stone and after the sword are laid, at the mourning and at the end
    const moments = [0.25, 0.45, event.narration.find((n) => n.id === 'mourning')!.t + 0.03, event.narration.find((n) => n.id === 'peace')!.t + 0.03];
    for (const t of moments) {
      const all = event.tracks.map((k) => drawn(k.characterId, t));
      for (const id of ['thorin', 'bard', 'thranduil', 'dain']) {
        const me = all.find((f) => f.id === id)!;
        const head = me.all.filter((v) => v.bone === 'head').filter((_, i) => i % 4 === 0).map((v) => v.p);
        expect(head.length, id).toBeGreaterThan(50);
        // the stone and the sword too, once laid: neither may lie over a face
        const laid = solid.filter((m) => !PARTS.some((p) => under(m, p) && (kitAt(event.kit, t).get(p) ?? 0) > 0));
        const others = [...laid, ...all.filter((f) => f.id !== id).map((f) => f.mesh)];
        const seen = head.filter((p) => !inTheWay(p, others)).length;
        expect(seen / head.length, `${id} at ${t.toFixed(3)}`).toBeGreaterThan(0.8);
      }
    }
  }, 30_000);

  it('holds the tomb in the shot, on a monitor and on a phone', () => {
    for (let i = 0; i <= 100; i++) {
      const shot = framingAt(event.camera, i / 100)!;
      expect(shot, 'a camera').toBeDefined();
      for (const x of [TOMB.x - TOMB.halfX, TOMB.x + TOMB.halfX]) {
        expect(inFrame(shot, x, TOMB.z, 0.2), `${x} at ${i / 100}`).toBe(true);
        expect(onScreen(shot, x, TOMB.z, PHONE_ASPECT, 0.2, PHONE_CHROME), `${x} on a phone at ${i / 100}`).toBe(true);
      }
    }
    // close enough to read them: not the whole tile
    expect(framingAt(event.camera, 0.3)!.width).toBeLessThanOrEqual(7.5);
  });

  it('lights the faces: warm and bright, though under the Mountain', () => {
    expect(event.grade).toBe('cave');
    const rgb = (c: string) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
    const lin = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
    const lum = (c: string) => { const [r, g, b] = rgb(c); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); };
    /** What reaches a figure, as in tests/lookBatch1.test.ts. */
    const onFigure = (l: typeof LIGHTS.night) => l.hemiIntensity * lum(l.sky) + l.fillIntensity * lum(l.fill) + 0.5 * l.sunIntensity * lum(l.sun);
    for (let i = 0; i <= 100; i++) {
      const light = graded(lightAt(event.light, i / 100), GRADES[event.grade!]);
      expect(onFigure(light), `t ${i / 100}`).toBeGreaterThan(1.2); // the caves' floor (#420)
      expect(lightAt(event.light, i / 100).lamps).toBeGreaterThan(0.4); // the lamps by the tomb burn
    }
  });
});
