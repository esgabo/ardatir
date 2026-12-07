// How the world view looks at a map: where it frames, which names it shows, how big a pin is.
// Pure, so a test can hold the policy without a renderer (the stage that uses it is worldStage.ts).
// Units are the map's (ten miles); a width is the side of the square of ground the view holds.

import type { MapGeography, MapId, Place, PlacePoint } from '../data/types';
import { framingWidth, MAP_ELEVATION, MAP_HALF_HEIGHT, MAP_HEADROOM, mapZoomFor, type Framing } from './framing';
import { MAP_PALETTE, PALETTES } from './mapPalette';
import { boundsOf } from './mapTerrain';

/** A place's entry on the map being drawn: a place can be on several (the Blue Mountains), or on none. */
export function mapPoint(place: Pick<Place, 'map'>, map: MapId): PlacePoint | undefined {
  return place.map?.find((m) => m.on === map);
}

/** A region (round, or long along a course) is named whatever the zoom; a single place only once the view has come in. */
export const isRegion = (p: PlacePoint): boolean => p.radius !== undefined || !!p.line;

/** A viewport at least this much wider than tall has its card in a corner of the map; narrower ones carry a bar, not a card. */
const WIDE = 1.2;
/** How much room a wide view leaves round the map, so the top of it is clear for the card: a fifth of the screen and a little. */
const CARD_ROOM = 1.3;

/**
 * The whole map: on a square wide enough for the longer side (the camera holds both ways). On a
 * wide screen the view takes in a little more than the map and looks north of its middle, so the map
 * sits low and the card the page puts at the top left lies over empty sea, not over the Blue
 * Mountains. A phone's card is a bar the map already clears, so it is not shrunk for room it has.
 */
export function wholeMapFraming(geo: MapGeography, aspect = 1.6): Framing {
  const b = boundsOf(geo, 0);
  const z = (b.z0 + b.z1) / 2, base = Math.max(b.x1 - b.x0, b.z1 - b.z0) + 2;
  const x = (b.x0 + b.x1) / 2;
  if (aspect < WIDE) return { x, z, width: base };
  const width = base * CARD_ROOM;
  // North to south, the ground the view holds (framing.ts: what fits is `width·sin + headroom`, and a ground span draws `span·sin` of it).
  const span = width + MAP_HEADROOM / Math.sin((MAP_ELEVATION * Math.PI) / 180);
  // Slide the view north until only a sliver is left under the map (its cut earth edge draws below its southern coast).
  return { x, z: z - ((span - (b.z1 - b.z0)) / 2 - 0.03 * span), width };
}

/** How far down the card's foot reaches on a desktop view (its top is 68 px down) and on a phone, where it is a shorter bar. */
const CARD_FOOT = { desktop: 268, phone: 150 };
/** A view this wide or less is a phone's: the card is a bar and the sidebar a drawer. */
const PHONE = 720;

/**
 * The view for what a year tells: the box of its roads and scenes with a margin for their names,
 * and above it as much clear ground as the card takes of the screen, so no marker lies under it
 * (the whole map, framed on its middle, put the Shire there with the sidebar open). The markers sit
 * in the lower part of the view; what is held beyond them is the land and sea round the road.
 */
export function scopeFraming(b: { x0: number; x1: number; z0: number; z1: number }, view: { w: number; h: number }, cardFoot?: number): Framing {
  const margin = 6;
  const W = b.x1 - b.x0 + 2 * margin, D = b.z1 - b.z0 + 2 * margin;
  // The share of the screen the card takes, top down: the markers need the rest to themselves.
  // `cardFoot` is the card as measured (its key has a row to a road); without one, the size of a card with a few.
  const taken = Math.min(0.6, (cardFoot && cardFoot > 0 ? cardFoot : view.w > PHONE ? CARD_FOOT.desktop : CARD_FOOT.phone) / view.h);
  const width = Math.max(W, D / (1 - taken), POINT_WIDTH);
  // The ground the view holds north to south at that zoom (framing.ts): the zoom is the smaller of two, so it is worked back.
  const span = ((2 * MAP_HALF_HEIGHT) / mapZoomFor(width, view.w / view.h) - MAP_HEADROOM) / Math.sin((MAP_ELEVATION * Math.PI) / 180);
  // Centre the box in the part below the card: the view's centre lies north of the box's by half the card's share.
  return { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 - (taken * span) / 2, width };
}

/**
 * A shot slid south when the view would show the dark above the map's northern edge while the map runs on
 * below: on a tall screen the shot's width is what fits, and the ground held north of it runs off the slab. It
 * slides until that edge is at the top of the screen, but never so far that the dark shows under the southern
 * edge instead, nor that the ground at `keep.z` (the northernmost thing the shot is about) rises above
 * `keep.top` pixels, where the card is.
 */
export function slideOntoMap(shot: Framing, view: { w: number; h: number }, slab: { z0: number; z1: number }, keep: { z: number; top: number }): Framing {
  const zoom = mapZoomFor(framingWidth(shot, view.w / view.h), view.w / view.h);
  const pxPerUnit = ((zoom * view.h) / (2 * MAP_HALF_HEIGHT)) * Math.sin((MAP_ELEVATION * Math.PI) / 180); // north to south
  const half = view.h / 2 / pxPerUnit;
  const dark = slab.z0 - (shot.z - half);
  const below = slab.z1 - (shot.z + half);
  const spare = keep.z - shot.z + (view.h / 2 - keep.top) / pxPerUnit;
  const by = Math.min(dark, below, spare);
  return by > 0 ? { ...shot, z: shot.z + by } : shot;
}

/** About three hundred and sixty miles of country round a place standing on its own: enough to see which road it is on and who its neighbours are. */
const POINT_WIDTH = 36;
/** A region is framed with a margin round it, so its edge is not at the screen's. */
const REGION_MARGIN = 1.25;

/** The view that frames a place: a point close in, a region whole, a long place along its course. */
export function focusFraming(p: PlacePoint): Framing {
  if (p.line?.length) {
    const xs = p.line.map((q) => q[0]), zs = p.line.map((q) => q[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, width: Math.max(POINT_WIDTH, Math.max(x1 - x0, z1 - z0) * REGION_MARGIN + (p.width ?? 0)) };
  }
  if (p.radius !== undefined) return { x: p.x, z: p.z, width: Math.max(POINT_WIDTH, 2 * p.radius * REGION_MARGIN) };
  return { x: p.x, z: p.z, width: POINT_WIDTH };
}

/**
 * Single places are named when the view holds less ground than this across (map units): about the
 * width of Eriador and Rhovanion together. Wider than that, a hundred names are a wall of text
 * and the regions say where we are.
 */
export const PLACE_NAMES_BELOW = 90;

export const namesShown = (visibleAcross: number): boolean => visibleAcross < PLACE_NAMES_BELOW;

/**
 * A region is named while the view still takes in a good part of it. Close in, with the whole view
 * inside it, its name only sits next to whatever the view is about (BELERIAND beside the diamond of
 * Gondolin, so the city seems to be called that) and tells nobody where they are. `reach` is half
 * its length: a round region's radius, a long one's half its course.
 */
export const REGION_NAME_FRACTION = 0.75;
export const regionNamed = (reach: number, visibleAcross: number): boolean => visibleAcross >= reach * REGION_NAME_FRACTION;

/**
 * How big a pin is drawn at this camera zoom, as a multiple of its size at zoom 1. A pin of fixed
 * size would be a speck over the whole map and a tower over one valley: it grows as the view
 * pulls back, though not as fast as the view does, so it still reads as standing on the ground.
 */
export function pinScale(zoom: number): number {
  return Math.min(3, Math.max(0.4, 0.9 * Math.pow(Math.max(zoom, 1e-6), -0.6)));
}

/** Where a name's centre may be on the screen, in pixels. */
export interface Spot { x: number; y: number }
/** A name competing for room on the screen: where its centre is (pixels) and how big it draws. */
export interface NameBox {
  id: string; x: number; y: number; w: number; h: number; priority: number;
  /** Other places it may stand, tried in order when its own is taken (a host's name round its mark). */
  elsewhere?: readonly Spot[];
  /** Never left out: with every place taken it stands at its own (the name of the place the view was framed on). */
  always?: boolean;
}

/**
 * Which names fit, and where. The most important goes first and keeps its place; a name that would overlap
 * one already kept tries its other spots, and is left out when they are all taken, until the view comes in far
 * enough to give it room, so the map never turns into a pile of letters but every name is there for whoever
 * zooms. Equal priorities keep the order they were given, so the same view always shows the same names.
 */
export function placeNames(boxes: readonly NameBox[], pad = 4): Map<string, Spot> {
  const kept: NameBox[] = [];
  const placed = new Map<string, Spot>();
  const order = boxes.map((b, i) => ({ b, i })).sort((a, c) => c.b.priority - a.b.priority || a.i - c.i);
  for (const { b } of order) {
    const spot = [{ x: b.x, y: b.y }, ...(b.elsewhere ?? [])].find((s) =>
      !kept.some((k) => Math.abs(k.x - s.x) < (k.w + b.w) / 2 + pad && Math.abs(k.y - s.y) < (k.h + b.h) / 2 + pad))
      ?? (b.always ? { x: b.x, y: b.y } : undefined);
    if (!spot) continue;
    kept.push({ ...b, ...spot });
    placed.set(b.id, spot);
  }
  return placed;
}

/**
 * Where a host's name may stand, in screen pixels: below its mark, else above, else to either side, else off a
 * corner, else a line further out. `at` is the mark's ground, `radius` its size, `width` the name's, and `lift` how
 * far above its ground a flight is drawn. Every spot clears the mark itself.
 */
export function tagSpots(at: Spot, radius: number, width: number, lift: number): Spot[] {
  const below = at.y + radius + 12, above = at.y - radius - 12 - lift;
  const right = at.x + radius + width / 2 + 3, left = at.x - radius - width / 2 - 3;
  const middle = at.y - lift / 2;
  return [
    { x: at.x, y: below }, { x: at.x, y: above }, { x: right, y: middle }, { x: left, y: middle },
    { x: at.x + width / 2, y: below }, { x: at.x - width / 2, y: below },
    { x: at.x + width / 2, y: above }, { x: at.x - width / 2, y: above },
    ...[0, width / 2, -width / 2].flatMap((dx) => [{ x: at.x + dx, y: below + TAG_LINE }, { x: at.x + dx, y: above - TAG_LINE }]),
  ];
}
/** A line of a host's name and the room under it, in pixels. */
const TAG_LINE = 22;

/** A box on the screen, top-left and size in pixels (a caption, a card, the transport). */
export interface ScreenRect {
  x: number; y: number; w: number; h: number;
  /** The diamonds under it are hidden too, not only the names: it is see-through and they would read through it. */
  marks?: boolean;
}

/**
 * What of the page lies over the map, in the map's own pixels, from boxes measured on the page: the whole band
 * from the top of the screen to the foot of the title bar (its buttons float over the map, so a diamond there
 * is hidden as well); everything from the top of whatever stands at the foot down (the transport, the small print);
 * and the card and the caption as they are. A box with no size is not on screen.
 */
export function coverOf(view: ScreenRect, page: { bar?: ScreenRect; foot: readonly ScreenRect[]; over: readonly ScreenRect[] }): ScreenRect[] {
  const shown = (r: ScreenRect) => r.w > 0 && r.h > 0;
  const out: ScreenRect[] = [];
  if (page.bar && shown(page.bar)) out.push({ x: 0, y: 0, w: view.w, h: page.bar.y + page.bar.h - view.y, marks: true });
  const foot = page.foot.filter(shown);
  if (foot.length) {
    const top = Math.min(...foot.map((r) => r.y)) - view.y;
    out.push({ x: 0, y: top, w: view.w, h: view.h - top });
  }
  for (const r of page.over.filter(shown)) out.push({ x: r.x - view.x, y: r.y - view.y, w: r.w, h: r.h });
  return out;
}

/** Does the line from `a` to `b` enter the box `w` by `h` centred at `c`? (Clipping it to the box, side by side.) */
function crosses(a: Spot, b: Spot, c: Spot, w: number, h: number): boolean {
  let from = 0, to = 1;
  const sides = [[a.x - b.x, a.x - c.x + w / 2], [b.x - a.x, c.x + w / 2 - a.x], [a.y - b.y, a.y - c.y + h / 2], [b.y - a.y, c.y + h / 2 - a.y]];
  for (const [p, q] of sides) {
    if (p === 0) { if (q < 0) return false; continue; }
    if (p < 0) from = Math.max(from, q / p); else to = Math.min(to, q / p);
    if (from > to) return false;
  }
  return true;
}

/**
 * The places a name may stand, those no road runs through first and the order otherwise kept: a name stands off
 * the roads where it can, and on one only where it has nowhere else. Roads are lines of points on the screen.
 */
export function offRoads(size: { w: number; h: number }, spots: readonly Spot[], roads: readonly (readonly Spot[])[]): Spot[] {
  const crossed = (s: Spot) => roads.some((line) => line.some((p, i) => i > 0 && crosses(line[i - 1], p, s, size.w, size.h)));
  return [...spots.filter((s) => !crossed(s)), ...spots.filter(crossed)];
}

/**
 * Further places for a long place's name: every `step` pixels along its course as it falls on the screen, those
 * within `reach` of the name's own point, nearest first. A name there still lies on what it names, which one
 * moved aside would not.
 */
export function alongCourse(course: readonly Spot[], from: Spot, step = 12, reach = 240): Spot[] {
  const spots: Spot[] = [];
  course.forEach((b, i) => {
    if (i === 0) return;
    const a = course[i - 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
    for (let k = 0; k <= n; k++) spots.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  });
  const away = (s: Spot) => Math.hypot(s.x - from.x, s.y - from.y);
  return spots.filter((s) => away(s) <= reach).sort((p, q) => away(p) - away(q));
}

/** Does a name, drawn centred at its box, touch any of these rects? A name behind a caption reads through it, so it waits. */
export function behindAny(b: NameBox, rects: readonly ScreenRect[]): boolean {
  return rects.some((r) => b.x + b.w / 2 > r.x && b.x - b.w / 2 < r.x + r.w && b.y + b.h / 2 > r.y && b.y - b.h / 2 < r.y + r.h);
}

/** A host's mark on the screen, as a circle. */
export interface Disc { x: number; y: number; r: number }

/**
 * A host's name spots in the order to try them. A name reads as naming the mark it is nearest to, so first come the
 * spots nearer their own mark than any other's; among those, the ones that also keep off the `places`' names, in the
 * order given. After them, for a crowded field, the spots that are by another mark as well: the one hiding least of
 * the other marks first, then the closest to home. One of those that also strays from its own mark is left out: no name is better than
 * a name on the wrong mark.
 */
export function orderSpots(spots: readonly Spot[], size: { w: number; h: number }, own: Disc, others: readonly Disc[], places: readonly ScreenRect[]): Spot[] {
  const gap = (s: Spot, d: Disc) => Math.hypot(Math.max(Math.abs(s.x - d.x) - size.w / 2, 0), Math.max(Math.abs(s.y - d.y) - size.h / 2, 0)) - d.r;
  // How much of another mark the name would lie on, the mark taken as the square round it.
  const hidden = (s: Spot, d: Disc) =>
    Math.max(0, Math.min(s.x + size.w / 2, d.x + d.r) - Math.max(s.x - size.w / 2, d.x - d.r))
    * Math.max(0, Math.min(s.y + size.h / 2, d.y + d.r) - Math.max(s.y - size.h / 2, d.y - d.r));
  return spots.flatMap((s, i) => {
    const home = gap(s, own);
    if (others.every((d) => gap(s, d) > home)) return [{ s, rank: behindAny({ id: '', priority: 0, ...size, ...s }, places) ? 1 : 0, area: 0, then: i }];
    return home > STRAY_PX ? [] : [{ s, rank: 2, area: others.reduce((sum, d) => sum + hidden(s, d), 0), then: home }];
  }).sort((a, b) => a.rank - b.rank || a.area - b.area || a.then - b.then).map((x) => x.s);
}
/** How far from its mark a name may stand when it is by another mark too. */
const STRAY_PX = 14;

/** Where a name draws and how much room it takes: it is kept only when all of it is on the screen. */
export function onScreen(b: NameBox, view: { w: number; h: number }): boolean {
  return b.x - b.w / 2 >= 0 && b.x + b.w / 2 <= view.w && b.y - b.h / 2 >= 0 && b.y + b.h / 2 <= view.h;
}

/**
 * The outline of a long place, as a closed loop of `[x, z]` a half-width from its course, rounded
 * at both ends: what a ring is to a round place. The name stands on the course, inside the loop,
 * so the outline never runs through it. Corners are mitred (the offset is lengthened to keep the
 * half-width on both legs, never past twice it).
 */
export function courseOutline(line: readonly (readonly [number, number])[], half: number): [number, number][] {
  if (line.length < 2) return [];
  // The left-hand unit normal of each leg, and the unit direction.
  const legs = line.slice(1).map((q, i) => {
    const dx = q[0] - line[i][0], dz = q[1] - line[i][1], len = Math.hypot(dx, dz) || 1;
    return { dx: dx / len, dz: dz / len, nx: -dz / len, nz: dx / len };
  });
  const side = (sign: 1 | -1): [number, number][] => line.map((p, i) => {
    const a = legs[Math.max(i - 1, 0)], b = legs[Math.min(i, legs.length - 1)];
    let nx = a.nx + b.nx, nz = a.nz + b.nz;
    const len = Math.hypot(nx, nz) || 1;
    nx /= len; nz /= len;
    const k = Math.min(half / Math.max(nx * b.nx + nz * b.nz, 0.5), 2 * half);
    return [p[0] + sign * nx * k, p[1] + sign * nz * k];
  });
  const cap = (p: readonly [number, number], d: { dx: number; dz: number; nx: number; nz: number }, sign: 1 | -1): [number, number][] => {
    const out: [number, number][] = [];
    // From the left normal, round through the direction, to the right normal (or the reverse at the start).
    for (let i = 1; i < 8; i++) {
      const phi = (Math.PI * i) / 8;
      out.push([p[0] + half * (Math.cos(phi) * d.nx * sign + Math.sin(phi) * d.dx * sign), p[1] + half * (Math.cos(phi) * d.nz * sign + Math.sin(phi) * d.dz * sign)]);
    }
    return out;
  };
  const first = legs[0], last = legs[legs.length - 1];
  return [
    ...side(1),
    ...cap(line[line.length - 1], last, 1),
    ...side(-1).reverse(),
    ...cap(line[0], first, -1),
  ];
}

/**
 * One colour per road of the year (a journey's ribbon on the map and its chip on the card), from the
 * palette in use (mapPalette.ts). Further roads than colours start the list again.
 */
export const ROAD_COLOURS = PALETTES[MAP_PALETTE].roads;
export const roadColour = (i: number): string => ROAD_COLOURS[i % ROAD_COLOURS.length];

/** A key longer than this many rows pushes the map off the screen (T.A. 3019 has seventeen): it folds to one line. */
const KEY_ROWS = 6;
export const keyFolds = (roads: number): boolean => roads > KEY_ROWS;

/** How wide a river is drawn, in screen pixels, from the length of its course: the Great River widest, none ever a hair or a band. */
export function riverPx(length: number, pxPerUnit: number): number {
  const units = 0.18 + 0.32 * Math.min(1, length / 100);
  return Math.min(3 + 4 * Math.min(1, length / 100), Math.max(1.2 + Math.min(1, length / 100), units * pxPerUnit));
}

/**
 * Where marks that lie too close to read as two should be drawn instead, as an offset in pixels from where each is.
 * Marks nearer than `least` are parted along the line between them, each giving way half of what is missing, until
 * none are (or two dozen rounds have passed); marks lying on one another part one each way along a fixed direction.
 * Pure and in the order given, so the same view always lays them the same: Erebor and Dale, a hundred and forty
 * miles apart on a map eight pixels to the unit, are eleven pixels apart and one covers the other.
 */
export function spreadMarks(points: readonly { x: number; y: number }[], least: number): { dx: number; dy: number }[] {
  const off = points.map(() => ({ dx: 0, dy: 0 }));
  for (let round = 0; round < 24; round++) {
    let moved = false;
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const ax = points[i].x + off[i].dx, ay = points[i].y + off[i].dy, bx = points[j].x + off[j].dx, by = points[j].y + off[j].dy;
        let dx = bx - ax, dy = by - ay;
        const d = Math.hypot(dx, dy);
        if (d >= least - 1e-6) continue;
        // On one another: a fixed way apart, turned a little for each pair so a crowd fans out instead of lining up.
        if (d < 1e-6) { const a = (i * 7 + j * 3) * 0.9; dx = Math.cos(a); dy = Math.sin(a); } else { dx /= d; dy /= d; }
        const push = (least - d) / 2;
        off[i].dx -= dx * push; off[i].dy -= dy * push;
        off[j].dx += dx * push; off[j].dy += dy * push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return off;
}
