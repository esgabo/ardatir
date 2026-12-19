// The fire that reads as fire (#480, src/scene/flames.ts): where a burning part has tongue flames
// (`glow-fire-tongue`), each of the kit's flat cones is drawn as a curved tongue with a yellow core
// inside an orange-to-red shell that licks, on the real kits and the real set. A roof (a part that
// both burns and sinks) glows and smokes too.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build';
import type { EventDetail } from '../src/data/types';
import { emberField, roofSmoke, tongueGeometry } from '../src/scene/flames';
import { kitAt } from '../src/scene/kitState';
import { LIGHTS } from '../src/scene/lighting';
import { parseModel } from '../src/scene/models';
import { QUALITY, type QualitySettings } from '../src/scene/quality';
import { loadSet } from '../src/scene/sets';
import { samplePose } from '../src/timeline';

vi.mock('../src/scene/models', async (original) => {
  const real = await original<typeof import('../src/scene/models')>();
  const kits = new Map<string, ReturnType<typeof real.parseModel>>();
  return {
    ...real,
    loadModel: (url: string) => {
      let kit = kits.get(url);
      if (!kit) {
        const b = fs.readFileSync(path.join(import.meta.dirname, '..', 'assets', url));
        kits.set(url, kit = real.parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer));
      }
      return kit;
    },
  };
});

const KITS = ['kits/lake-town/lake-town.glb', 'kits/eyrie/fir-glade.glb', 'kits/mirkwood/mirkwood.glb'];

/** A cone as the kits have their flames: four sides, its base at `at`, pointing up. */
function cone(at: [number, number, number], radius: number, height: number): THREE.BufferGeometry {
  return new THREE.ConeGeometry(radius, height, 4).translate(at[0], at[1] + height / 2, at[2]);
}
function merged(...parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const points: number[] = [], index: number[] = [];
  for (const g of parts) {
    const p = g.getAttribute('position'), first = points.length / 3;
    for (let i = 0; i < p.count; i++) points.push(p.getX(i), p.getY(i), p.getZ(i));
    for (let i = 0; i < g.index!.count; i++) index.push(first + g.index!.getX(i));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  out.setIndex(index);
  return out;
}
const two = [{ at: [0, 1, 0], r: 0.25, h: 0.8 }, { at: [2, 1.4, -1], r: 0.2, h: 0.9 }] as const;
const boxes = two.map(({ at, r, h }) => new THREE.Box3(
  new THREE.Vector3(at[0] - r, at[1], at[2] - r), new THREE.Vector3(at[0] + r, at[1] + h, at[2] + r),
).expandByScalar(1e-4));

/** Every vertex, with how far it can swing sideways, as a box of where it can be. */
function reach(g: THREE.BufferGeometry): THREE.Box3[] {
  const p = g.getAttribute('position'), flame = g.getAttribute('flame');
  return Array.from({ length: p.count }, (_, i) => {
    const v = new THREE.Vector3().fromBufferAttribute(p, i);
    const swing = flame.getZ(i) * flame.getX(i) ** 2;
    return new THREE.Box3(v.clone().add(new THREE.Vector3(-swing, -0.16 * flame.getW(i), -swing)), v.clone().add(new THREE.Vector3(swing, 0, swing)));
  });
}

describe('a cone drawn as a tongue of fire', () => {
  const g = tongueGeometry(merged(...two.map(({ at, r, h }) => cone([...at], r, h))));
  const p = g.getAttribute('position'), colour = g.getAttribute('color');

  it('is one mesh still, one draw call a part', () => {
    expect(g.groups).toEqual([]);
    expect(g.index).not.toBeNull();
    // a tongue has a shape: rings up its height and a second, smaller one inside, not five faces
    const triangles = g.index!.count / 3;
    expect(triangles).toBeGreaterThan(2 * 40);
    expect(triangles).toBeLessThanOrEqual(2 * 80);
  });

  it('keeps inside the cone it replaces, however it licks', () => {
    for (const [i, where] of reach(g).entries()) {
      expect(boxes.some((b) => b.containsBox(where)), `vertex ${i}: ${where.min.toArray()} – ${where.max.toArray()}`).toBe(true);
    }
  });

  it('runs from yellow at the foot to red at the tip, with a brighter core', () => {
    const at = (i: number) => ({ y: p.getY(i), r: colour.getX(i), g: colour.getY(i), a: colour.getW(i) });
    const all = Array.from({ length: p.count }, (_, i) => at(i)).filter((_, i) => p.getX(i) < 1); // the first tongue
    const top = Math.max(...all.map((v) => v.y)), foot = Math.min(...all.map((v) => v.y));
    const tips = all.filter((v) => v.y > top - 0.01), feet = all.filter((v) => v.y < foot + 0.05);
    expect(tips.every((v) => v.g < 0.05), 'the tip is red').toBe(true);
    expect(feet.some((v) => v.g > 0.7), 'yellow at the foot').toBe(true);
    // the core: solid and yellow; the shell round it see-through, so the core shows
    expect(all.some((v) => v.a === 1 && v.g > 0.5)).toBe(true);
    expect(all.some((v) => v.a < 0.9 && v.g < 0.4)).toBe(true);
  });

  it('is widest at its foot, so it sits in what burns and is no bulb on a neck', () => {
    const flame = g.getAttribute('flame');
    const width = (from: number, to: number) => {
      const box = new THREE.Box3();
      for (let i = 0; i < p.count; i++) {
        if (p.getX(i) < 1 && flame.getX(i) >= from && flame.getX(i) < to) box.expandByPoint(new THREE.Vector3().fromBufferAttribute(p, i));
      }
      return box.max.x - box.min.x + (box.max.z - box.min.z);
    };
    const foot = width(0, 0.1);
    for (const u of [0.1, 0.3, 0.5, 0.7]) expect(width(u, u + 0.2), `from ${u}`).toBeLessThan(foot);
  });

  it('licks each tongue in its own time', () => {
    const phases = new Set(Array.from(g.getAttribute('flame').array).filter((_, i) => i % 4 === 1));
    expect(phases.size).toBeGreaterThanOrEqual(2);
  });
});

// --- on the real kits -----------------------------------------------------------------------------

const flameMeshes = (root: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && (m.material as THREE.Material).name === 'glow-fire-tongue') out.push(m);
  });
  return out;
};

describe.each(KITS)('%s', (kit) => {
  it('draws every flame as tongues, kept by the cones’ boxes, one call a part as before', async () => {
    const b = fs.readFileSync(path.join(import.meta.dirname, '..', 'assets', kit));
    const raw = await parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
    const cones = flameMeshes(raw.scene);
    const set = await loadSet(kit);
    const tongues = flameMeshes(set.object);
    expect(tongues.length).toBe(cones.length);
    expect(tongues.length).toBeGreaterThan(0);
    set.object.updateMatrixWorld(true);
    raw.scene.updateMatrixWorld(true);
    let triangles = 0;
    for (const [i, mesh] of tongues.entries()) {
      // a tongue among a fir's needles stands clear of them (below): past its cone, most of all above
      const past = kit.includes('fir-glade') ? new THREE.Vector3(0.4, 1.1, 0.4) : new THREE.Vector3(0.02, 0.02, 0.02);
      const was = new THREE.Box3().setFromObject(cones[i], true).expandByVector(past);
      const now = new THREE.Box3().setFromObject(mesh, true);
      expect(was.containsBox(now), `${mesh.parent!.name}/${mesh.name}`).toBe(true);
      expect(mesh.geometry.getAttribute('flame'), mesh.name).toBeDefined();
      expect(mesh.castShadow).toBe(false);
      const material = mesh.material as THREE.MeshStandardMaterial;
      expect(material.transparent && !material.depthWrite && material.vertexColors, mesh.name).toBe(true);
      triangles += mesh.geometry.index!.count / 3;
    }
    expect(triangles).toBeLessThan(9000);
    set.dispose();
  });

  it('licks with the idle seconds only, the same at the same moment', async () => {
    const set = await loadSet(kit);
    const lit = new Map<string, number>();
    set.object.traverse((o) => { if (o.name.startsWith('burn-')) lit.set(o.name, 1); });
    const clock = () => flameMeshes(set.object).map((m) => ((m.material as THREE.Material).userData.ambient as { value: number }).value);
    set.update(LIGHTS.night, 3, [], {}, lit);
    expect(new Set(clock())).toEqual(new Set([3]));
    set.update(LIGHTS.night, 4.5, [], {}, lit);
    expect(new Set(clock())).toEqual(new Set([4.5]));
    set.dispose();
  });
});

// --- the roofs of Lake-town ---------------------------------------------------------------------------

const QUARTERS = ['n', 'nw', 'w', 'e', 'ne', 'hall'];

async function town(quality: QualitySettings = QUALITY.high) {
  const set = await loadSet('kits/lake-town/lake-town.glb', quality);
  const run = (amounts: Record<string, number>, ambient = 2) => {
    set.update(LIGHTS.night, ambient, [], {}, new Map(Object.entries(amounts)));
    set.object.updateMatrixWorld(true);
  };
  const smoke = set.object.getObjectByName('fx-roof-smoke') as THREE.InstancedMesh;
  const heat = (part: string) => {
    const out: number[] = [];
    set.object.getObjectByName(part)!.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const h = (m.material as THREE.Material).userData.heat as { value: number } | undefined;
      if (h) out.push(h.value);
    });
    return out;
  };
  return { ...set, run, smoke, heat };
}

describe('a burning roof', () => {
  it('glows as much as it burns, and only a roof does', async () => {
    const s = await town();
    s.run({});
    for (const q of QUARTERS) expect(s.heat(`burn-${q}`).every((h) => h === 0), q).toBe(true);
    s.run({ 'burn-n': 0.5, 'burn-hall': 1 });
    expect(s.heat('burn-n').length).toBeGreaterThan(0);
    expect(s.heat('burn-n')).toContain(0.5);
    expect(s.heat('burn-hall')).toContain(1);
    expect(s.heat('burn-nw').every((h) => h === 0)).toBe(true);
    // the camp's fire is on no roof: nothing of it glows
    s.run({ 'burn-camp': 1, 'burn-hearth': 1 });
    expect(s.heat('burn-camp')).toEqual([]);
    expect(s.heat('burn-hearth')).toEqual([]);
    s.dispose();
  });

  it('smokes, in one draw call for the whole town, and only while something burns', async () => {
    const s = await town();
    expect(s.smoke).toBeInstanceOf(THREE.InstancedMesh);
    s.run({});
    expect(s.smoke.visible).toBe(false);
    s.run({ 'burn-camp': 1, 'burn-hearth': 1 });
    expect(s.smoke.visible).toBe(false);
    s.run({ 'burn-n': 1 });
    expect(s.smoke.visible).toBe(true);
    const alpha = s.smoke.geometry.getAttribute('alpha');
    expect(Math.max(...Array.from(alpha.array))).toBeGreaterThan(0.1);
    // a roof gone under smokes no more
    s.run({ 'burn-n': 1, 'sink-n': 1 });
    expect(s.smoke.visible).toBe(false);
    s.dispose();
  });

  it('smokes in one plume, not loose pieces, even at low quality', async () => {
    const s = await town(QUALITY.low);
    const m = new THREE.Matrix4(), turn = new THREE.Quaternion(), size = new THREE.Vector3();
    const loose = new Set<string>();
    for (let ambient = 0; ambient < 12; ambient += 0.37) {
      s.run({ 'burn-n': 1 }, ambient);
      const alpha = s.smoke.geometry.getAttribute('alpha');
      const puffs = Array.from({ length: s.smoke.count }, (_, i) => {
        const at = new THREE.Vector3();
        s.smoke.getMatrixAt(i, m);
        m.decompose(at, turn, size);
        return { at, r: 0.12 * size.x, alpha: alpha.getX(i) };
      }).filter((puff) => puff.alpha > 0.05);
      expect(puffs.length).toBeGreaterThan(5);
      puffs.sort((a, b) => a.at.y - b.at.y);
      // every puff laps the next one up by a good part of the smaller of the two
      for (let i = 0; i + 1 < puffs.length; i++) {
        const a = puffs[i], b = puffs[i + 1];
        if (a.at.distanceTo(b.at) > a.r + b.r - 0.6 * Math.min(a.r, b.r)) loose.add(`ambient ${ambient.toFixed(2)} at ${a.at.y.toFixed(2)}`);
      }
    }
    expect([...loose]).toEqual([]);
    s.dispose();
  });

  it('smokes the same at the same moment', () => {
    const at = [new THREE.Vector3(0, 2, 0)];
    const a = roofSmoke([{ tip: at[0], much: () => 1 }]), b = roofSmoke([{ tip: at[0], much: () => 1 }]);
    a.update(3);
    b.update(3);
    expect(Array.from(a.object.instanceMatrix.array)).toEqual(Array.from(b.object.instanceMatrix.array));
    a.dispose();
    b.dispose();
  });
});

describe('the embers on a roof', () => {
  const { size, per, data } = emberField();
  const at = (x: number, z: number) => data[((z + size) % size) * size + ((x + size) % size)] / 255;

  it('are no lattice: the pattern does not come round again', () => {
    let sum = 0, square = 0;
    for (const v of data) { sum += v / 255; square += (v / 255) ** 2; }
    const mean = sum / data.length, spread = square / data.length - mean * mean;
    const same = (dx: number, dz: number) => {
      let both = 0;
      for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) both += (at(x, z) - mean) * (at(x + dx, z + dz) - mean);
      return both / data.length / spread;
    };
    // from half a unit to six, every few inches, in eight directions of the roof
    for (let far = Math.round(0.7 * per); far <= 6 * per; far += 3) {
      for (let a = 0; a < 8; a++) {
        const dx = Math.round(far * Math.cos((a * Math.PI) / 8)), dz = Math.round(far * Math.sin((a * Math.PI) / 8));
        expect(Math.abs(same(dx, dz)), `shifted ${dx}, ${dz}`).toBeLessThan(0.25);
      }
    }
  });

  it('leave dark roof between the hot places', () => {
    expect(data.filter((v) => v < 40).length / data.length).toBeGreaterThan(0.4);
    expect(data.filter((v) => v > 180).length / data.length).toBeGreaterThan(0.06);
  });
});

// --- the burning firs (#290): no less fire than the flat cones showed --------------------------------

const AZ = Math.PI / 4;
const UP_ACROSS = (() => {
  const eye = new THREE.Vector3(Math.cos((35 * Math.PI) / 180) * Math.sin(AZ), Math.sin((35 * Math.PI) / 180), Math.cos((35 * Math.PI) / 180) * Math.cos(AZ));
  const right = new THREE.Vector3(0, 1, 0).cross(eye).normalize();
  return { eye, right, up: eye.clone().cross(right) };
})();
/** Pixels a unit: about the close shot of the rescue on a monitor. */
const PX = 60;

/** The set as the fixed camera sees it: the nearest solid thing at each pixel. */
function view() {
  const depth = new Map<number, number>();
  const { eye, right, up } = UP_ACROSS;
  /** Every pixel a mesh covers, with its distance towards the eye and its corners' weights. */
  const raster = (mesh: THREE.Mesh, geometry: THREE.BufferGeometry, hit: (key: number, near: number, corners: number[], weights: number[]) => void) => {
    const position = geometry.getAttribute('position'), index = geometry.index;
    const v = new THREE.Vector3();
    const flat = (i: number) => {
      v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      return [v.dot(right) * PX, v.dot(up) * PX, v.dot(eye)];
    };
    const count = index ? index.count : position.count;
    for (let n = 0; n < count; n += 3) {
      const corners = [0, 1, 2].map((k) => (index ? index.getX(n + k) : n + k));
      const [a, b, c] = corners.map(flat);
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (Math.abs(area) < 1e-9) continue;
      for (let y = Math.floor(Math.min(a[1], b[1], c[1])); y <= Math.max(a[1], b[1], c[1]); y++) {
        for (let x = Math.floor(Math.min(a[0], b[0], c[0])); x <= Math.max(a[0], b[0], c[0]); x++) {
          const px = x + 0.5, py = y + 0.5;
          const wb = ((px - a[0]) * (c[1] - a[1]) - (py - a[1]) * (c[0] - a[0])) / area;
          const wc = ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) / area;
          const wa = 1 - wb - wc;
          if (wa < 0 || wb < 0 || wc < 0) continue;
          hit((y + 4096) * 8192 + (x + 4096), wa * a[2] + wb * b[2] + wc * c[2], corners, [wa, wb, wc]);
        }
      }
    }
  };
  return {
    solid(mesh: THREE.Mesh) {
      raster(mesh, mesh.geometry, (key, near) => { if (near > (depth.get(key) ?? -Infinity)) depth.set(key, near); });
    },
    /** How many pixels of `geometry`, set where `mesh` stands, show in front of everything solid. */
    shows(mesh: THREE.Mesh, geometry: THREE.BufferGeometry, hot: (corners: number[], weights: number[]) => boolean): number {
      const seen = new Set<number>();
      raster(mesh, geometry, (key, near, corners, weights) => {
        if (near >= (depth.get(key) ?? -Infinity) && hot(corners, weights)) seen.add(key);
      });
      return seen.size;
    },
  };
}

describe('the burning firs', () => {
  const kit = 'kits/eyrie/fir-glade.glb';
  const parts = Array.from({ length: 8 }, (_, i) => `burn-firs-${i + 1}`);

  it.each([0.5, 1])('show at %s no less fire than the cones they replace, tree by tree', async (amount) => {
    const b = fs.readFileSync(path.join(import.meta.dirname, '..', 'assets', kit));
    const raw = await parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
    const cones = flameMeshes(raw.scene);
    const set = await loadSet(kit);
    const names: string[] = [];
    set.object.traverse((o) => { if (o.name.startsWith('burn-')) names.push(o.name); });
    expect(names.sort()).toEqual(parts);
    set.update(LIGHTS.night, 2, [], {}, new Map([...parts.map((p) => [p, amount] as const), ['sink-wood', 1]]));
    set.object.updateMatrixWorld(true);
    const seen = view();
    const tongues = flameMeshes(set.object);
    set.object.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || o.name.startsWith('fx-') || tongues.includes(m)) return;
      const material = m.material as THREE.Material;
      if (material.visible && material.name !== 'glow-fire-tongue') seen.solid(m);
    });
    for (const [i, mesh] of tongues.entries()) {
      const colour = mesh.geometry.getAttribute('color');
      // only what burns as bright as the old orange counts, not a dark red tip
      const now = seen.shows(mesh, mesh.geometry, (corners, weights) => corners.reduce((g, c, k) => g + colour.getY(c) * weights[k], 0) >= 0.127);
      const was = seen.shows(mesh, cones[i].geometry, () => true);
      expect(now, `${mesh.parent!.name}: ${now} px against ${was}`).toBeGreaterThanOrEqual(1.1 * was);
    }
    set.dispose();
  });

  it('glow on their boughs as much as they burn', async () => {
    const set = await loadSet(kit);
    const heat = () => {
      const out: number[] = [];
      set.object.getObjectByName('burn-firs-1')!.traverse((o) => {
        const h = ((o as THREE.Mesh).material as THREE.Material | undefined)?.userData.heat as { value: number } | undefined;
        if (h) out.push(h.value);
      });
      return out;
    };
    set.update(LIGHTS.night, 2, [], {}, new Map());
    expect(heat()).toEqual([0]);
    set.update(LIGHTS.night, 2, [], {}, new Map([['burn-firs-1', 0.5]]));
    expect(heat()).toEqual([0.5]);
    set.dispose();
  });
});

// --- the close shots of the death of Smaug ---------------------------------------------------------------

const root = path.resolve(import.meta.dirname, '..');
const scene = buildContent(path.join(root, 'content')).details.find((d) => d.id === 'death-of-smaug') as EventDetail;
const EL = (35 * Math.PI) / 180;
/** Towards the camera, which never turns. */
const EYE = new THREE.Vector3(Math.cos(EL) / Math.SQRT2, Math.sin(EL), Math.cos(EL) / Math.SQRT2);

describe('the close shots of Bard and the arrow', () => {
  it('have no roof smoke in front of Bard or in front of the bare patch', async () => {
    const s = await town();
    const bard = scene.tracks.find((t) => t.characterId === 'bard')!;
    const smaug = scene.tracks.find((t) => t.characterId === 'smaug')!;
    const close = (k: number) => scene.camera!.filter((c) => c.width < 5)[k]?.t;
    expect(close(0), 'the close shots').toBeDefined();
    const moments: number[] = [];
    for (let t = 0.54; t <= 0.622; t += 0.004) moments.push(t);
    for (let t = 0.808; t <= 0.834; t += 0.002) moments.push(t);
    const at = new THREE.Vector3(), size = new THREE.Vector3(), m = new THREE.Matrix4(), turn = new THREE.Quaternion();
    const hidden: string[] = [];
    for (const t of moments) {
      const subjects = t < 0.7
        ? [0.3, 0.9, 1.5].map((up) => { const p = samplePose(bard, t); return new THREE.Vector3(p.x, 0.5 + up * 0.8, p.z); })
        : [(() => { const p = samplePose(smaug, t); return new THREE.Vector3(p.x, 0.5 + p.y + 0.8, p.z); })()];
      for (const ambient of [0, 1.7, 3.1, 4.6, 6.2, 8]) {
        s.run(Object.fromEntries(kitAt(scene.kit, t)), ambient);
        if (!s.smoke.visible) continue;
        const alpha = s.smoke.geometry.getAttribute('alpha');
        for (let i = 0; i < s.smoke.count; i++) {
          if (alpha.getX(i) < 0.08) continue;
          s.smoke.getMatrixAt(i, m);
          m.decompose(at, turn, size);
          for (const p of subjects) {
            const to = new THREE.Ray(p, EYE);
            if (to.distanceToPoint(at) < 0.12 * size.x) hidden.push(`t ${t.toFixed(3)} ambient ${ambient}: puff ${i}`);
          }
        }
      }
    }
    expect(hidden).toEqual([]);
    s.dispose();
  });
});
