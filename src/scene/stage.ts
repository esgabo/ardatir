import type * as THREE from 'three';
import type { Framing } from './framing';
import type { Cue } from '../sound/cues';
import type { Layers } from '../sound/scape';

/** What the side panel shows for a selected thing at the current moment. */
export interface SelectionInfo {
  title: string;
  subtitle?: string;
  body: string;
  thought?: string;
}

/**
 * A zoom level's renderable world. Everything visible must be a function of the
 * event time `t` (0 → 1) so the scrubber can jump anywhere; `ambient` is free-running
 * seconds for idle motion only (shimmer, drift, bobbing).
 */
export interface Stage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  /** Point the orbit controls circle around. */
  target: THREE.Vector3;
  /**
   * Resolves when everything the stage fetches in the background has loaded or failed (ready.ts):
   * from then on the scene is whole. A stage that fetches nothing is ready at once.
   */
  ready?: Promise<void>;
  /**
   * The same loads file by file, by the `src` the event's `payload` gives each, so the loading card
   * can draw how much has arrived (loading.ts `trackFiles`). Each settles whether it worked or not.
   */
  loads?: ReadonlyMap<string, Promise<void>>;
  /**
   * Put on every look a later moment will need that this one doesn't show (a figure unseen), so
   * its shaders are compiled with the rest (warmUp.ts); returns what takes them off again. A stage
   * with none has no `rehearse`.
   */
  rehearse?(): () => void;
  /**
   * `eventSeconds`: the event clock's length (the recording's, when there is one), for motion keyed to
   * seconds. `secondsAt`: where the clock puts a moment, for what is timed in seconds around one (a
   * lightning strike), where a recording's passages run faster or slower than its average.
   */
  update(t: number, ambient: number, eventSeconds?: number, secondsAt?: (t: number) => number): void;
  resize(width: number, height: number): void;
  /** Return a selectable id under the ray, if any. */
  pick?(ray: THREE.Raycaster): string | null;
  select?(id: string | null): void;
  info?(id: string, t: number): SelectionInfo | null;
  /** Where a selected thing stands now (world space), so the camera can keep it framed; null when it is offstage. */
  focus?(id: string): THREE.Vector3 | null;
  /**
   * The shot the author staged for this moment (scene/framing.ts), or undefined when the event
   * stages none and the view is left alone. The app glides onto it; the stage never moves its
   * own camera, so what the visitor has panned and zoomed survives.
   */
  framing?(t: number): Framing | undefined;
  /**
   * The camera zoom that holds a square of ground `width` across on a viewport of this aspect,
   * for a stage whose camera is not the dioramas' isometric one (the world view's is north-up and
   * steeper: framing.ts `mapZoomFor`). Without it the app uses the diorama's.
   */
  zoomFor?(width: number, aspect: number): number;
  /**
   * What is heard between two moments of the animation (DESIGN §9.5): the ambience bed, which is a
   * function of the place and the hour, and the one-shots that fall in between — footsteps off the
   * gait, and whatever the staging placed at a `t`. A level with no sound of its own has no
   * `sound` at all, which is how the cosmos stays silent.
   */
  sound?(from: number, to: number, eventSeconds: number): { layers: Layers; cues: Cue[] };
  /** Full-screen flash strength 0 → 1 (e.g. the moment of Eä). */
  flash?(t: number): number;
  dispose(): void;
}
