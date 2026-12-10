// Shaders compiled before a scene is seen (docs/DESIGN.md §3.7): three.js otherwise compiles each
// the first time it is drawn, and the first second of a scene stutters.

import type * as THREE from 'three';
import type { Stage } from './stage';

/** A compile still unfinished after this is not waited for: the scene compiles as it is drawn. */
export const WARM_CAP_MS = 5000;

export interface Compiler {
  /** `THREE.WebGLRenderer.compileAsync`. */
  compileAsync(scene: THREE.Object3D, camera: THREE.Camera): Promise<unknown>;
}

/** How the stage will first be seen: the window's size, and the moment it opens at. */
export interface FirstShot { width: number; height: number; t: number; eventSeconds?: number }

export class Warmer {
  /** Stages three.js is still compiling. */
  private compiling = new Map<Stage, Promise<unknown>>();

  constructor(private compiler: Compiler) {}

  /** Compile a stage's shaders. Resolves when done, failed or taking too long; never rejects. */
  warm(stage: Stage, { width, height, t, eventSeconds }: FirstShot): Promise<void> {
    let compiled: Promise<unknown>;
    try {
      // Sized and set to its moment first: what is lit and hazed decides which shaders it needs.
      stage.resize(width, height);
      stage.update(t, 0, eventSeconds);
      const compile = () => this.compiler.compileAsync(stage.scene, stage.camera);
      const all = [compile()];
      // And what only a later moment shows. three.js takes the materials as it is called, so they
      // can come off again at once; nothing is drawn in between.
      const offAgain = stage.rehearse?.();
      if (offAgain) {
        try { all.push(compile()); } catch (e) { all.push(Promise.reject(e)); } finally { offAgain(); }
      }
      // Every one settled before the stage may be disposed (`discard`).
      compiled = Promise.allSettled(all).then((results) => {
        for (const r of results) if (r.status === 'rejected') throw r.reason;
      });
    } catch (e) {
      console.warn('[ardatir] the shaders were not warmed up', e);
      return Promise.resolve();
    }
    const done = compiled.catch((e) => console.warn('[ardatir] the shaders were not warmed up', e))
      .then(() => { this.compiling.delete(stage); });
    this.compiling.set(stage, done);
    let cap: ReturnType<typeof setTimeout>;
    return Promise.race([done, new Promise<void>((resolve) => { cap = setTimeout(resolve, WARM_CAP_MS); })])
      .then(() => clearTimeout(cap));
  }

  /**
   * Dispose of a stage, once three.js has finished with it: r170's `compileAsync` throws from a
   * timer, and never resolves, if a material is disposed while it is still being polled.
   */
  discard(stage: Stage): void {
    const busy = this.compiling.get(stage);
    if (busy) void busy.then(() => stage.dispose());
    else stage.dispose();
  }
}
