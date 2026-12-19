// Soft daylight at a way out (#480). A kit's `daylight` surface is a flat pale panel in a doorway;
// it is drawn instead as a graded glow, warm and bright inside and cooler towards its frame, and
// light falls from it: a wash on the treads below and a faint shaft in the air, one mesh that only
// adds light. The doorway faces +x, with what it lights below it that way. Used by scene/sets.ts.

import * as THREE from 'three';
import type { HeightField } from './ground';

/** The finish of a way out's daylight. */
export const DAYLIGHT = 'daylight';

// Linear colours: inside the doorway, and at its frame.
const WARM = new THREE.Color().setRGB(1, 0.86, 0.6);
const COOL = new THREE.Color().setRGB(0.2, 0.3, 0.46);

/** A sheet of corners by rows and columns, each given its place and colour, added to the lists. */
function sheet(
  rows: number, columns: number, corner: (row: number, column: number) => [THREE.Vector3, THREE.Color, number],
  points: number[], colours: number[], index: number[],
): void {
  const first = points.length / 3;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const [at, colour, alpha] = corner(r, c);
      points.push(at.x, at.y, at.z);
      colours.push(colour.r, colour.g, colour.b, alpha);
    }
  }
  for (let r = 0; r + 1 < rows; r++) {
    for (let c = 0; c + 1 < columns; c++) {
      const a = first + r * columns + c, b = a + columns;
      index.push(a, a + 1, b + 1, a, b + 1, b);
    }
  }
}

function built(points: number[], colours: number[], index: number[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(colours, 4));
  out.setIndex(index);
  out.computeVertexNormals();
  return out;
}

/** The doorway's panel as a graded glow, across the front of `box` (the kit's own panel, in the set). */
export function glowPanel(box: THREE.Box3): THREE.BufferGeometry {
  const points: number[] = [], colours: number[] = [], index: number[] = [];
  const across = [0, 0.16, 0.34, 0.5, 0.66, 0.84, 1];
  // how high up, and how bright inside at that height
  const up: readonly [number, number][] = [[0, 0.3], [0.2, 0.55], [0.48, 0.85], [0.74, 1], [1, 0.4]];
  const colour = new THREE.Color();
  // columns run from +z to -z, so that the panel's face looks along +x
  sheet(up.length, across.length, (r, c) => {
    const [v, bright] = up[r], u = across[c];
    const inside = bright * (1 - Math.abs(2 * u - 1) ** 1.8);
    return [
      new THREE.Vector3(box.max.x, box.min.y + (box.max.y - box.min.y) * v, box.max.z - (box.max.z - box.min.z) * u),
      colour.copy(COOL).lerp(WARM, inside),
      1,
    ];
  }, points, colours, index);
  return built(points, colours, index);
}

/** Its material shows its corners' colours by their own light, whatever the hour indoors. */
export function daylit(material: THREE.MeshStandardMaterial): void {
  material.color.set('#000000');
  material.emissive.set('#ffffff');
  material.emissiveIntensity = 1;
  material.vertexColors = true;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `
      totalEmissiveRadiance = vColor.rgb;`);
  };
}

/** How far the light reaches from the doorway, along +x. */
const REACH = 3.2;

/**
 * The light that falls from the doorway `box` onto what `ground` says is below it: a wash on each
 * tread, fading as it goes down, and three thin sheets in the air from the opening to the stair.
 */
export function daySpill(box: THREE.Box3, ground: HeightField) {
  const points: number[] = [], colours: number[] = [], index: number[] = [];
  const from = box.max.x, z = (box.min.z + box.max.z) / 2, half = (box.max.z - box.min.z) / 2;
  const height = (x: number) => ground(x, z) ?? box.min.y;
  const along = (x: number) => Math.min(1, Math.max(0, (x - from) / REACH));
  const colour = new THREE.Color();
  const tint = (s: number) => colour.copy(WARM).lerp(COOL, s * 0.7);

  // The wash: one flat strip a tread, between the edges where the ground's height changes.
  const side = [-1.02, -0.6, 0, 0.6, 1.02];
  const lit = [0, 0.75, 1, 0.75, 0];
  const step = 0.02;
  let start = from + step;
  for (let x = start + step; x <= from + REACH + step; x += step) {
    if (x < from + REACH && Math.abs(height(x) - height(start)) < 0.01) continue;
    const end = x - step, y = height(start) + 0.012;
    const ends = [start, end];
    sheet(2, side.length, (r, c) => {
      const s = along(ends[r]);
      return [new THREE.Vector3(ends[r], y, z - side[c] * half), tint(s), 0.5 * (1 - s) ** 2 * lit[c]];
    }, points, colours, index);
    start = x;
  }

  // The shaft: from high and low in the opening down to the stair, nothing where it lands.
  for (const [high, wide, far, alpha] of [[0.78, 0.55, 0.8, 0.09], [0.55, 0.75, 0.62, 0.08], [0.3, 0.9, 0.44, 0.07]] as const) {
    const top = box.min.y + (box.max.y - box.min.y) * high, x = from + REACH * far;
    sheet(2, 3, (r, c) => [
      new THREE.Vector3(r ? x : from + 0.01, r ? height(x) + 0.02 : top, z - (c - 1) * half * (r ? wide + 0.1 : wide)),
      tint(r ? far : 0),
      r || c !== 1 ? 0 : alpha,
    ], points, colours, index);
  }

  const geometry = built(points, colours, index);
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, fog: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const object = new THREE.Mesh(geometry, material);
  object.name = 'fx-daylight-spill';
  object.raycast = () => {};
  return {
    object,
    /** How much of the doorway is there, 0–1: the light goes with it. */
    update(there: number) {
      object.visible = there > 0.005;
      material.opacity = there;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
