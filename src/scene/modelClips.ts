// Which animation clip a character model plays for a pose, and where in that clip it is at t.
// Pure, so it is tested and stays exact under scrubbing (docs/MODELS.md, "Clips").

import type { PoseAction } from '../data/types';

export type Action = PoseAction;

/** What to play when a model has no clip for an action, in order of preference. */
const FALLBACK: Record<Action, Action[]> = {
  idle: [],
  walk: ['idle'],
  run: ['walk', 'idle'],
  fly: ['idle'], // never a walk: no legs going in the air
  'fly-fire': ['fight', 'idle'], // an eagle's `fight` is a blow struck in the air as it is
  talk: ['idle'],
  hide: ['idle'],
  fight: ['idle'],
  sit: ['idle'],
  play: ['sit', 'idle'],
  sleep: ['idle'], // held still and laid down by the diorama (sleep.ts)
  lie: ['idle'], // as sleep
  hang: ['idle'],
  ride: ['sit', 'idle'], // a rider whose clips haven't come, or who has none, sits
};
/** `ride-walk` is no pose: it is the share of a ride that goes with the beast's walk (`rideLayers`). */
export type ClipName = Action | 'ride-walk';

/** The clip a model plays for `action`: its own, a fallback, or none (the placeholder's motion stays). */
export function clipFor(action: ClipName, clips: ReadonlySet<string>): ClipName | undefined {
  const next: ClipName[] = action === 'ride-walk' ? ['ride', ...FALLBACK.ride] : FALLBACK[action];
  return [action, ...next].find((c) => clips.has(c));
}

/** Actions that get a figure down, and the clips that show it. */
const LOW: Partial<Record<Action, ClipName[]>> = { hide: ['hide'], sit: ['sit'], play: ['play', 'sit'], ride: ['ride', 'sit'] };

/**
 * Whether the diorama has to lower the figure itself: it hides, sits or plays, and no clip of
 * its own gets it down. `clips` is undefined for the placeholder.
 */
export function lowered(action: Action, clips?: ReadonlySet<string>): boolean {
  const low: readonly string[] | undefined = LOW[action];
  if (!low) return false;
  const clip = clips && clipFor(action, clips);
  return !clip || !low.includes(clip);
}

/**
 * Where in a looping clip a figure is at event time t: a function of t alone (the event's
 * seconds, `t * eventSeconds`, wrapped to the clip), never of how long the page has been
 * running. So a deep link or a scrub lands on the same frame every time.
 */
export function clipTime(t: number, eventSeconds: number, clipDuration: number): number {
  return wrapClip(t * eventSeconds, clipDuration);
}

/**
 * The pace each gait's clip is made for, in figure heights per second (a person of 1.75 m walks
 * about 1.4 m/s and runs about 3.5 m/s). A figure moving faster than this plays its cycle faster,
 * so its feet keep up with the ground (`strideSeconds` in timeline.ts).
 */
export const GAIT_PACE: Partial<Record<Action, number>> = { walk: 0.8, run: 2.0 };

/** One clip to blend in: an action, how far into its own cycle (seconds, before wrapping), its weight. */
export interface ClipLayer {
  action: ClipName;
  seconds: number;
  w: number;
  /** For an action done once (`Keyframe.once`): how far through its clip it is, 0 to 1, instead of `seconds`. */
  through?: number;
}

/** Where in a clip of `duration` seconds a layer is: done once it ends on the last frame, else it loops. */
export function layerTime(layer: Pick<ClipLayer, 'seconds' | 'through'>, duration: number): number {
  return layer.through === undefined ? wrapClip(layer.seconds, duration) : layer.through * duration;
}

const GAITS: ReadonlySet<Action> = new Set(['walk', 'run']);

/**
 * What a model plays at t: the action's clip, cross-faded from the previous one just after a
 * change (`actionMix`); walk and run cycles advance with the ground covered (`strideSeconds`),
 * an action done `once` with the way from its keyframe to the next, everything else with the
 * event's seconds. `height` is the figure's height in diorama units.
 * The heaviest layer comes first. Pure: the same t always gives the same layers.
 */
export function clipLayers(
  mix: { action: Action; previous?: Action; w: number; through?: number; previousThrough?: number }, eventSeconds: number, t: number, strides: number,
): ClipLayer[] {
  // One laid out holds still; a sleeper's own clip breathes with the event's clock.
  const seconds = (a: Action) => (a === 'lie' ? 0 : GAITS.has(a) ? strides : t * eventSeconds);
  const layer = (action: Action, w: number, through?: number): ClipLayer => ({ action, seconds: seconds(action), w, ...through !== undefined ? { through } : {} });
  const layers: ClipLayer[] = [layer(mix.action, mix.w, mix.through)];
  if (mix.previous && mix.w < 1) layers.push(layer(mix.previous, 1 - mix.w, mix.previousThrough));
  return layers.sort((a, b) => b.w - a.w);
}

/** How far a beast is walking at t (0 to 1), and how far into its walk cycle (seconds). */
export interface Gait {
  w: number;
  seconds: number;
}

/**
 * A rider's layers, their `ride` shared between the halt and the walk as far as the beast under
 * them is walking: `ride-walk` runs on the beast's own cycle, so the rider rises with its back.
 */
export function rideLayers(layers: ClipLayer[], gait: Gait): ClipLayer[] {
  return layers.flatMap((l): ClipLayer[] => {
    if (l.action !== 'ride' || !(gait.w > 0)) return [l];
    const walking: ClipLayer = { action: 'ride-walk', seconds: gait.seconds, w: l.w * gait.w };
    return gait.w >= 1 ? [walking] : [{ ...l, w: l.w * (1 - gait.w) }, walking];
  });
}

/** Where in a looping clip of `duration` seconds a cycle `seconds` in falls. */
export function wrapClip(seconds: number, duration: number): number {
  if (!(duration > 0)) return 0;
  return ((seconds % duration) + duration) % duration;
}
