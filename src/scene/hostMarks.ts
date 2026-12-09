// How a host is drawn on the map (docs/DESIGN.md §4.10, "How a host is drawn"; #141). `hostAt` says
// where a host is; this says what it looks like there: how big, what trails behind it, what shape the
// mark takes, and how a change of weight or mark eases in. Pure, like the framing and the light: a
// function of `t` and the zoom, so a scrub or a deep link draws exactly the same host. The only thing
// `ambient` may do is shake a swarm. The stage (worldStage.ts) only copies the triangles into a mesh.
//
// A mark is a mark, never a count: its weight is how much of the country it fills (1–5), so it is drawn
// as a size, bounded in pixels so a light host is never lost on a map of the whole of Middle-earth and a
// heavy one never swamps a valley.

import type { LinePoint } from '../data/geometry';
import type { Host, HostMark } from '../data/types';
import { hostAt, type PlaceXZ } from './hosts';

/** How much of a mark's change of weight or mark is spread over, in `t` (about two and a half seconds of a 210 s telling). */
export const EASE = 0.012;
/** How much of its road a column keeps behind it at most, in `t`: a host that has halted closes up on its head. */
export const TAIL_WINDOW = 0.04;

/**
 * A mark's radius on the screen, in pixels, for a weight at a view that holds `pxPerUnit` pixels to the
 * unit of ground: 0.18 of a unit a weight point, which is the ground it fills, kept between a floor
 * and a ceiling that both rise with the weight, so a heavier host is never drawn smaller than a
 * lighter one whatever the zoom, and a host is never a speck or a blanket.
 */
export function markRadiusPx(weight: number, pxPerUnit: number): number {
  const ground = 0.18 * weight * pxPerUnit;
  return Math.min(10 + 6 * weight, Math.max(3 + 2 * weight, ground));
}

/** How long a mark's tail is, in radii: the marks that leave a way behind them. */
export function trailLength(mark: HostMark, radius: number): number {
  switch (mark) {
    case 'column': return 2.6 * radius;
    case 'trickle': return 3.6 * radius;
    case 'fleet': return 3 * radius;
    default: return 0;
  }
}

/**
 * How wide a tail is drawn at the fraction `s` of the way back along it (0 at the head), for a mark of `radius`
 * where a screen pixel is `px`, all in the same unit. The shapes below draw with it, and a host's name keeps
 * off exactly as much (mapView.ts, `orderSpots`).
 */
export function trailWidth(mark: HostMark, radius: number, px: number, s: number): number {
  switch (mark) {
    case 'column': return radius * (1.15 - 0.85 * s); // thicker towards the head, thin at the tail
    case 'trickle': return Math.max(2.2 * px, 0.1 * radius); // the same few pixels however heavy
    case 'fleet': return Math.max(1.6 * px, 0.22 * radius) * (1 - 0.8 * s);
    default: return 0;
  }
}

/** What a host looks like at `t`: where it is, how heavy, and which marks to draw (two while one turns into another). */
export interface HostLook {
  x: number;
  z: number;
  heading: number;
  on: boolean;
  fade: number;
  /** Whether its name may be shown (`hostAt`). */
  named: boolean;
  /** The weight, eased across a change. */
  weight: number;
  /** Marks to draw, with how much of each: one, or two cross-fading, summing to 1. */
  marks: { mark: HostMark; opacity: number }[];
}

const smooth = (u: number) => u * u * (3 - 2 * u);

/**
 * `hostAt`, with the step at a keyframe that changes the weight or the mark eased out over `EASE`:
 * the weight slides from the old value to the new, and a new mark fades in as the old one fades out.
 * A host that has just arrived does not ease (it comes as it is). `hostAt` itself stays a step, as it
 * is documented and tested to be.
 */
export function hostLook(host: Host, t: number, placeXZ: PlaceXZ): HostLook {
  const now = hostAt(host, t, placeXZ);
  const plain: HostLook = { x: now.x, z: now.z, heading: now.heading, on: now.on, fade: now.fade, named: now.named, weight: now.weight, marks: now.on ? [{ mark: now.mark, opacity: 1 }] : [] };
  if (!now.on) return plain;
  // The latest keyframe of the last moments that changed something about a host that was already there.
  for (let k = host.keyframes.length - 1; k >= 0; k--) {
    const kf = host.keyframes[k];
    if (kf.t > t) continue;
    if (t - kf.t >= EASE) break; // every earlier keyframe is older still
    if (kf.mark === undefined && kf.weight === undefined) continue;
    const before = hostAt(host, kf.t - 1e-6, placeXZ);
    if (!before.on || (before.mark === now.mark && before.weight === now.weight)) continue;
    const s = smooth((t - kf.t) / EASE);
    const marks = before.mark === now.mark
      ? [{ mark: now.mark, opacity: 1 }]
      : [{ mark: before.mark, opacity: 1 - s }, { mark: now.mark, opacity: s }];
    return { ...plain, weight: before.weight + (now.weight - before.weight) * s, marks };
  }
  return plain;
}

/**
 * The way a host has come, head first and no longer than `len`: back along the road it has walked
 * through every corner, but no further than `TAIL_WINDOW` ago, so a host that halts closes up on its
 * head, and never past the keyframe it arrived at (a host that was gone and has come back drags nothing
 * from where it was). A host that is thinning keeps a tail in proportion to what is left of it.
 */
export function hostTrail(host: Host, t: number, placeXZ: PlaceXZ, len: number): LinePoint[] {
  const now = hostAt(host, t, placeXZ);
  if (!now.on || len <= 0) return [];
  const ks = host.keyframes;
  let i = 0;
  while (i + 1 < ks.length && ks[i + 1].t <= t) i++;
  // Where it arrived: the first keyframe, or the one after a `fade` (the stretch out of a fade is no travel).
  let a = i;
  while (a > 0 && ks[a - 1].action !== 'fade') a--;
  const tBack = Math.max(t - TAIL_WINDOW, ks[a].t);
  const pts: LinePoint[] = [[now.x, now.z]];
  for (let k = i; k >= a; k--) {
    if (ks[k].t <= tBack) break;
    const p = hostAt(host, ks[k].t, placeXZ);
    pts.push([p.x, p.z]);
  }
  const back = hostAt(host, tBack, placeXZ);
  pts.push([back.x, back.z]);

  const keep = len * now.fade;
  const out: LinePoint[] = [pts[0]];
  let used = 0;
  for (let n = 1; n < pts.length; n++) {
    const prev = out[out.length - 1];
    const d = Math.hypot(pts[n][0] - prev[0], pts[n][1] - prev[1]);
    if (d < 1e-9) continue;
    if (used + d >= keep) {
      const f = (keep - used) / d;
      if (f > 0) out.push([prev[0] + (pts[n][0] - prev[0]) * f, prev[1] + (pts[n][1] - prev[1]) * f]);
      return out;
    }
    out.push(pts[n]);
    used += d;
  }
  return out;
}

/** Where a mark is, and what it needs to be drawn at the view it is drawn in. All lengths are the map's units. */
export interface MarkPlacement {
  x: number;
  z: number;
  /** Radians, the way it faces: atan2(dx, dz), as `hostAt`'s. */
  heading: number;
  weight: number;
  /** The mark's radius on the ground (`markRadiusPx` over the zoom). */
  radius: number;
  /** One screen pixel, on the ground: what a thread or a speck must not be thinner than. */
  px: number;
  /** The way behind it, head first (`hostTrail`). */
  trail: readonly LinePoint[];
  /** Fixed for a host: where a swarm's specks lie. */
  seed: number;
  ambient: number;
  /** How far above the ground it floats (a flight); its shadow stays on the ground. */
  lift: number;
  ground: (x: number, z: number) => number;
}

/**
 * Triangles, three vertices each: position (x, y, z) and a shade 0–1 the host's colour is multiplied by.
 * The first `haloVertices` of them are the mark's halo, a pale rim laid under it so a dark host still
 * reads on dark land: the stage draws those in the halo colour, not the host's.
 */
export interface MarkMesh {
  positions: number[];
  shades: number[];
  haloVertices: number;
}

/** A number in [0, 1) from a seed and an index, the same every time. */
function hash(seed: number, i: number): number {
  const s = Math.sin(seed * 127.1 + i * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Collects triangles at heights taken from the ground under each vertex, into the halo or the mark. */
class Canvas {
  halo: { positions: number[]; shades: number[] } = { positions: [], shades: [] };
  fill: { positions: number[]; shades: number[] } = { positions: [], shades: [] };
  /** Where triangles go now. */
  into = this.fill;
  constructor(private ground: (x: number, z: number) => number, private lift = 0) {}
  vertex(x: number, z: number, shade: number, y?: number) {
    this.into.positions.push(x, y ?? this.ground(x, z) + this.lift + 0.02, z);
    this.into.shades.push(shade);
  }
  tri(a: readonly [number, number], b: readonly [number, number], c: readonly [number, number], shade: number) {
    this.vertex(a[0], a[1], shade); this.vertex(b[0], b[1], shade); this.vertex(c[0], c[1], shade);
  }
  /** A convex polygon as a fan. */
  poly(pts: readonly (readonly [number, number])[], shade: number) {
    for (let i = 1; i + 1 < pts.length; i++) this.tri([pts[0][0], pts[0][1]], [pts[i][0], pts[i][1]], [pts[i + 1][0], pts[i + 1][1]], shade);
  }
  /** A small convex polygon lying level, at the height of the ground at `under`. */
  level(pts: readonly (readonly [number, number])[], shade: number, under: readonly [number, number]) {
    const y = this.ground(under[0], under[1]) + this.lift + 0.02;
    for (let i = 1; i + 1 < pts.length; i++) for (const [x, z] of [pts[0], pts[i], pts[i + 1]]) this.vertex(x, z, shade, y);
  }
}

type V = readonly [number, number];
/** A frame at a point: `f` ahead, `s` to the side, in map units. */
const frame = (x: number, z: number, heading: number) => {
  const fx = Math.sin(heading), fz = Math.cos(heading);
  return (f: number, s: number): V => [x + fx * f + fz * s, z + fz * f - fx * s];
};

/** A band along a path, `width(s)` wide at the fraction `s` of the way along it (0 at the head). */
function band(c: Canvas, path: readonly LinePoint[], width: (s: number) => number, shade: number) {
  if (path.length < 2) return;
  const lens = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
  const total = lens.reduce((a, b) => a + b, 0) || 1;
  const edges: [V, V][] = [];
  let done = 0;
  path.forEach((p, i) => {
    const a = path[Math.max(i - 1, 0)], b = path[Math.min(i + 1, path.length - 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], d = Math.hypot(dx, dz) || 1;
    const half = width(done / total) / 2;
    edges.push([[p[0] + (dz / d) * half, p[1] - (dx / d) * half], [p[0] - (dz / d) * half, p[1] + (dx / d) * half]]);
    done += lens[i] ?? 0;
  });
  for (let i = 0; i + 1 < edges.length; i++) {
    c.tri(edges[i][0], edges[i][1], edges[i + 1][1], shade);
    c.tri(edges[i][0], edges[i + 1][1], edges[i + 1][0], shade);
  }
}

/**
 * Every shape is drawn by a function of `grow`, how far to push its edges outward: the halo is the
 * shape again with `grow` of a few pixels, and the mark is it with none.
 */
type Shape = (c: Canvas, grow: number) => void;

/** A wide mark's head: an arrowhead facing the way it goes. */
function head(c: Canvas, p: MarkPlacement, size: number, grow: number, shade: number) {
  const at = frame(p.x, p.z, p.heading);
  c.poly([at(size * 0.95 + grow * 1.4, 0), at(-size * 0.2 - grow, size * 0.8 + grow), at(size * 0.1, 0), at(-size * 0.2 - grow, -size * 0.8 - grow)], shade);
}

const column = (p: MarkPlacement): Shape => (c, grow) => {
  const r = p.radius;
  // It thickens as it comes on.
  band(c, p.trail, (s) => trailWidth('column', r, p.px, s) + 2 * grow, 0.8);
  head(c, p, r, grow, 1);
};

const mass = (p: MarkPlacement): Shape => (c, grow) => {
  const r = p.radius;
  // A low faceted block, its corners nudged so it sits on the land like a made thing and not a coin.
  const n = 8;
  const rim = (k: number): V[] => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + 0.2, d = (r * (0.88 + 0.24 * hash(p.seed, i))) + k;
    return [p.x + Math.cos(a) * d, p.z + Math.sin(a) * d] as V;
  });
  const edge = rim(0);
  const floor = Math.max(p.ground(p.x, p.z), ...edge.map((q) => p.ground(q[0], q[1])));
  const top = floor + Math.max(0.45 * r, 3 * p.px);
  if (grow > 0) {
    // The halo is the footprint, a little wider, laid at the top so it shows round the block as well as under it.
    const wide = rim(grow);
    for (let i = 1; i + 1 < n; i++) for (const q of [wide[0], wide[i], wide[i + 1]]) c.vertex(q[0], q[1], 1, top - 0.01);
    return;
  }
  for (let i = 0; i < n; i++) {
    const a = edge[i], b = edge[(i + 1) % n];
    const ya = p.ground(a[0], a[1]), yb = p.ground(b[0], b[1]);
    c.vertex(a[0], a[1], 0.55, ya); c.vertex(b[0], b[1], 0.55, yb); c.vertex(b[0], b[1], 0.62, top);
    c.vertex(a[0], a[1], 0.55, ya); c.vertex(b[0], b[1], 0.62, top); c.vertex(a[0], a[1], 0.62, top);
  }
  for (let i = 1; i + 1 < n; i++) for (const q of [edge[0], edge[i], edge[i + 1]]) c.vertex(q[0], q[1], i % 2 ? 1 : 0.94, top);
};

/**
 * A dot of radius `r`: eight sides, flat at the top. Never a square on its corner, which is what a scene's
 * diamond is, and a hollow one read as a speck of the swarm and a speck as a scene (#237).
 */
const dot = (x: number, z: number, r: number): V[] => Array.from({ length: 8 }, (_, i) => {
  const a = ((i + 0.5) * Math.PI) / 4;
  return [x + Math.cos(a) * r, z + Math.sin(a) * r] as V;
});
/** A dot's radius for a half-width: wide enough that a dot weighs on the eye as the square it replaced. */
const DOT = 0.9;

/** How far past a mark's radius a swarm's specks are scattered, and how far past it they reach as drawn. */
const SCATTER = 1.35;
export const SWARM_REACH = SCATTER + 0.16 + 0.07;

const swarm = (p: MarkPlacement): Shape => (c, grow) => {
  const r = p.radius, count = 6 + 3 * p.weight;
  const speck = Math.max(0.16 * r, 1.7 * p.px) + grow;
  for (let i = 0; i < count; i++) {
    // Evenly over a disc a little wider than the mark, nowhere in particular: no front, no order.
    const a = hash(p.seed, i * 2) * Math.PI * 2, d = SCATTER * r * Math.sqrt(hash(p.seed, i * 2 + 1));
    const wob = 0.07 * r;
    const x = p.x + Math.cos(a) * d + Math.sin(p.ambient * 1.3 + i * 1.7) * wob;
    const z = p.z + Math.sin(a) * d + Math.cos(p.ambient * 1.1 + i * 2.3) * wob;
    // Every speck at the height of the swarm's own place: each at its own ground's, a mountainside strings them
    // out up the screen on a map read from above (#225). Nothing hides them, as marks are drawn over the land.
    c.level(dot(x, z, DOT * speck), 0.75 + 0.25 * hash(p.seed, i + 40), [p.x, p.z]);
  }
};

const trickle = (p: MarkPlacement): Shape => (c, grow) => {
  // A thread, with a small bead at its head.
  band(c, p.trail, (s) => trailWidth('trickle', p.radius, p.px, s) + 2 * grow, 0.85);
  const bead = Math.max(0.32 * p.radius, 2.4 * p.px) + grow;
  c.poly(dot(p.x, p.z, DOT * bead), 1);
};

const fleet = (p: MarkPlacement): Shape => (c, grow) => {
  const r = p.radius, at = frame(p.x, p.z, p.heading);
  const L = Math.max(0.5 * r, 3.5 * p.px) + grow * 2, W = L * 0.42;
  const hull = (f: number, s: number) => {
    const o = (df: number, ds: number): V => at(f + df * L, s + ds * W);
    c.poly([o(0.65, 0), o(0.1, 1), o(-0.55, 0.8), o(-0.55, -0.8), o(0.1, -1)], 1);
    if (grow === 0) c.poly([o(0.1, 0.35), o(-0.45, 0.25), o(-0.45, -0.25), o(0.1, -0.35)], 0.7);
  };
  band(c, p.trail, (s) => trailWidth('fleet', r, p.px, s) + 2 * grow, 0.55);
  // 2 to 6 hulls in an arrowhead, the lead one in front.
  const ships = 1 + p.weight;
  hull(0, 0);
  for (let i = 1; i < ships; i++) hull(-0.7 * r * Math.ceil(i / 2), (i % 2 ? 1 : -1) * 0.55 * r * Math.ceil(i / 2));
};

/** The birds above the ground; their shadow is laid on it by `buildMark`. */
const flight = (p: MarkPlacement, shadow?: Canvas): Shape => (c, grow) => {
  const r = p.radius, at = frame(p.x, p.z, p.heading);
  const birds = 2 + p.weight;
  const span = Math.max(r, 8 * p.px);
  for (let i = 0; i < birds; i++) {
    // A loose V: the lead bird ahead, the rest alternately to either side and behind.
    const rank = Math.ceil(i / 2), side = i === 0 ? 0 : i % 2 ? 1 : -1;
    const f = -0.8 * span * rank, s = side * 0.9 * span * rank;
    const bird = (cv: Canvas, shade: number, g: number) => {
      const o = (df: number, ds: number): V => at(f + df * span * 0.5 + (df > 0 ? g : -g), s + ds * span * 0.5 + (ds > 0 ? g : ds < 0 ? -g : 0));
      // Wings swept back from the body: a chevron.
      cv.poly([o(0.5, 0), o(-0.7, 1.1), o(-0.3, 0.2), o(-0.3, -0.2), o(-0.7, -1.1)], shade);
    };
    if (grow === 0 && shadow) bird(shadow, 0.15, 0);
    bird(c, 1, grow);
  }
};

/** A halo this many pixels wide round every mark. */
const HALO_PX = 1.8;

/**
 * The triangles of one mark at one place, at the view it is drawn in. A flight is two things: the birds,
 * above the ground by `lift`, and their shadow on it at the place they really are, which is what
 * tells the eye where they are over.
 */
export function buildMark(mark: HostMark, p: MarkPlacement): MarkMesh {
  const c = new Canvas(p.ground, p.lift);
  const shadow = mark === 'flight' ? new Canvas(p.ground, 0) : undefined;
  const shape: Shape = { column, mass, swarm, trickle, fleet, flight: (q: MarkPlacement) => flight(q, shadow) }[mark](p);
  c.into = c.halo;
  shape(c, HALO_PX * p.px);
  c.into = c.fill;
  shape(c, 0);
  // The shadow is laid down between the halo and the birds, so the birds are drawn over it.
  const under = shadow ? shadow.fill : { positions: [], shades: [] };
  return {
    positions: [...c.halo.positions, ...under.positions, ...c.fill.positions],
    shades: [...c.halo.shades, ...under.shades, ...c.fill.shades],
    haloVertices: c.halo.shades.length,
  };
}
