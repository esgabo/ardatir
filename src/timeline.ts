import type { Beast, Keyframe, LocalizedText, PoseAction, Track } from './data/types';

export interface Pose {
  x: number;
  z: number;
  /**
   * How high above the ground the figure stands here (Keyframe.y): 0 on the ground itself. In
   * the air (`flight`) it is not the height above the ground under it: `poseHeight` says where
   * the figure is.
   */
  y: number;
  /**
   * Set while flying, or carried by a flier: the two ends of the move and how far along it is
   * (0 → 1). The figure goes straight from one to the other, whatever the ground does below.
   */
  flight?: { ax: number; ay: number; az: number; bx: number; by: number; bz: number; u: number };
  /** Flying, or riding a flier: set for the whole of it, hovering too, so nothing of theirs
   * touches the ground or a door. */
  aloft?: boolean;
  /** On a beast's back: `y` is above the ground under the beast, and the beast casts the shadow. */
  mounted?: boolean;
  /** Heading in radians, facing the direction of travel. */
  heading: number;
  action: PoseAction;
  /** Latest thought at or before this moment. */
  thought?: LocalizedText;
  moving: boolean;
}

/** Half the diorama tile (size 14) plus a margin: a figure beyond this is offstage and not drawn. */
export const TILE_LIMIT = 7.2;

export function onTile(pose: { x: number; z: number }): boolean {
  return Math.abs(pose.x) <= TILE_LIMIT && Math.abs(pose.z) <= TILE_LIMIT;
}

/** Does a figure go anywhere, across the ground or up and down, between these two keyframes? */
const goes = (a: Keyframe, b: Keyframe) => Math.hypot(b.x - a.x, b.z - a.z) > 1e-3 || Math.abs((b.y ?? 0) - (a.y ?? 0)) > 1e-3;

/**
 * Is keyframe i part of a ride: seated keyframes one after another, with the figure going
 * somewhere between two of them? One on a bench stays where it is; a rider is taken along.
 */
function riding(ks: readonly Keyframe[], i: number): boolean {
  if (ks[i].action !== 'sit') return false;
  let lo = i, hi = i;
  while (lo > 0 && ks[lo - 1].action === 'sit') lo--;
  while (hi < ks.length - 1 && ks[hi + 1].action === 'sit') hi++;
  for (let k = lo; k < hi; k++) if (goes(ks[k], ks[k + 1])) return true;
  return false;
}

/** In the air under their own wings: flying, breathing fire or not. */
export const inFlight = (action: PoseAction) => action === 'fly' || action === 'fly-fire';

/**
 * Does keyframe i breathe fire in the air (#440)? A `fight` key up off the ground, come to from a
 * flight: the key before it is `fly`, or is itself such a key. Anything else in between (the `idle`
 * of a thrush on its stone, a key on the ground) and the figure has landed.
 */
export function flownFight(ks: readonly Keyframe[], i: number): boolean {
  let k = i;
  while (k >= 0 && ks[k].action === 'fight' && (ks[k].y ?? 0) > 0) k--;
  return k >= 0 && k < i && ks[k].action === 'fly';
}

/**
 * How far a flier is tipped at t, in degrees (`Keyframe.bank`, `Keyframe.pitch`): a straight line
 * from each keyframe to the next, level where one says nothing. Pure.
 */
export function attitudeAt(track: Track, t: number): { bank: number; pitch: number } {
  const ks = track.keyframes;
  if (!ks.length) return { bank: 0, pitch: 0 };
  let i = 0;
  while (i < ks.length - 1 && ks[i + 1].t <= t) i++;
  const a = ks[i], b = ks[Math.min(i + 1, ks.length - 1)];
  const u = b.t > a.t ? Math.min(Math.max((t - a.t) / (b.t - a.t), 0), 1) : 0;
  const eased = (from = 0, to = 0) => from + (to - from) * u;
  return { bank: eased(a.bank, b.bank), pitch: eased(a.pitch, b.pitch) };
}

/** Sample a character's track at normalised time t (0 → 1). Pure, so the scrubber can jump anywhere. */
/** The model of `becomes` in force at `t`; undefined where the track's usual one is. */
export function modelAt(track: Track, t: number): string | undefined {
  let model: string | undefined;
  for (const entry of track.becomes ?? []) {
    if (entry.t > t) break;
    model = entry.model;
  }
  return model;
}

/**
 * Does the figure get onto a beast between these two keyframes? Nobody climbs: they stay as they
 * are until the first `mounted` keyframe, and from that instant are on its back, facing its way.
 */
const mounts = (a: Keyframe | undefined, b: Keyframe | undefined) => !a?.mounted && !!b?.mounted;

/**
 * Does the figure catch hold of something between these two keyframes (`hang`)? As with mounting,
 * nobody glides there: they stay as they are until the `hang` keyframe, and from that instant hang.
 */
const grabs = (a: Keyframe | undefined, b: Keyframe | undefined) => a?.action !== 'hang' && b?.action === 'hang';

/** Is there no way between these two keyframes, only the instant of the second one? */
const cuts = (a: Keyframe | undefined, b: Keyframe | undefined) => mounts(a, b) || grabs(a, b);

export function samplePose(track: Track, t: number): Pose {
  const ks = track.keyframes;
  if (ks.length === 0) return { x: 0, z: 0, y: 0, heading: 0, action: 'idle', moving: false };

  let i = 0;
  while (i < ks.length - 1 && ks[i + 1].t <= t) i++;
  const a = ks[i];
  const next = ks[Math.min(i + 1, ks.length - 1)];
  const b = cuts(a, next) ? a : next;

  const span = b.t - a.t;
  const u = span > 0 ? Math.min(Math.max((t - a.t) / span, 0), 1) : 0;
  const x = a.x + (b.x - a.x) * u;
  const z = a.z + (b.z - a.z) * u;
  const ay = a.y ?? 0, by = b.y ?? 0;
  const y = ay + (by - ay) * u;
  const dx = b.x - a.x, dz = b.z - a.z;
  // A move flies if the keyframe it is going to says so. Nobody walks seated, laid out or hanging,
  // so one who sits, lies (a body borne to its tomb) or hangs at both ends is carried. Either
  // leaves the ground, and can go straight up.
  const mounted = !!a.mounted;
  // A `fight` come to through the air is flown there too, breathing.
  const breathes = b !== a && flownFight(ks, i + 1);
  // A rider on a beast that flies takes the beast's line (the build says which moves: `flown`).
  const flies = b !== a && (b.action === 'fly' || breathes || (mounted && !!b.mounted && !!b.flown));
  const carried = b !== a && (a.action === 'sit' || a.action === 'ride' || a.action === 'lie' || a.action === 'hang') && b.action === a.action && !mounted;
  const moving = span > 0 && u < 1 && (Math.hypot(dx, dz) > 1e-3 || ((flies || carried) && Math.abs(by - ay) > 1e-3));

  let thought: LocalizedText | undefined;
  for (let k = 0; k <= i; k++) if (ks[k].thought) thought = ks[k].thought;

  const gait = mounted ? a.action! : breathes ? 'fly-fire' : flies ? 'fly' : carried ? a.action! : a.action === 'hide' && b.action === 'hide' ? 'hide' : b.action === 'run' ? 'run' : 'walk';

  const action = moving ? gait : flownFight(ks, i) ? 'fly-fire' : (a.action ?? 'idle');

  return {
    x, z, y,
    heading: Math.atan2(dx, dz),
    action,
    // (One spread for both: the build samples this millions of times.)
    ...mounted ? { aloft: true, mounted } : inFlight(action) || action === 'hang' || action === 'ride' || (action === 'sit' && riding(ks, i)) || (action === 'lie' && moving) ? { aloft: true } : {},
    thought,
    moving,
    ...moving && (flies || carried) ? { flight: { ax: a.x, ay, az: a.z, bx: b.x, by, bz: b.z, u } } : {},
  };
}

/**
 * The height of a figure's feet, given the height of the ground under any (x, z): the ground
 * under it plus its `y`, or in the air a straight line between the two ends of the move, so a
 * flier does not dip and rise with the country below, and a rider goes with it.
 */
export function poseHeight(pose: Pose, ground: (x: number, z: number) => number): number {
  const f = pose.flight;
  if (!f) return ground(pose.x, pose.z) + pose.y;
  const from = ground(f.ax, f.az) + f.ay, to = ground(f.bx, f.bz) + f.by;
  return from + (to - from) * f.u;
}

// ---- Getting down from a flier (#252) ----

/** How near, across the ground, a rider and the flier carrying it are staged. */
const SAME_SPOT = 0.25;
const near = (p: { x: number; z: number }, q: { x: number; z: number }) => Math.hypot(p.x - q.x, p.z - q.z) <= SAME_SPOT;

/** The flier under a rider on the ride that ends at its keyframe `seat`, if a flier carried it. */
function carrierOf(rider: Track, tracks: readonly Track[], seat: number): Track | undefined {
  const ks = rider.keyframes;
  for (let k = seat - 1; k >= 0 && ks[k].action === 'sit'; k--) {
    if (!goes(ks[k], ks[k + 1])) continue;
    const t = (ks[k].t + ks[k + 1].t) / 2;
    const me = samplePose(rider, t);
    const under = tracks.find((other) => {
      if (other === rider) return false;
      const p = samplePose(other, t);
      return inFlight(p.action) && near(p, me);
    });
    if (under) return under;
  }
  return undefined;
}

export interface AloftDismount {
  rider: string;
  carrier: string;
  /** The keyframe the rider is getting down to. */
  keyframe: number;
}

/**
 * Riders who get down while the flier that carried them is not down under them, and so would walk
 * or sink through the air. A rider's own `y` can't say it (a back is above the ground too), so the
 * flier is asked. A check on the staging, run by the build.
 */
export function aloftDismounts(tracks: readonly Track[]): AloftDismount[] {
  const found: AloftDismount[] = [];
  for (const rider of tracks) {
    const ks = rider.keyframes;
    for (let k = 0; k < ks.length - 1; k++) {
      const from = ks[k], to = ks[k + 1];
      // A way down: it goes somewhere from above the ground, neither flying nor still riding.
      if (!goes(from, to) || !((from.y ?? 0) > 0) || to.action === 'fly' || to.action === 'hang' || flownFight(ks, k + 1) || ((from.action === 'sit' || from.action === 'lie') && to.action === from.action)) continue;
      // The seat they got up from: this keyframe, or an earlier one if they have only stood since.
      let seat = k;
      while (seat > 0 && ks[seat].action !== 'sit' && !goes(ks[seat - 1], ks[seat])) seat--;
      if (ks[seat].action !== 'sit') continue;
      const carrier = carrierOf(rider, tracks, seat);
      if (!carrier) continue;
      const p = samplePose(carrier, from.t);
      if (near(p, from) && !(inFlight(p.action) && p.y > 0)) continue;
      found.push({ rider: rider.characterId, carrier: carrier.characterId, keyframe: k + 1 });
    }
  }
  return found;
}

// ---- Motion between poses (docs/MODELS.md, "Playback"): all pure functions of t ----

type Action = Pose['action'];

/** Seconds of event time a figure takes to blend from one action into the next. */
export const FADE_SECONDS = 0.25;
/** Seconds of event time a figure takes to turn toward a new direction of travel. */
export const TURN_SECONDS = 0.35;

const smooth = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

/** The keyframe a moment falls after (the segment it is in), as `samplePose` finds it. */
function segmentAt(track: Track, t: number): number {
  const ks = track.keyframes;
  let i = 0;
  while (i < ks.length - 1 && ks[i + 1].t <= t) i++;
  return i;
}

/** Does the segment from keyframe k to k + 1 move the figure? */
function moves(track: Track, k: number): boolean {
  const a = track.keyframes[k], b = track.keyframes[k + 1];
  return !!b && b.t > a.t && !cuts(a, b) && Math.hypot(b.x - a.x, b.z - a.z) > 1e-3;
}

export interface ActionMix {
  /** The action at t (as `samplePose` says). */
  action: Action;
  /** The action before it, still fading out, when t is just past a change. */
  previous?: Action;
  /** Weight of `action` (0 → 1); `previous` has `1 - w`. */
  w: number;
  /** How far through `action` is (0 → 1), where its keyframe says `once`. */
  through?: number;
  /** The same for `previous`: done, and held on its last frame as it fades. */
  previousThrough?: number;
}

/**
 * Which action a figure is in at t, blended with the one before it for `fade` seconds after a
 * change. Found from the keyframes alone, so scrubbing back into a change shows the same blend.
 */
export function actionMix(track: Track, t: number, eventSeconds: number, fade = FADE_SECONDS): ActionMix {
  const action = samplePose(track, t).action;
  const ks = track.keyframes;
  if (ks.length < 2 || !(fade > 0) || !(eventSeconds > 0)) return { action, w: 1 };
  const i = segmentAt(track, t);
  const start = ks[i].t;
  // Done once: the clip fits the way to the next keyframe, whatever the clock makes of it.
  const now = { action, ...ks[i].once && ks[i + 1] && t >= start ? { through: (t - start) / (ks[i + 1].t - start) } : {} };
  if (start <= 0 || t < start) return { ...now, w: 1 };
  if (cuts(ks[i - 1], ks[i])) return { action, w: 1 }; // on its back at once, or holding on
  const previous = samplePose(track, start - 1e-9).action;
  const u = ((t - start) * eventSeconds) / fade;
  if (previous === action || u >= 1) return { ...now, w: 1 };
  return { ...now, previous, w: smooth(u), ...ks[i - 1]?.once ? { previousThrough: 1 } : {} };
}

/** The signed shortest turn from angle a to angle b, in (-π, π]. */
function turnBetween(a: number, b: number): number {
  const d = (((b - a) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
  return d === -Math.PI ? Math.PI : d;
}

/**
 * Which way a figure faces at t: along its latest move, turning smoothly (the short way round,
 * over `turn` seconds) each time it sets off in a new direction, and keeping that heading while
 * it stands, unless a keyframe says where to `look` (a seated figure facing the fire). It starts
 * on its first keyframe's `look`, and without one faces +Z (0) until it first moves or looks. A function of t alone, unlike remembering the
 * last frame's heading, so a deep link or a scrub back faces the same way.
 *
 * One laid out (`lie`) has its head toward the `look` of its keyframe, and is never turned round
 * to get there: facing away from the look (or turned at most a quarter to do so) it tips back
 * onto it; facing toward it, it turns to the look and falls forward, `ahead`
 * (src/scene/sleep.ts rolls it onto its back on the way down). Carried, it keeps the way it lay.
 * One hanging on (`hang`) keeps the way it looked too: whoever holds on need not face the way
 * they are borne.
 */
export function facingAt(track: Track, t: number, eventSeconds: number, turn = TURN_SECONDS): { heading: number; ahead: boolean } {
  const ks = track.keyframes;
  let from = 0, to = 0, since = -Infinity, ahead = false;
  const at = (time: number) => {
    const u = turn > 0 && eventSeconds > 0 ? ((time - since) * eventSeconds) / turn : 1;
    return from + turnBetween(from, to) * smooth(u);
  };
  const turnTo = (h: number, time: number) => {
    if (Math.abs(turnBetween(to, h)) < 1e-6) return; // same direction: no new turn
    from = at(time);
    to = h;
    since = time;
  };
  // The first keyframe's `look` is how a figure starts, not somewhere it turns to from +Z: it holds
  // from before t = 0, which is what is seen before play is pressed (#463).
  const first = ks[0];
  if (first?.look && Math.hypot(first.look.x - first.x, first.look.z - first.z) > 1e-3) {
    const toward = Math.atan2(first.look.x - first.x, first.look.z - first.z);
    from = to = first.action === 'lie' ? toward + Math.PI : toward; // only `lie` has its head toward the look
  }
  for (let k = 0; k < ks.length && ks[k].t <= t; k++) {
    const { action, look, x, z, t: now } = ks[k];
    const lying = action === 'lie' || action === 'sleep';
    const was = lying && k > 0 ? samplePose(track, now - 1e-9).action : undefined;
    const down = was === 'lie' || was === 'sleep';
    if (lying && !down) ahead = false;
    // A keyframe that says where to look turns the figure there from that moment, standing or
    // not; a move from the same keyframe then takes the heading back.
    if (k > 0 && look && Math.hypot(look.x - x, look.z - z) > 1e-3) {
      const toward = Math.atan2(look.x - x, look.z - z);
      if (cuts(ks[k - 1], ks[k])) { from = to = toward; since = -Infinity; } // up, facing the beast's way, or the carrier's
      else if (action !== 'lie') turnTo(toward, now);
      else {
        if (!down) ahead = Math.abs(turnBetween(at(now), toward)) < Math.PI / 2 - 1e-6;
        turnTo(ahead ? toward : toward + Math.PI, now);
      }
    }
    const carried = (action === 'lie' || action === 'hang') && ks[k + 1]?.action === action;
    if (k < ks.length - 1 && moves(track, k) && !carried) turnTo(Math.atan2(ks[k + 1].x - x, ks[k + 1].z - z), now);
  }
  return { heading: at(t), ahead };
}

/** The heading alone (`facingAt`). */
export function headingAt(track: Track, t: number, eventSeconds: number, turn = TURN_SECONDS): number {
  return facingAt(track, t, eventSeconds, turn).heading;
}

/**
 * How far a walk or run cycle has got at t, in seconds of the clip at its own pace: time spent
 * standing counts as it is, time on the move counts faster or slower as the figure covers ground
 * faster or slower than `pace(action)` (units per second for that gait), so feet keep up with
 * the ground. The rate is kept within `limits`, so a dash across the tile in a moment doesn't
 * turn the legs into a blur. Sums over the keyframes before t: pure, and continuous at every keyframe.
 */
export function strideSeconds(
  track: Track, t: number, eventSeconds: number, pace: (action: Action) => number, limits: [number, number] = [0.5, 2.5],
): number {
  const ks = track.keyframes;
  if (!ks.length) return t * eventSeconds;
  let s = Math.min(t, ks[0].t) * eventSeconds;
  for (let k = 0; k < ks.length - 1 && ks[k].t < t; k++) {
    const a = ks[k], b = ks[k + 1];
    const secs = (Math.min(t, b.t) - a.t) * eventSeconds;
    if (!moves(track, k)) { s += secs; continue; }
    const action = samplePose(track, (a.t + b.t) / 2).action;
    const speed = Math.hypot(b.x - a.x, b.z - a.z) / ((b.t - a.t) * eventSeconds);
    const p = pace(action);
    const rate = p > 0 ? Math.min(Math.max(speed / p, limits[0]), limits[1]) : 1;
    s += secs * rate;
  }
  if (t > ks[ks.length - 1].t) s += (t - ks[ks.length - 1].t) * eventSeconds;
  return s;
}

// ---- Unseen: the Ring (#251) ----

/** Seconds of event time a figure takes to fade out of sight, or back. */
export const UNSEEN_SECONDS = 0.4;
/** How far into that fade the gold glint at the hand is brightest: while there is still a hand to see. */
const GLINT_PEAK = 0.3;

/** The fade under way at t: from what, towards what (0 seen, 1 unseen), and how far through (0 → 1). */
function unseenFade(track: Track, t: number, eventSeconds: number): { from: number; to: number; u: number } {
  let from = 0, to = 0, since = -Infinity;
  const through = (time: number) => (eventSeconds > 0 ? ((time - since) * eventSeconds) / UNSEEN_SECONDS : 1);
  const at = (time: number) => from + (to - from) * smooth(through(time));
  for (const k of track.keyframes) {
    if (k.t > t) break;
    if (k.unseen === undefined || Number(k.unseen) === to) continue;
    from = k.t <= 0 ? Number(k.unseen) : at(k.t); // unseen from the start: nothing to fade from
    to = Number(k.unseen);
    since = k.t;
  }
  return { from, to, u: Math.min(1, Math.max(0, through(t))) };
}

/**
 * How unseen a figure is at t: 0 seen, 1 unseen, eased after each change a keyframe's `unseen`
 * makes (it holds until another says otherwise). From the keyframes alone, so a scrub or a deep
 * link finds the same.
 */
export function unseenAt(track: Track, t: number, eventSeconds: number): number {
  const { from, to, u } = unseenFade(track, t, eventSeconds);
  return from + (to - from) * smooth(u);
}

/** How bright the glint at the hand is at t (0 → 1): only while the figure is going unseen. */
export function glintAt(track: Track, t: number, eventSeconds: number): number {
  const { from, to, u } = unseenFade(track, t, eventSeconds);
  if (to !== 1 || from === 1) return 0;
  return u < GLINT_PEAK ? smooth(u / GLINT_PEAK) : 1 - smooth((u - GLINT_PEAK) / (1 - GLINT_PEAK));
}

// ---- Crowding: two figures in the same spot (#81) ----

/**
 * How wide a figure is on the ground, as the contact shadow and the eye read it.
 *
 * `FIGURE_HEIGHT` lives in scene/figure.ts, which pulls in three.js; this file is pure and is
 * also read by the content build, so the number is repeated here rather than imported.
 */
const GROUND_RADIUS = 0.82 * 0.3;

/** The same for a figure lying down, across its body. */
const LYING_RADIUS = 0.82 * 0.15;

/**
 * A pony is longer than it is wide: a strip, like a figure lying down. Half its width, and half
 * its length from the middle (to the nose and the tail), at `Beast.scale` 1, in tile units.
 */
const BEAST_RADIUS = 0.17;
const BEAST_HALF = 0.28;

type Strip = { pose: { x: number; z: number }; ax: number; az: number };

/** The distance from (x, z) to the strip `s` (a point, if it has no length). */
function toStrip(x: number, z: number, s: Strip): number {
  const dx = x - s.pose.x, dz = z - s.pose.z;
  const long = s.ax * s.ax + s.az * s.az;
  const u = long > 0 ? Math.min(1, Math.max(-1, (dx * s.ax + dz * s.az) / long)) : 0;
  return Math.hypot(dx - u * s.ax, dz - u * s.az);
}

/** The distance between two figures' strips: from the ends of each to the other, 0 where they cross. */
function between(p: Strip, q: Strip): number {
  const side = (s: Strip, x: number, z: number) => Math.sign(s.ax * (z - s.pose.z) - s.az * (x - s.pose.x));
  const ends = (s: Strip) => [-1, 1].map((k) => [s.pose.x + k * s.ax, s.pose.z + k * s.az] as const);
  const [a, b] = ends(p), [c, d] = ends(q);
  if (side(p, ...c) * side(p, ...d) < 0 && side(q, ...a) * side(q, ...b) < 0) return 0;
  return Math.min(toStrip(...a, q), toStrip(...b, q), toStrip(...c, p), toStrip(...d, p));
}

export interface Crowding {
  a: string;
  b: string;
  /** The moment they are deepest inside each other. */
  t: number;
  /** How far apart they are there, and how far apart they would have to be not to overlap. */
  gap: number;
  needs: number;
  /** Both standing still at that moment: the case the eye catches, rather than a brush in passing. */
  still: boolean;
  /** The share of the event they overlap for, 0 → 1. */
  share: number;
}

/**
 * Where two characters stand inside each other.
 *
 * Nothing pushes figures apart at render time, and nothing should: a figure's position has to
 * stay a pure function of `t` alone for scrubbing and deep links to land in the same place, and
 * who stands in front of whom is a staged composition, not a simulation. So this is a check on
 * the staging, run by the build, and the author moves the keyframe.
 *
 * Figures off the tile are ignored: they are not drawn, and staging parks them all together
 * offstage on purpose.
 *
 * Each pair is reported once, at its deepest moment, and `still` speaks for that moment alone: a
 * deeper brush on the move hides a shallower overlap standing. `stillOnly` looks at the moments
 * when both stand, so that one is found; `crowded` below asks both.
 *
 * `ground` is the height of the ground under (x, z), which a flier's level is read against
 * (`poseHeight`). The build has no kit's ground and takes it for level; the kit tests pass it.
 *
 * A rider `sit`ting on another figure's own spot, above it, is carried by it and does not crowd it, if that figure walks or sits
 * (a barrel afloat); over one who stands, talks, lies or sleeps he is in him, and it is found.
 *
 * `beasts` are looked at too, under their ids. A rider on one is not (the beast stands for them),
 * and nobody crowds their own mount, getting on included.
 */
export function crowding(
  tracks: readonly Track[],
  scaleOf: (characterId: string) => number = () => 1,
  steps = 200,
  stillOnly = false,
  ground: (x: number, z: number) => number = () => 0,
  beasts: readonly Beast[] = [],
): Crowding[] {
  const found = overlaps(tracks, scaleOf, steps, ground, beasts);
  return stillOnly ? found.standing : found.deepest;
}

/** Both of `crowding`'s answers from one pass over the moments: sampling them is the dear part. */
function overlaps(
  tracks: readonly Track[],
  scaleOf: (characterId: string) => number = () => 1,
  steps = 200,
  ground: (x: number, z: number) => number = () => 0,
  beasts: readonly Beast[] = [],
): { deepest: Crowding[]; standing: Crowding[] } {
  // Each pair's deepest moment, among all of them and among those when both stand, and for how many.
  const tally = () => ({ worst: new Map<string, Crowding>(), seen: new Map<string, number>() });
  const all = tally(), stood = tally();
  // What a figure takes of the ground: a disc where it stands, a strip as long as it where it lies.
  const room = (tr: Track, t: number) => {
    const pose = samplePose(tr, t);
    const scale = scaleOf(tr.characterId);
    if (pose.action !== 'sleep' && pose.action !== 'lie') return { pose, r: GROUND_RADIUS * scale, half: 0, ax: 0, az: 0 };
    const h = headingAt(tr, t, 1, 0);
    const r = LYING_RADIUS * scale, half = (0.82 * scale) / 2 - r;
    return { pose, r, half, ax: Math.sin(h) * half, az: Math.cos(h) * half };
  };
  const asTracks = beasts.map((b) => ({ characterId: b.id, keyframes: b.keyframes }));
  const beastRoom = (b: Beast, i: number, t: number) => {
    const pose = samplePose(asTracks[i], t);
    const h = headingAt(asTracks[i], t, 1, 0);
    const r = BEAST_RADIUS * (b.scale ?? 1), half = BEAST_HALF * (b.scale ?? 1);
    return { pose, r, half, ax: Math.sin(h) * half, az: Math.cos(h) * half };
  };
  // A rider on a carrier (Bilbo on a dwarf's barrel, docs/MODELS.md "Barrels"): `sit`, up on the carrier's own spot, higher
  // than it, and the carrier itself afloat (`walk` while it drifts, `sit` at rest). A figure seated over one who stands,
  // talks, lies or sleeps is in him, not on him.
  const astride = (r: { pose: Pose; height: number }, c: { pose: Pose; height: number }) =>
    r.pose.action === 'sit' && (c.pose.action === 'walk' || c.pose.action === 'sit') && r.height > c.height + 0.05 &&
    Math.hypot(r.pose.x - c.pose.x, r.pose.z - c.pose.z) <= 0.05;
  const mounts = new Set(beasts.flatMap((b) => (b.rider ? [`${b.id}|${b.rider}`, `${b.rider}|${b.id}`] : [])));
  const count = ({ worst, seen }: ReturnType<typeof tally>, key: string, a: string, b: string, t: number, gap: number, needs: number, still: boolean) => {
    seen.set(key, (seen.get(key) ?? 0) + 1);
    const prev = worst.get(key);
    if (!prev || gap < prev.gap) {
      worst.set(key, { a, b, t: +t.toFixed(3), gap: +gap.toFixed(3), needs: +needs.toFixed(3), still, share: 0 });
    }
  };
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    // Built field by field: a copy of an object per figure per moment is a third of the build.
    const at: (ReturnType<typeof room> & { id: string; height: number })[] = [];
    const stand = (id: string, { pose, r, half, ax, az }: ReturnType<typeof room>) => {
      if (!pose.mounted) at.push({ id, pose, r, half, ax, az, height: poseHeight(pose, ground) });
    };
    for (const tr of tracks) stand(tr.characterId, room(tr, t));
    beasts.forEach((b, i) => stand(b.id, beastRoom(b, i, t)));
    for (let i = 0; i < at.length; i++) {
      for (let j = i + 1; j < at.length; j++) {
        const p = at[i], q = at[j];
        if (!onTile(p.pose) || !onTile(q.pose)) continue;
        // Figures on different levels (one on a bench, one beside it) do not collide.
        if (Math.abs(p.height - q.height) > 0.4) continue;
        const apart = Math.hypot(p.pose.x - q.pose.x, p.pose.z - q.pose.z);
        const needs = p.r + q.r;
        // Strips are only measured for figures lying near enough to touch: this runs for every pair
        // at thousands of moments.
        if (apart - p.half - q.half >= needs) continue;
        const gap = p.half || q.half ? between(p, q) : apart;
        if (gap >= needs) continue;
        // (Asked only of two that touch: a string for every pair at every moment is dear.)
        const key = p.id < q.id ? `${p.id}|${q.id}` : `${q.id}|${p.id}`;
        if (mounts.has(key)) continue;
        if (astride(p, q) || astride(q, p)) continue;
        const still = !p.pose.moving && !q.pose.moving;
        count(all, key, p.id, q.id, t, gap, needs, still);
        if (still) count(stood, key, p.id, q.id, t, gap, needs, still);
      }
    }
  }
  const listed = ({ worst, seen }: ReturnType<typeof tally>) => {
    for (const [key, c] of worst) c.share = +((seen.get(key) ?? 0) / (steps + 1)).toFixed(3);
    return [...worst.values()].sort((x, y) => x.gap - y.gap);
  };
  return { deepest: listed(all), standing: listed(stood) };
}

/**
 * The overlaps worth a line, by the one rule the build and the scene tests share: every pair that
 * stands in each other at any moment, then every pair whose deepest overlap is on the move and goes
 * through the middle of one another (two figures brushing as they pass are not). A pair can be in
 * both; one that stands deeper than it ever walks through has the standing line alone.
 */
export function crowded(
  tracks: readonly Track[],
  scaleOf?: (characterId: string) => number,
  steps?: number,
  ground?: (x: number, z: number) => number,
  beasts?: readonly Beast[],
): Crowding[] {
  const { deepest, standing } = overlaps(tracks, scaleOf, steps, ground, beasts);
  return [...standing, ...deepest.filter((c) => !c.still && c.gap < c.needs * 0.5)];
}
