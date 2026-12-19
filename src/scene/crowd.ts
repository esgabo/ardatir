// The bodies of crowd figures and the material that moves them (#479). The people are read from one
// packed file (scripts/models/blender/crowd.py); wolves, eagles and spiders are built here. Either
// way a body is one mesh whose corners say which part they belong to (crowdRig.ts), so an army is
// drawn instanced, in one call, and its limbs are turned in the vertex shader.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CROWD_MODELS, type CrowdCreature, type CrowdModel, type CrowdBodyName } from '../data/crowd';
import { CODE, EAGLE_PARTS, PART, PARTS, RIGS, SPIDER_RIG, WOLF_PARTS, worn, type Rig, type Vec } from './crowdRig';

/** How a corner is coloured: its own colour, a shade of the faction's, or its own and glowing. */
export const FIXED = 0, TINT = 1, GLOW = 2;

export interface CrowdBody {
  name: CrowdBodyName;
  /** Non-indexed: `position`, `normal`, `color` and `aInfo` (part, tag, finish). */
  geometry: THREE.BufferGeometry;
  rig: Rig;
  /** Where each part turns, by part number; the rest pose. */
  pivots: Vec[];
  /** The crown of the head, the unit a figure is sized by. */
  height: number;
  /** A leg from hip to sole: what its stride is paced by. */
  leg: number;
  /** Shows both faces (an eagle's flat wings). */
  twoSided?: boolean;
}

// --- reading the file ----------------------------------------------------------------------------

/**
 * The people in a loaded crowd file: each node `crowd-<kind>` becomes one geometry, the joints are
 * its `crowd-<kind>-pivot-<part>` nodes. Positions are baked into the file's space (packing moves
 * the units onto the nodes), so nothing depends on a node's transform afterwards.
 */
export function parseCrowd(root: THREE.Object3D): Map<CrowdModel, CrowdBody> {
  root.updateMatrixWorld(true);
  const bodies = new Map<CrowdModel, CrowdBody>();
  const at = (name: string) => root.getObjectByName(name)?.getWorldPosition(new THREE.Vector3()).toArray() as Vec | undefined;
  for (const kind of CROWD_MODELS) {
    const node = root.getObjectByName(`crowd-${kind}`);
    if (!node) continue;
    const parts: THREE.BufferGeometry[] = [];
    node.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const source = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
      const n = source.getAttribute('position').count;
      const position = new Float32Array(n * 3), color = new Float32Array(n * 3), info = new Float32Array(n * 3);
      const finish = (mesh.material as THREE.Material).name.startsWith('tint') ? TINT : FIXED;
      const p = new THREE.Vector3(), c = source.getAttribute('color');
      for (let i = 0; i < n; i++) {
        p.fromBufferAttribute(source.getAttribute('position'), i).applyMatrix4(mesh.matrixWorld);
        p.toArray(position, i * 3);
        color.set([c.getX(i), c.getY(i), c.getZ(i)], i * 3);
        const code = Math.round(c.getW(i) * 255);
        info.set([code % CODE, Math.floor(code / CODE), finish], i * 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(position, 3));
      g.setAttribute('color', new THREE.BufferAttribute(color, 3));
      g.setAttribute('aInfo', new THREE.BufferAttribute(info, 3));
      parts.push(g);
    });
    const geometry = mergeGeometries(parts)!;
    geometry.computeVertexNormals(); // flat, the corners being unshared
    const pivots = PARTS.map((part) => at(`crowd-${kind}-pivot-${part}`) ?? [0, 0, 0] as Vec);
    bodies.set(kind, {
      name: kind, geometry, rig: RIGS[kind], pivots,
      height: at(`crowd-${kind}-pivot-top`)![1], leg: pivots[PART['thigh-l']][1],
    });
  }
  return bodies;
}

// --- the creatures -------------------------------------------------------------------------------

/** One part of a creature built in code: its triangles, part number, finish and, if fixed, colour. */
function piece(g: THREE.BufferGeometry, part: number, finish: number, color = '#ffffff'): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  for (const a of Object.keys(out.attributes)) if (a !== 'position' && a !== 'normal') out.deleteAttribute(a);
  if (!out.getAttribute('normal')) out.computeVertexNormals();
  const n = out.getAttribute('position').count;
  const c = new THREE.Color(color), col = new Float32Array(n * 3), info = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col.set(finish === TINT ? [1, 1, 1] : [c.r, c.g, c.b], i * 3); info.set([part, 0, finish], i * 3); }
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('aInfo', new THREE.BufferAttribute(info, 3));
  return out;
}

/** A thin limb from `a` to `b`, thinner at `b`. */
function limb(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number): THREE.BufferGeometry {
  const along = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(rb, ra, along.length(), 3);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}

const WOLF_HEIGHT = 0.34, EAGLE_HEIGHT = 0.2, SPIDER_HEIGHT = 0.2;

function wolf(): CrowdBody {
  const h = WOLF_HEIGHT;
  const torso = new THREE.CylinderGeometry(0.09, 0.115, 0.5, 5);
  torso.rotateX(Math.PI / 2);
  torso.translate(0, h * 0.7, 0);
  const tail = new THREE.ConeGeometry(0.03, 0.2, 3);
  tail.rotateX(-Math.PI / 2.6);
  tail.translate(0, h * 0.78, -0.3);
  const pivots: Vec[] = [[0, 0, 0], [0, h * 0.85, 0.22]];
  const legs = ([[1, 1, WOLF_PARTS.fl], [-1, 1, WOLF_PARTS.fr], [1, -1, WOLF_PARTS.bl], [-1, -1, WOLF_PARTS.br]] as const).map(([sx, sz, part]) => {
    pivots[part] = [sx * 0.05, h * 0.6, sz * 0.15];
    const l = new THREE.CylinderGeometry(0.022, 0.018, h * 0.6, 3);
    l.translate(sx * 0.05, h * 0.3, sz * 0.15);
    return piece(l, part, TINT);
  });
  // The head: a snout cone with two ears, held up and forward.
  const dark = '#4a4440';
  const snout = new THREE.ConeGeometry(0.075, 0.22, 4);
  snout.rotateX(Math.PI / 2);
  snout.translate(0, h * 0.95, 0.33);
  const ears = [-1, 1].map((sx) => {
    const e = new THREE.ConeGeometry(0.026, 0.08, 3);
    e.translate(sx * 0.04, h * 0.95 + 0.08, 0.27);
    return piece(e, WOLF_PARTS.head, FIXED, dark);
  });
  const geometry = mergeGeometries([piece(torso, WOLF_PARTS.body, TINT), piece(tail, WOLF_PARTS.body, TINT), ...legs, piece(snout, WOLF_PARTS.head, FIXED, dark), ...ears])!;
  return { name: 'wolf', geometry, rig: RIGS.wolf, pivots, height: h, leg: h * 0.6 };
}

function eagle(): CrowdBody {
  const body = new THREE.ConeGeometry(0.09, 0.5, 5);
  body.rotateX(-Math.PI / 2); // tip forward
  // Broad wings, raised a little toward the tips, ending in splayed feathers, and a fanned tail: from
  // the diorama a plain triangle read as a dart (#304).
  const flat = (points: Vec[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    g.computeVertexNormals();
    return g;
  };
  const wing = (sx: number) => {
    const at = (x: number, y: number, z: number): Vec => [sx * x, y, z];
    const root: [Vec, Vec] = [at(0, 0, 0.13), at(0, 0, -0.18)];
    const wrist = (z: number): Vec => at(0.42, 0.09, z);
    // Each feather: its two roots along the wrist, and its tip.
    const feathers: [number, number, number, number][] = [[0.13, 0.05, 0.66, 0.12], [0.04, -0.03, 0.69, 0.0],
      [-0.05, -0.11, 0.66, -0.12], [-0.12, -0.18, 0.6, -0.23]];
    return flat([
      root[0], wrist(0.13), wrist(-0.18), root[0], wrist(-0.18), root[1],
      ...feathers.flatMap(([hi, lo, x, z]): Vec[] => [wrist(hi), at(x, 0.15, z), wrist(lo)]),
    ]);
  };
  const tail = flat([[0, 0, -0.16], [-0.15, 0.01, -0.4], [0, 0, -0.45], [0, 0, -0.16], [0, 0, -0.45], [0.15, 0.01, -0.4]]);
  const head = new THREE.IcosahedronGeometry(0.06, 0);
  head.translate(0, 0.03, 0.26);
  const beak = new THREE.ConeGeometry(0.028, 0.09, 3);
  beak.rotateX(Math.PI / 2 + 0.6); // forward, and hooked down
  beak.translate(0, 0.02, 0.33);
  const geometry = mergeGeometries([
    piece(body, EAGLE_PARTS.body, TINT), piece(wing(1), EAGLE_PARTS['wing-l'], TINT), piece(wing(-1), EAGLE_PARTS['wing-r'], TINT),
    piece(tail, EAGLE_PARTS.body, TINT), piece(head, EAGLE_PARTS.body, FIXED, '#e9e1cf'), piece(beak, EAGLE_PARTS.body, FIXED, '#e0b040'),
  ])!;
  return { name: 'eagle', geometry, rig: RIGS.eagle, pivots: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], height: EAGLE_HEIGHT, leg: EAGLE_HEIGHT, twoSided: true };
}

/**
 * A spider, low and wide: a heavy abdomen slung between eight legs whose knees stand higher than
 * its back, and two pale eyes. Unsettling by its outline and its stillness; nothing to be gory.
 */
function spider(): CrowdBody {
  const h = SPIDER_HEIGHT;
  const abdomen = new THREE.IcosahedronGeometry(0.1, 0);
  abdomen.scale(1, 0.8, 1.25);
  abdomen.translate(0, h * 0.72, -0.09);
  const front = new THREE.IcosahedronGeometry(0.065, 0);
  front.translate(0, h * 0.66, 0.08);
  const pivots: Vec[] = [[0, 0, 0]];
  const legs: THREE.BufferGeometry[] = [];
  [-1, 1].forEach((sx, side) => [0, 1, 2, 3].forEach((n) => {
    const part = 1 + side * 4 + n;
    const z = 0.1 - n * 0.045, reach = 1.5 - n; // fore legs reach forward, hind legs back
    const hip = new THREE.Vector3(sx * 0.04, h * 0.66, z);
    const knee = new THREE.Vector3(sx * 0.2, h * 1.25, z + reach * 0.09);
    const foot = new THREE.Vector3(sx * 0.32, 0.004, z + reach * 0.16);
    pivots[part] = [hip.x, hip.y, hip.z];
    legs.push(piece(limb(hip, knee, 0.017, 0.012), part, TINT), piece(limb(knee, foot, 0.012, 0.003), part, TINT));
  }));
  const eyes = [-1, 1].map((sx) => {
    const eye = new THREE.OctahedronGeometry(0.018, 0);
    eye.translate(sx * 0.03, h * 0.78, 0.14);
    return piece(eye, 0, GLOW, '#cfe0a8');
  });
  const geometry = mergeGeometries([piece(abdomen, 0, TINT), piece(front, 0, TINT), ...legs, ...eyes])!;
  return { name: 'spider', geometry, rig: SPIDER_RIG, pivots, height: h, leg: 0.25 };
}

const CREATURES: Record<CrowdCreature, () => CrowdBody> = { wolf, eagle, spider };
export const creatureBody = (name: CrowdCreature): CrowdBody => CREATURES[name]();

// --- the corners drawn ---------------------------------------------------------------------------

/** The corners a figure wearing `mask` draws, at rest: index into the body's geometry. */
export function drawnCorners(body: CrowdBody, mask: number): number[] {
  const info = body.geometry.getAttribute('aInfo');
  const out: number[] = [];
  for (let i = 0; i < info.count; i++) if (worn(mask, info.getY(i))) out.push(i);
  return out;
}

// --- drawing ----------------------------------------------------------------------------------

/** How many parts the shader knows about (crowdRig.PARTS is fifteen). */
const PART_SLOTS = 16;

const DECLARE = /* glsl */ `
  attribute vec3 aInfo;
  attribute vec4 aPose0;
  attribute vec4 aPose1;
  attribute vec4 aPose2;
  attribute vec4 aPose3;
  uniform vec3 uPivot[${PART_SLOTS}];
  uniform vec3 uAxis[${PART_SLOTS}];
  uniform int uSlot[${PART_SLOTS}];
  uniform int uParent[${PART_SLOTS}];
  // The corner turned about its joint and its parents', child first: crowdRig.posePoint.
  vec3 crowdPose(vec3 v) {
    float mask = aPose3.z;
    if (aInfo.y > 0.5 && mod(floor((mask + 0.5) / exp2(aInfo.y - 1.0)), 2.0) < 0.5) return vec3(0.0);
    int p = int(aInfo.x + 0.5);
    for (int i = 0; i < 4; i++) {
      if (p < 0) break;
      int s = uSlot[p];
      if (s >= 0) {
        vec4 q = s < 4 ? aPose0 : s < 8 ? aPose1 : s < 12 ? aPose2 : aPose3;
        float a = q[s - (s / 4) * 4];
        vec3 k = uAxis[p], d = v - uPivot[p];
        float c = cos(a), n = sin(a);
        v = uPivot[p] + d * c + cross(k, d) * n + k * dot(k, d) * (1.0 - c);
      }
      p = uParent[p];
    }
    return v;
  }
`;
const POSE = /* glsl */ `
  transformed = crowdPose(transformed);
`;

function uniformsOf(body: CrowdBody) {
  const axis = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
  const at = <T>(n: number, f: (i: number) => T, rest: T) => Array.from({ length: PART_SLOTS }, (_, i) => (i < n ? f(i) : rest));
  const n = body.rig.parent.length;
  return {
    uPivot: { value: at(n, (i) => new THREE.Vector3(...(body.pivots[i] ?? [0, 0, 0])), new THREE.Vector3()) },
    uAxis: { value: at(n, (i) => axis[body.rig.axis[i]], axis.x) },
    uSlot: { value: at(n, (i) => body.rig.slot[i], -1) },
    uParent: { value: at(n, (i) => body.rig.parent[i], -1) },
  };
}

/**
 * The material of a body's army, and the one its shadow is drawn with: the same turning of parts,
 * or a shadow would stand still under a walking figure.
 */
export function crowdMaterials(body: CrowdBody): { material: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial } {
  const uniforms = uniformsOf(body);
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0, side: body.twoSided ? THREE.DoubleSide : THREE.FrontSide,
  });
  material.name = `crowd-${body.name}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${DECLARE}\n  varying float vGlow;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${POSE}`)
      .replace('#include <color_vertex>', /* glsl */ `
        vColor = color.rgb;
        #ifdef USE_INSTANCING_COLOR
          // Only the cloth takes the faction's colour: skin, hair and steel keep their own.
          if (abs(aInfo.z - 1.0) < 0.5) vColor *= instanceColor;
        #endif
        vGlow = step(1.5, aInfo.z);
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n  varying float vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * vGlow * 0.5;');
  };
  material.customProgramCacheKey = () => 'crowd';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: body.twoSided ? THREE.DoubleSide : THREE.FrontSide });
  depth.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${DECLARE}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${POSE}`);
  };
  depth.customProgramCacheKey = () => 'crowd-depth';
  return { material, depth };
}
