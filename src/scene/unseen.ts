// A figure that can't be seen (Bilbo with the Ring on, docs/DESIGN.md §9.2, #251): drawn faint and
// cool so a visitor can still follow it, with a short gold glint at its hand as it goes. How unseen
// it is at `t` is `unseenAt` in timeline.ts; this puts it on the figure.

import * as THREE from 'three';
import { glowTexture } from './util';

/** Drawn after the contact discs (1), which the figure stands on: first its depth, then its colour. */
const DEPTH_ORDER = 2;
const COLOUR_ORDER = 2.5;

/** The look, in one place. */
export const UNSEEN = {
  /** How much of the figure is left. */
  opacity: 0.35,
  /** Its colours are multiplied by this cool pale blue, */
  tint: '#a9bfdc',
  /** and it is lifted by this much of this light, or it is lost on dark ground. */
  glow: '#6f8fb8',
  glowStrength: 0.45,
  /** The gold at the hand, */
  glint: '#ffd76a',
  /** and the share of its contact shadow that stays. */
  contact: 0.45,
};

/**
 * The veiled figure's depth, written before any of its colour: only the nearest surface is then
 * blended, and an arm or a leg behind the body does not show through it. Parts that move as one
 * (the same skeleton and place) are one mesh, so a figure costs one draw call more, not one a part.
 */
function depthPass(parts: readonly THREE.Mesh[]): THREE.Mesh[] {
  const groups = new Map<string, THREE.Mesh[]>();
  for (const mesh of parts) {
    const skinned = mesh as THREE.SkinnedMesh;
    const side = (mesh.material as THREE.Material).side;
    const key = JSON.stringify([mesh.parent?.uuid, mesh.position, mesh.quaternion.toArray(), mesh.scale, side,
      // A copied figure has a Skeleton a mesh, over the same bones (SkeletonUtils.clone).
      skinned.isSkinnedMesh ? [skinned.skeleton.bones.map((b) => b.uuid), skinned.skeleton.boneInverses.map((m) => m.elements),
        skinned.bindMatrix.elements, skinned.bindMode] : null]);
    const group = groups.get(key);
    if (group) group.push(mesh); else groups.set(key, [mesh]);
  }
  return [...groups.values()].map((group) => {
    const [first] = group;
    const skinned = first as THREE.SkinnedMesh;
    const names = skinned.isSkinnedMesh ? ['position', 'skinIndex', 'skinWeight'] : ['position'];
    const geometry = new THREE.BufferGeometry();
    for (const name of names) {
      const values: number[] = [];
      for (const mesh of group) {
        const from = mesh.geometry.getAttribute(name);
        for (let i = 0; i < from.count; i++) for (let k = 0; k < from.itemSize; k++) values.push(from.getComponent(i, k));
      }
      const size = first.geometry.getAttribute(name).itemSize;
      geometry.setAttribute(name, name === 'skinIndex'
        ? new THREE.Uint16BufferAttribute(values, size) : new THREE.Float32BufferAttribute(values, size));
    }
    const indices: number[] = [];
    let from = 0;
    for (const mesh of group) {
      const count = mesh.geometry.getAttribute('position').count;
      const index = mesh.geometry.index;
      for (let i = 0; i < (index ? index.count : count); i++) indices.push(from + (index ? index.getX(i) : i));
      from += count;
    }
    geometry.setIndex(indices);
    // Transparent, so it draws with the veil, after the ground and the contact disc under the
    // figure; pushed back a hair, so the colour drawn on the same surface is never behind it.
    const material = new THREE.MeshBasicMaterial({
      colorWrite: false, transparent: true, side: (first.material as THREE.Material).side,
      polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    });
    let depth: THREE.Mesh;
    if (skinned.isSkinnedMesh) {
      const own = new THREE.SkinnedMesh(geometry, material);
      own.bindMode = skinned.bindMode;
      own.bind(skinned.skeleton, skinned.bindMatrix);
      depth = own;
    } else {
      depth = new THREE.Mesh(geometry, material);
    }
    depth.name = 'veil-depth';
    depth.position.copy(first.position);
    depth.quaternion.copy(first.quaternion);
    depth.scale.copy(first.scale);
    depth.frustumCulled = first.frustumCulled;
    depth.renderOrder = DEPTH_ORDER;
    depth.visible = false;
    first.parent?.add(depth);
    return depth;
  });
}

export interface Veil {
  /** What was last set. */
  readonly amount: number;
  /** 0 as the figure is, 1 unseen. */
  set(amount: number): void;
  /** Puts the figure's own materials back and frees the copies. */
  dispose(): void;
}

/**
 * The veil over one figure's body. Its materials are copied, never changed: a model's are shared by
 * every figure that uses it (models.ts). At 0 the figure has its own again.
 */
export function createVeil(body: THREE.Object3D): Veil {
  const parts: { mesh: THREE.Mesh; own: THREE.MeshStandardMaterial; order: number; shadow: boolean }[] = [];
  body.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) parts.push({ mesh, own: mesh.material as THREE.MeshStandardMaterial, order: mesh.renderOrder, shadow: mesh.castShadow });
  });
  // Oldest first: three.js draws by material id where all else is even (bake.ts, keepDrawingOrder).
  const copies = new Map([...new Set(parts.map((p) => p.own))].sort((a, b) => a.id - b.id).map((own) => {
    const copy = own.clone();
    // One pass a mesh, or a two-sided figure would cost two draws.
    Object.assign(copy, { transparent: true, depthWrite: true, forceSinglePass: true });
    return [own, copy];
  }));
  const tint = new THREE.Color(UNSEEN.tint);
  const wash = new THREE.Color();
  const depths = depthPass(parts.map((p) => p.mesh));
  let on = 0;
  return {
    get amount() { return on; },
    set(amount) {
      on = amount;
      wash.setRGB(1, 1, 1).lerp(tint, amount);
      for (const depth of depths) depth.visible = amount > 0;
      for (const [own, copy] of copies) {
        copy.opacity = own.opacity * (1 - (1 - UNSEEN.opacity) * amount);
        copy.color.copy(own.color).multiply(wash);
        copy.emissive.set(UNSEEN.glow);
        copy.emissiveIntensity = UNSEEN.glowStrength * amount;
      }
      for (const { mesh, own, order, shadow } of parts) {
        const veiled = amount > 0;
        mesh.material = veiled ? copies.get(own)! : own;
        mesh.renderOrder = veiled ? COLOUR_ORDER : order;
        mesh.castShadow = shadow && amount <= 0.5; // a faint figure with a full shadow reads wrong
      }
    },
    dispose() {
      this.set(0);
      for (const copy of copies.values()) copy.dispose();
      for (const depth of depths) {
        depth.removeFromParent();
        depth.geometry.dispose();
        (depth.material as THREE.Material).dispose();
      }
    },
  };
}

/**
 * The glint: one soft gold light on the left hand. `userData.shine(amount, body, height)` sets it
 * for a figure `height` tall; the placeholder has no hand, so it shines where one would be.
 */
export function createGlint(): THREE.Sprite {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: UNSEEN.glint, transparent: true, depthWrite: false, depthTest: false,
    blending: THREE.AdditiveBlending,
  }));
  sprite.name = 'glint';
  sprite.renderOrder = 3;
  sprite.userData.shine = (amount: number, body: THREE.Object3D, height: number) => {
    body.updateWorldMatrix(true, true);
    // three.js takes the dot out of a bone's name as it loads it.
    const hand = body.getObjectByName('handL');
    if (hand) hand.getWorldPosition(sprite.position);
    else body.localToWorld(sprite.position.set(height * 0.18, height * 0.45, 0));
    sprite.scale.setScalar(height * 0.9 * (0.5 + 0.5 * amount));
    sprite.material.opacity = amount;
  };
  return sprite;
}
