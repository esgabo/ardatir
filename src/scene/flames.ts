// Fire that reads as fire (#480). A kit's tongue flames (`glow-fire-tongue`: Lake-town, the burning
// firs, the Mirkwood feast) are flat four-sided cones; each is drawn instead as a curved tongue with
// a yellow core inside a see-through shell that runs from orange to red, licking on the idle seconds,
// and kept inside the cone it replaces. A roof (a part that both burns and sinks) also glows on its
// slopes and sends up smoke, one instanced mesh for the set. Camp fires and torches in other finishes
// have their bright cores already and are not touched. Used by scene/sets.ts.

import * as THREE from 'three';

/** The finish of the flames drawn as tongues. */
export const TONGUE = 'glow-fire-tongue';

type Rgba = readonly [number, number, number, number];
/** A ring of a tongue: how high up it, how wide against the cone's foot, and its colour (linear). */
type Ring = readonly [number, number, Rgba];

// The shell: see-through, so the core shows in it.
const SHELL: readonly Ring[] = [
  [0, 0.74, [1, 0.5, 0.04, 0.85]],
  [0.2, 0.96, [1, 0.34, 0.014, 0.72]],
  [0.46, 0.76, [1, 0.22, 0.007, 0.82]],
  [0.72, 0.4, [0.95, 0.1, 0.003, 0.92]],
  [1, 0, [0.68, 0.028, 0.002, 0.85]],
];
// The core: solid and yellow to near white, tall enough to show where a tongue stands in needles.
const CORE: readonly Ring[] = [
  [0.03, 0.36, [1, 0.9, 0.48, 1]],
  [0.24, 0.6, [1, 0.82, 0.3, 1]],
  [0.52, 0.36, [1, 0.62, 0.1, 1]],
  [0.82, 0, [1, 0.42, 0.035, 1]],
];
// A small tongue beside it, so no two flames are one shape.
const SIDE: readonly Ring[] = [
  [0.04, 0.36, [1, 0.48, 0.03, 0.9]],
  [0.25, 0.3, [1, 0.26, 0.009, 0.88]],
  [0.6, 0, [0.85, 0.05, 0.002, 0.8]],
];

/** How far a tip swings sideways and how far a ring bends from the axis, against the foot's radius. */
const SWAY = 0.14;
const BEND = 0.12;
/** How much of its height a tongue draws in as it licks: it only ever shrinks, inside its cone. */
export const PULSE = 0.16;

interface Cone { x: number; y: number; z: number; radius: number; height: number; leanX: number; leanZ: number }

/** The cones a geometry is made of: its triangles joined wherever they share a point. */
function cones(geometry: THREE.BufferGeometry): Cone[] {
  const position = geometry.getAttribute('position');
  const points: THREE.Vector3[] = [], parent: number[] = [], known = new Map<string, number>();
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  const weld = (i: number): number => {
    const v = new THREE.Vector3().fromBufferAttribute(position, i);
    const key = v.toArray().map((n) => n.toFixed(5)).join();
    let at = known.get(key);
    if (at === undefined) {
      known.set(key, at = points.length);
      points.push(v);
      parent.push(at);
    }
    return at;
  };
  const index = geometry.index;
  const count = index ? index.count : position.count;
  for (let i = 0; i < count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => weld(index ? index.getX(i + k) : i + k));
    parent[root(b)] = root(a);
    parent[root(c)] = root(a);
  }
  const groups = new Map<number, THREE.Vector3[]>();
  points.forEach((p, i) => {
    const group = groups.get(root(i));
    if (group) group.push(p); else groups.set(root(i), [p]);
  });
  return [...groups.values()].map((group) => {
    const tip = group.reduce((a, b) => (b.y > a.y ? b : a));
    const foot = new THREE.Box3().setFromPoints(group.filter((p) => p !== tip));
    const centre = foot.getCenter(new THREE.Vector3()), size = foot.getSize(new THREE.Vector3());
    const radius = Math.min(size.x, size.z) / 2;
    const lean = (n: number) => Math.min(0.4 * radius, Math.max(-0.4 * radius, n));
    return { x: centre.x, y: foot.min.y, z: centre.z, radius, height: tip.y - foot.min.y, leanX: lean(tip.x - centre.x), leanZ: lean(tip.z - centre.z) };
  });
}

/**
 * The cones of `geometry` as tongues of fire, in one geometry still. Corners carry their colour and
 * how see-through they are, and `flame`: how far up the tongue (0–1), when it licks, how far it may
 * swing and how high over its foot it stands, all in the geometry's own units.
 */
export function tongueGeometry(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const points: number[] = [], colours: number[] = [], licks: number[] = [], index: number[] = [];
  const axis = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const cone of cones(geometry)) {
    const seed = Math.sin(cone.x * 12.9898 + cone.z * 78.233) * 43758.5453;
    const phase = (seed - Math.floor(seed)) * Math.PI * 2;
    const tongue = (rings: readonly Ring[], sides: number, aside: number, turn: number) => {
      const centre = (u: number, out: THREE.Vector3) => {
        const bend = BEND * cone.radius * Math.sin(u * Math.PI * 1.6 + phase + turn) * u;
        const off = aside * cone.radius * (1 + 0.15 * u);
        return out.set(
          cone.x + cone.leanX * u + bend + Math.cos(phase + turn) * off,
          cone.y + cone.height * u,
          cone.z + cone.leanZ * u - bend + Math.sin(phase + turn) * off,
        );
      };
      const push = (v: THREE.Vector3, u: number, colour: Rgba) => {
        points.push(v.x, v.y, v.z);
        colours.push(...colour);
        licks.push(u, phase + turn, SWAY * cone.radius, v.y - cone.y);
        return points.length / 3 - 1;
      };
      const rows = rings.map(([u, wide, colour]) => {
        const n = wide ? sides : 1;
        return Array.from({ length: n }, (_, k) => {
          const at = phase + turn + (k / sides) * Math.PI * 2;
          centre(u, a);
          if (wide) a.set(a.x + Math.cos(at) * wide * cone.radius, a.y, a.z + Math.sin(at) * wide * cone.radius);
          return push(a, u, colour);
        });
      });
      // Each face wound to look away from the tongue's own axis.
      const face = (i: number, j: number, k: number) => {
        a.fromArray(points, i * 3);
        b.fromArray(points, j * 3);
        c.fromArray(points, k * 3);
        const middle = a.clone().add(b).add(c).divideScalar(3);
        centre((middle.y - cone.y) / cone.height, axis);
        const out = b.sub(a).cross(c.sub(a)).dot(middle.sub(axis));
        index.push(i, ...(out < 0 ? [k, j] : [j, k]));
      };
      for (let r = 0; r + 1 < rows.length; r++) {
        const low = rows[r], high = rows[r + 1];
        for (let k = 0; k < sides; k++) {
          const next = (k + 1) % sides;
          face(low[k], low[next], high[k % high.length]);
          if (high.length > 1) face(low[next], high[next], high[k]);
        }
      }
    };
    // Drawn in this order, none writing depth: the core first, so the shell lies over it.
    tongue(CORE, 4, 0, 0);
    tongue(SIDE, 4, 0.45, 2.3);
    tongue(SHELL, 5, 0, 0);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(colours, 4));
  out.setAttribute('flame', new THREE.Float32BufferAttribute(licks, 4));
  out.setIndex(index);
  out.computeVertexNormals();
  return out;
}

/**
 * A flame's material: it shows its corners' colours by its own light, as bright as the site makes
 * the part burn, and licks on `userData.ambient`, the idle seconds.
 */
export function lickingFire(material: THREE.MeshStandardMaterial): { value: number } {
  const ambient = { value: 0 };
  material.userData.ambient = ambient;
  material.emissive.set('#ffffff');
  material.vertexColors = true;
  material.transparent = true;
  material.depthWrite = false;
  material.side = THREE.FrontSide;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uAmbient = ambient;
    shader.vertexShader = 'attribute vec4 flame;\nuniform float uAmbient;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float lick = uAmbient * 7.0 + flame.y;
      float swing = flame.z * flame.x * flame.x;
      transformed.x += swing * sin(lick + flame.x * 4.0);
      transformed.z += swing * cos(lick * 0.8 + flame.x * 3.0);
      transformed.y -= flame.w * ${PULSE} * (0.5 + 0.5 * sin(lick * 1.3));`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `
      totalEmissiveRadiance = vColor.rgb * clamp(totalEmissiveRadiance.r * 0.6, 0.0, 1.1);
      diffuseColor.rgb = vec3(0.0);`);
  };
  return ambient;
}

/** A burning roof's material: its slopes (not walls or floors) glow by `heat`, in slow ragged patches. */
export function emberRoof(material: THREE.MeshStandardMaterial): { heat: { value: number }; ambient: { value: number } } {
  const heat = { value: 0 }, ambient = { value: 0 };
  Object.assign(material.userData, { heat, ambient });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uHeat: heat, uAmbient: ambient });
    shader.vertexShader = 'varying vec3 vEmber;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vEmber = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = 'uniform float uHeat;\nuniform float uAmbient;\nvarying vec3 vEmber;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float up = dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
      float slope = smoothstep(0.2, 0.45, up) * (1.0 - smoothstep(0.94, 0.99, up));
      // two waves that never line up, so the embers lie in ragged patches and not in a chequer
      float patchy = sin(vEmber.x * 7.3 + vEmber.z * 2.9 + vEmber.y * 4.1 + uAmbient * 1.9) * sin(vEmber.z * 5.7 - vEmber.x * 3.4 - uAmbient * 1.3);
      patchy = smoothstep(-0.1, 0.9, patchy);
      totalEmissiveRadiance += vec3(0.34, 0.05, 0.004) * uHeat * slope * (0.22 + 0.78 * patchy);`);
  };
  return { heat, ambient };
}

export interface SmokeSource {
  /** The top of the flames it rises from, in the set. */
  tip: THREE.Vector3;
  /** How much of it smokes now, 0–1. */
  much: () => number;
}

const WARM = new THREE.Color('#c4694a'), COLD = new THREE.Color('#8b838f');

/**
 * The smoke off the burning roofs: `each` puffs a source, all in one draw call, warm from the fire
 * as they leave it and grey above. They lean north-west, away from the camera, so they never come
 * between it and what stands in the streets.
 */
export function roofSmoke(sources: readonly SmokeSource[], each: number) {
  const geometry = new THREE.IcosahedronGeometry(0.12, 0);
  const count = sources.length * each;
  const alpha = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
  geometry.setAttribute('alpha', alpha);
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true, transparent: true, depthWrite: false, roughness: 1 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute float alpha;\nvarying float vAlpha;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vAlpha = alpha;`);
    shader.fragmentShader = 'varying float vAlpha;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.a *= vAlpha;`)
      // lit a little by the fire it rises from, or a night sky swallows it
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += vColor.rgb * 0.3;`);
  };
  const object = new THREE.InstancedMesh(geometry, material, count);
  object.name = 'fx-roof-smoke';
  object.frustumCulled = false;
  object.raycast = () => {};
  const at = new THREE.Vector3(), size = new THREE.Vector3(), turn = new THREE.Quaternion(), matrix = new THREE.Matrix4();
  const axis = new THREE.Vector3(0.3, 1, 0.2).normalize();
  const colour = new THREE.Color();
  for (let i = 0; i < count; i++) object.setColorAt(i, colour); // made before the shaders are compiled

  const update = (ambient: number) => {
    let seen = false;
    sources.forEach((source, s) => {
      const much = source.much();
      seen ||= much > 0.005;
      for (let k = 0; k < each; k++) {
        const i = s * each + k;
        const age = (ambient * 0.13 + k / each + s * 0.37) % 1;
        at.set(
          source.tip.x + Math.sin(k * 2.1 + ambient * 0.6 + s) * 0.09 - 0.65 * age,
          source.tip.y - 0.15 + 2.3 * age,
          source.tip.z + Math.cos(k * 1.7 + s) * 0.07 - 0.5 * age,
        );
        matrix.compose(at, turn.setFromAxisAngle(axis, k * 2.3 + age), size.setScalar(0.9 + 2.3 * age));
        object.setMatrixAt(i, matrix);
        object.setColorAt(i, colour.copy(WARM).lerp(COLD, Math.min(1, age * 2.2)));
        // thick where it leaves the fire, thinning away as it climbs
        alpha.setX(i, 0.72 * much * Math.min(1, age * 7) * (1 - age));
      }
    });
    object.visible = seen;
    object.instanceMatrix.needsUpdate = true;
    if (object.instanceColor) object.instanceColor.needsUpdate = true;
    alpha.needsUpdate = true;
  };
  update(0);
  object.visible = false;
  return {
    object,
    update,
    dispose() {
      object.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
