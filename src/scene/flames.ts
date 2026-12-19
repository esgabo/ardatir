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

// Every tongue is widest at its foot, so it sits in what burns. The shell is see-through, so the
// core shows in it, and thinnest at the foot, where it meets the roof or the bough.
const SHELL: readonly Ring[] = [
  [0, 1, [1, 0.5, 0.04, 0.6]],
  [0.18, 0.9, [1, 0.34, 0.014, 0.74]],
  [0.45, 0.68, [1, 0.22, 0.007, 0.82]],
  [0.72, 0.36, [0.95, 0.1, 0.003, 0.92]],
  [1, 0, [0.68, 0.028, 0.002, 0.85]],
];
// The core: solid and yellow to near white, tall enough to show where a tongue stands in needles.
const CORE: readonly Ring[] = [
  [0.02, 0.6, [1, 0.9, 0.48, 1]],
  [0.24, 0.52, [1, 0.82, 0.3, 1]],
  [0.52, 0.32, [1, 0.62, 0.1, 1]],
  [0.82, 0, [1, 0.42, 0.035, 1]],
];
// A small tongue beside it, so no two flames are one shape.
const SIDE: readonly Ring[] = [
  [0.04, 0.36, [1, 0.48, 0.03, 0.9]],
  [0.25, 0.3, [1, 0.26, 0.009, 0.88]],
  [0.6, 0, [0.85, 0.05, 0.002, 0.8]],
];

/**
 * Flames among a fir's needles are hidden by them up to the colour of the tips, so they are drawn
 * wider and taller than their cones, and further out from the trunk (all against the cone).
 */
const BOUGHS = { wide: 1.6, high: 1.2, out: 1.3 };
/** How far a tip swings sideways and how far a ring bends from the axis, against the foot's radius. */
const SWAY = 0.14;
const BEND = 0.12;
/** How much of its height a tongue draws in as it licks: it only ever shrinks, inside its cone. */
export const PULSE = 0.16;

interface Cone { x: number; y: number; z: number; radius: number; height: number; leanX: number; leanZ: number }

/** A number from 0 to 1 for a pair of whole numbers, the same at every load. */
const chance = (x: number, z: number, salt: number) => {
  const n = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453;
  return n - Math.floor(n);
};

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
export function tongueGeometry(geometry: THREE.BufferGeometry, among?: 'boughs'): THREE.BufferGeometry {
  const points: number[] = [], colours: number[] = [], licks: number[] = [], index: number[] = [];
  const axis = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let flames = cones(geometry);
  if (among) {
    // one tree's flames stand round its trunk, so their middle is the trunk
    const mid = (n: (c: Cone) => number) => flames.reduce((sum, c) => sum + n(c), 0) / flames.length;
    const x = mid((c) => c.x), z = mid((c) => c.z);
    // and no two alike, or a ring of them a tier reads as candles on the tree
    const odd = (c: Cone, salt: number) => chance(Math.round(c.x * 97), Math.round((c.z + c.y) * 89), salt);
    flames = flames.map((c) => ({
      ...c,
      x: x + (c.x - x) * BOUGHS.out,
      z: z + (c.z - z) * BOUGHS.out,
      y: c.y + (odd(c, 1) - 0.5) * 0.4 * c.height,
      radius: c.radius * BOUGHS.wide * (0.75 + 0.5 * odd(c, 2)),
      height: c.height * BOUGHS.high * (0.65 + 0.65 * odd(c, 3)),
    }));
  }
  for (const cone of flames) {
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

/**
 * Where embers lie, over a square that wraps: `size` texels a side, `per` to a unit of the scene.
 * Noise of several grains, pushed up and down so most of it is dark, with no rows in it.
 */
export function emberField() {
  const size = 256, per = 16, data = new Uint8Array(size * size);
  // grid cells across the square, and how much each counts
  const grains = [[29, 0.55], [53, 0.3], [97, 0.15]] as const;
  const ease = (t: number) => t * t * (3 - 2 * t);
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      let v = 0;
      grains.forEach(([cells, much], salt) => {
        const gx = (x / size) * cells, gz = (z / size) * cells;
        const x0 = Math.floor(gx), z0 = Math.floor(gz);
        const fx = ease(gx - x0), fz = ease(gz - z0);
        const at = (i: number, j: number) => chance((x0 + i) % cells, (z0 + j) % cells, salt);
        v += much * ((at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fz) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fz);
      });
      data[z * size + x] = Math.round(255 * ease(Math.min(1, Math.max(0, (v - 0.46) / 0.22))));
    }
  }
  return { size, per, data };
}

/** The embers as a texture that repeats. The set that asks for it disposes of it. */
export function emberTexture(): THREE.DataTexture {
  const { size, data } = emberField();
  const texture = new THREE.DataTexture(data, size, size, THREE.RedFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/**
 * A burning thing's material, glowing by `heat` in ragged patches that slowly breathe: a roof on its
 * slopes (not its walls or floors), a fir's boughs on every face.
 */
export function embers(material: THREE.MeshStandardMaterial, field: THREE.Texture, on: 'roof' | 'boughs'): { heat: { value: number }; ambient: { value: number } } {
  const heat = { value: 0 }, ambient = { value: 0 };
  Object.assign(material.userData, { heat, ambient });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uHeat: heat, uAmbient: ambient, uEmbers: { value: field }, uRoof: { value: on === 'roof' ? 1 : 0 } });
    shader.vertexShader = 'varying vec3 vEmber;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vEmber = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = 'uniform float uHeat;\nuniform float uAmbient;\nuniform float uRoof;\nuniform sampler2D uEmbers;\nvarying vec3 vEmber;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float up = dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
      float slope = smoothstep(0.2, 0.45, up) * (1.0 - smoothstep(0.94, 0.99, up));
      // height sheared into the two ground directions, so a slope is not streaked down its face
      vec2 over = vec2(vEmber.x + vEmber.y * 0.7, vEmber.z + vEmber.y * 0.4) / 16.0;
      float patchy = texture2D(uEmbers, over).r;
      // a second, drifting look at the same field makes each patch brighten and dim on its own
      patchy *= 0.65 + 0.7 * texture2D(uEmbers, over * 0.61 + vec2(0.37, 0.71) + uAmbient * 0.006).r;
      totalEmissiveRadiance += vec3(0.34, 0.05, 0.004) * uHeat * mix(0.6, slope, uRoof) * (0.14 + 0.86 * patchy);`);
  };
  return { heat, ambient };
}

export interface SmokeSource {
  /** The top of the flames it rises from, in the set. */
  tip: THREE.Vector3;
  /** How much of it smokes now, 0–1. */
  much: () => number;
}

const WARM = new THREE.Color('#8f5a45'), COLD = new THREE.Color('#7d7782');
/**
 * Puffs a plume, at every quality: they are one draw call together, and fewer come apart into
 * separate shapes hanging in the air.
 */
const PUFFS = 16;

/**
 * The smoke off the burning roofs, all in one draw call, warm from the fire as it leaves it and grey
 * above, each puff soft at its edge and lapping the next. It leans north-west, away from the camera,
 * so it never comes between it and what stands in the streets.
 */
export function roofSmoke(sources: readonly SmokeSource[]) {
  const geometry = new THREE.IcosahedronGeometry(0.12, 1);
  const count = sources.length * PUFFS;
  const alpha = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
  geometry.setAttribute('alpha', alpha);
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, depthWrite: false, roughness: 1 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute float alpha;\nvarying float vAlpha;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vAlpha = alpha;`);
    shader.fragmentShader = 'varying float vAlpha;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.a *= vAlpha;`)
      // fading to nothing at its edge, so a puff is no hexagon (the site's camera is orthographic)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      diffuseColor.a *= smoothstep(0.05, 0.9, abs(normal.z));`)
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
      for (let k = 0; k < PUFFS; k++) {
        const i = s * PUFFS + k;
        const age = (ambient * 0.1 + k / PUFFS + s * 0.37) % 1;
        // slow off the roof, so it is thickest there
        const up = age * (0.6 + 0.4 * age);
        at.set(
          source.tip.x + Math.sin(k * 2.1 + ambient * 0.6 + s) * 0.07 - 0.6 * up,
          source.tip.y - 0.15 + 2 * up,
          source.tip.z + Math.cos(k * 1.7 + s) * 0.05 - 0.45 * up,
        );
        matrix.compose(at, turn.setFromAxisAngle(axis, k * 2.3 + age), size.setScalar(1.4 + 2 * age));
        object.setMatrixAt(i, matrix);
        object.setColorAt(i, colour.copy(WARM).lerp(COLD, Math.min(1, age * 2.2)));
        // thick where it leaves the fire, thinning away as it climbs
        alpha.setX(i, 0.62 * much * Math.min(1, age * 7) * (1 - age));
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
