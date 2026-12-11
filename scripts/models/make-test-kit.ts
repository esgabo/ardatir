// Writes the tiny test kit with a part that burns and a part that sinks
// (tests/fixtures/kits/burning-test.glb), packed with gltfpack exactly as `npm run model:pack`
// packs a Blender export, so the names the site drives are tested through the real packing. Only
// for tests: never give it to a real event. See docs/MODELS.md.
//
//   node scripts/models/make-test-kit.ts

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pack } from './pack.ts';

// GLTFExporter reads its output Blob with a FileReader, which Node doesn't have.
class NodeFileReader {
  result: ArrayBuffer | null = null;
  onloadend: (() => void) | null = null;
  readAsArrayBuffer(blob: Blob) {
    void blob.arrayBuffer().then((b) => { this.result = b; this.onloadend?.(); });
  }
}
(globalThis as Record<string, unknown>).FileReader ??= NodeFileReader;

const root = path.resolve(import.meta.dirname, '../..');
const out = path.join(root, 'tests/fixtures/kits/burning-test.glb');

// One finish for every colour: parts bake.ts would join, if they were not driven by name.
const colour = (name: string, hex: string) => new THREE.MeshStandardMaterial({ name, color: hex, roughness: 0.85 });
const wall = colour('wall', '#d8c8a8');
const roof = colour('roof', '#a04830');
const plank = colour('plank', '#8a6a44');
const post = colour('post', '#5a4630');
const flame = new THREE.MeshStandardMaterial({ name: 'glow-fire-flame', color: '#ff8a2a', emissive: '#ff6a10', roughness: 0.85 });

/** A box with its middle at (x, y, z), written into the geometry: the object stays at the origin. */
function box(w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry {
  return new THREE.BoxGeometry(w, h, d).translate(x, y, z);
}

/** One object of several colours, as Blender exports it: one node, a primitive a material. */
function object(name: string, parts: [THREE.BufferGeometry, THREE.Material][]): THREE.Mesh {
  const mesh = new THREE.Mesh(mergeGeometries(parts.map(([g]) => g), true), parts.map(([, m]) => m));
  mesh.name = name;
  return mesh;
}

function empty(name: string, x: number, y: number, z: number): THREE.Object3D {
  const o = new THREE.Object3D();
  o.name = name;
  o.position.set(x, y, z);
  return o;
}

const kit = new THREE.Group();
kit.name = 'burning-test';

const terrain = object('terrain', [[box(10, 0.2, 10, 0, -0.1, 0), colour('grass', '#5a7a3a')]]);

// The house at (2, 0, 0), 1 high under a roof of 0.4: it burns.
const house = object('burn-house', [[box(1.2, 1, 1, 2, 0.5, 0), wall], [box(1.4, 0.4, 1.2, 2, 1.2, 0), roof]]);
const flames = object('flames', [[box(0.5, 0.6, 0.5, 2, 1.7, 0), flame]]);
house.add(flames, empty('fx-fire-house', 2, 1.8, 0), empty('fx-smoke-house', 2.3, 1.4, 0), empty('fx-lamp-house', 2, 0.6, 0.6));

// The pier at (-2, 0, 0), 0.6 high: it sinks.
const pier = object('sink-pier', [[box(2, 0.2, 1, -2, 0.5, 0), plank], [box(0.2, 0.4, 0.2, -2.8, 0.2, 0), post]]);
// An awning that `reveal` can lift, on a part that sinks: the two have to compose.
pier.add(object('cover-awning', [[box(0.6, 0.05, 0.6, -2, 0.575, 0), wall]]), empty('fx-lamp-pier', -1.2, 0.9, 0));

// A part of one colour comes out as a mesh of its own name, beside a plain one of the same finish.
const tree = object('burn-tree', [[box(0.3, 1, 0.3, 0, 0.5, -3), colour('needle', '#2f4a2a')]]);
const well = object('well', [[box(0.5, 0.4, 0.5, 0, 0.2, 3), wall], [box(0.6, 0.1, 0.6, 0, 0.9, 3), roof]]);

kit.add(terrain, house, pier, tree, well);

const glb = await new GLTFExporter().parseAsync(kit, { binary: true }) as ArrayBuffer;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ardatir-kit-'));
const raw = path.join(tmp, 'burning-test.glb');
fs.writeFileSync(raw, Buffer.from(glb));
fs.mkdirSync(path.dirname(out), { recursive: true });
await pack(raw, out);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`wrote ${path.relative(root, out)} (${fs.statSync(out).size} bytes)`);
