// The crowd figures the site draws, read as the tests need them: the packed file's bodies, armies
// dressed in them, and where each figure's drawn corners are.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Army, Faction } from '../../src/data/types.ts';
import { createArmies, type Armies, type Figure } from '../../src/scene/armies.ts';
import { drawnCorners, parseCrowd, type CrowdBody } from '../../src/scene/crowd.ts';
import { PART, posePoint, type PartName } from '../../src/scene/crowdRig.ts';

const file = fs.readFileSync(path.join(import.meta.dirname, '../../assets/props/crowd/crowd.glb'));
const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, '');

/** The people, as the site reads them. */
export const bodies = parseCrowd(gltf.scene);

/** An event's armies with everybody dressed, as they are once the crowd file has arrived. */
export const dressedArmies = (armies: Army[], factions: Map<string, Faction>, tile: THREE.Object3D, seed: number, options: { banners: boolean; seconds?: number }) =>
  createArmies(armies, factions, tile, seed, { ...options, bodies });

export interface Placed { position: THREE.Vector3; quaternion: THREE.Quaternion; scale: THREE.Vector3 }

/** Where a figure's instance stands, which way it is turned and how big it is (all zero offstage). */
export function placed(f: Figure): Placed {
  const m = new THREE.Matrix4();
  f.mesh.getMatrixAt(f.index, m);
  const out = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), scale: new THREE.Vector3() };
  m.decompose(out.position, out.quaternion, out.scale);
  return out;
}

/** A figure's drawn corners in its own frame: facing +z, its feet at the origin, in tile units. */
export function ownCorners(f: Figure): THREE.Vector3[] {
  const { position, quaternion } = placed(f);
  const back = quaternion.clone().invert();
  return f.corners().map((p) => p.sub(position).applyQuaternion(back));
}

/** Which variable parts a modelled figure wears (crowdRig.ts, `worn`). */
export const maskOf = (f: Figure): number => f.mesh.geometry.getAttribute('aPose3').getZ(f.index);

/** Some parts of a modelled figure (its head, say), posed, in the world. */
export function partCorners(f: Figure, ...parts: PartName[]): THREE.Vector3[] {
  const body = f.mesh.userData.body as CrowdBody, m = new THREE.Matrix4();
  f.mesh.getMatrixAt(f.index, m);
  if (m.elements[0] === 0 && m.elements[2] === 0) return [];
  const angles = [0, 1, 2, 3].flatMap((k) => {
    const a = f.mesh.geometry.getAttribute(`aPose${k}`);
    return [a.getX(f.index), a.getY(f.index), a.getZ(f.index), a.getW(f.index)];
  });
  const at = f.mesh.geometry.getAttribute('position'), info = f.mesh.geometry.getAttribute('aInfo');
  const wanted = new Set(parts.map((p) => PART[p]));
  return drawnCorners(body, maskOf(f)).filter((i) => wanted.has(info.getX(i)))
    .map((i) => new THREE.Vector3(...posePoint(body.rig, body.pivots, [at.getX(i), at.getY(i), at.getZ(i)], info.getX(i), angles)).applyMatrix4(m));
}

/** The person without what is in their hands: a spear is not the man. */
export const bodyCorners = (f: Figure): THREE.Vector3[] =>
  partCorners(f, 'root', 'spine', 'head', 'thigh-l', 'shin-l', 'thigh-r', 'shin-r', 'arm-l', 'fore-l', 'arm-r', 'fore-r', 'grip-l', 'grip-r');

/** A figure standing, as the scene tests measure it; none while it is offstage. */
export function shapeOf(f: Figure) {
  const { position, quaternion, scale } = placed(f);
  if (scale.x <= 0) return undefined;
  const back = quaternion.clone().invert();
  const body = f.mesh.userData.body as CrowdBody;
  // Half the width across the shoulders, from the figure's own middle.
  const radius = Math.max(...bodyCorners(f).map((p) => Math.abs(p.sub(position).applyQuaternion(back).x)));
  const skull = new THREE.Box3().setFromPoints(partCorners(f, 'head'));
  const size = skull.getSize(new THREE.Vector3());
  return {
    x: position.x, y: position.y, z: position.z, radius,
    /** How tall they stand: the crown of the head, above their feet. */
    top: body.height * scale.y,
    head: skull.getCenter(new THREE.Vector3()), headR: Math.max(size.x, size.z) / 2,
  };
}

/**
 * The figures as solid meshes, posed as they are drawn, for casting rays at: the instanced meshes
 * themselves know only the rest pose, since their limbs are turned in the shader.
 */
export function solids(figures: readonly Figure[]): THREE.Mesh[] {
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  return figures.flatMap((f) => {
    const corners = f.corners();
    return corners.length ? [new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(corners), material)] : [];
  });
}

/** Every figure of every army. */
export const everyone = (made: Armies, armies: number): Figure[] => Array.from({ length: armies }, (_, n) => made.figures(n)).flat();
