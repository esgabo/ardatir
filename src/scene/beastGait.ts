// How a beast is seen to move at t: what its model plays, and how far it is walking, which its
// rider's `ride` follows (docs/DESIGN.md §9.2). Pure; beastFigures.ts and dioramaStage.ts use it.

import type { Beast, Track } from '../data/types';
import { actionMix, strideSeconds } from '../timeline';
import { clipLayers, type ClipLayer, type Gait } from './modelClips';

/** How tall a beast stands at scale 1, to the tips of its ears, in tile units. */
export const BEAST_HEIGHT = 0.95;
/** The ground its walk cycle covers in a second of the clip at its own pace, per unit of height. */
const STRIDE = 0.9;

export const beastTrack = (beast: Beast): Track => ({ characterId: beast.id, keyframes: beast.keyframes, ...beast.becomes ? { becomes: beast.becomes } : {} });

export function beastLayers(beast: Beast, t: number, eventSeconds: number, track: Track = beastTrack(beast)): { layers: ClipLayer[]; gait: Gait } {
  const height = BEAST_HEIGHT * (beast.scale ?? 1);
  const strides = strideSeconds(track, t, eventSeconds, () => STRIDE * height);
  const layers = clipLayers(actionMix(track, t, eventSeconds), eventSeconds, t, strides);
  const w = layers.reduce((sum, l) => sum + (l.action === 'walk' || l.action === 'run' ? l.w : 0), 0);
  return { layers, gait: { w, seconds: strides } };
}
