// A figure that can't be seen (Bilbo with the Ring on, docs/DESIGN.md §9.2, #251): drawn faint and
// cool so a visitor can still follow it, with a short gold glint at its hand as it goes. How unseen
// it is at `t` is `unseenAt` in timeline.ts; this puts it on the figure.

import * as THREE from 'three';
import { glowTexture } from './util';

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
    // One pass a mesh, or a two-sided figure would cost two draws; depth written, so an arm
    // does not show through the body.
    Object.assign(copy, { transparent: true, depthWrite: true, forceSinglePass: true });
    return [own, copy];
  }));
  const white = new THREE.Color(1, 1, 1);
  const tint = new THREE.Color(UNSEEN.tint);
  let on = 0;
  return {
    get amount() { return on; },
    set(amount) {
      on = amount;
      for (const [own, copy] of copies) {
        copy.opacity = own.opacity * (1 - (1 - UNSEEN.opacity) * amount);
        copy.color.copy(own.color).multiply(white.clone().lerp(tint, amount));
        copy.emissive.set(UNSEEN.glow);
        copy.emissiveIntensity = UNSEEN.glowStrength * amount;
      }
      for (const { mesh, own, order, shadow } of parts) {
        const veiled = amount > 0;
        mesh.material = veiled ? copies.get(own)! : own;
        mesh.renderOrder = veiled ? 2 : order; // after the contact discs (1), which it stands on
        mesh.castShadow = shadow && amount <= 0.5; // a faint figure with a full shadow reads wrong
      }
    },
    dispose() {
      this.set(0);
      for (const copy of copies.values()) copy.dispose();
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
