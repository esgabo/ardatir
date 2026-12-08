// The device measured where nobody sees it (docs/DESIGN.md §9.1, #187): behind the loading card,
// after the warm-up, the scene about to be shown is drawn a few times and each drawing is timed. A
// slow device is taken a level down before the scene appears, because switching shadows in the
// middle of one pops. The decision is `stepDown` in quality.ts; this times, and puts the result on.

import type * as THREE from 'three';
import type { QualitySettings } from './quality';

/** Drawn first and not timed: they upload the scene's geometry, textures and shadow map. */
export const PRIMING_FRAMES = 2;
export const MEASURED_FRAMES = 24;

export interface Measuring {
  /** Draw the frame and wait until the graphics processor has finished it. */
  draw(): void;
  /** True while nobody can see the canvas and this stage is still the one coming. */
  covered(): boolean;
  /** Between frames the page gets a turn, so the card keeps moving and answering. */
  nextFrame?: () => Promise<unknown>;
  now?: () => number;
}

const animationFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/**
 * How long each of 24 drawings took, in milliseconds; undefined when the cover was lost first. The
 * drawing alone is timed, not the gap between frames: a gap follows the screen's refresh (a screen
 * held to 30 a second would look slow) and says little about a canvas that is not being shown.
 */
export async function measureFrames({ draw, covered, nextFrame = animationFrame, now = () => performance.now() }: Measuring): Promise<number[] | undefined> {
  const frames: number[] = [];
  for (let i = 0; i < PRIMING_FRAMES + MEASURED_FRAMES; i++) {
    await nextFrame();
    if (!covered()) return undefined;
    const from = now();
    draw();
    if (i >= PRIMING_FRAMES) frames.push(now() - from);
  }
  return frames;
}

/** What of the renderer a quality sets. */
export interface Renderer {
  setPixelRatio(ratio: number): void;
  shadowMap: { enabled: boolean };
}

/**
 * Put a lower quality on what is already built: the pixel ratio and the shadow map. The counts of
 * small moving things and the map's grid are fixed when a stage is built, so they follow with the next.
 */
export function lowerRender(renderer: Renderer, scenes: readonly THREE.Object3D[], settings: QualitySettings, devicePixelRatio: number): void {
  renderer.setPixelRatio(Math.min(devicePixelRatio, settings.maxPixelRatio));
  renderer.shadowMap.enabled = settings.shadows;
  for (const scene of scenes) {
    scene.traverse((o) => {
      const light = o as THREE.DirectionalLight;
      if (!light.isLight || !light.castShadow) return;
      // On the light as well as the renderer: three.js recompiles materials when the lights that cast
      // change, and not when only the renderer's switch does, which would leave the shadows frozen.
      if (!settings.shadows) light.castShadow = false;
      light.shadow.mapSize.set(settings.shadowMap, settings.shadowMap);
      light.shadow.map?.dispose();
      light.shadow.map = null; // made again, at its size, when next drawn
    });
  }
}
