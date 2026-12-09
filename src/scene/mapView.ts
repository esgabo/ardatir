// How the world view looks at a map: where it frames, which names it shows, how big a pin is.
// Pure, so a test can hold the policy without a renderer (the stage that uses it is worldStage.ts).
// Units are the map's (ten miles); a width is the side of the square of ground the view holds.

import { distanceToLine, distanceToPolygon, insidePolygon, type LinePoint } from '../data/geometry';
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
 * The whole map. A phone is filled edge to edge across with it, taking in more only where the window is so
 * near square that the map would be cut top and bottom. On a wide screen the view takes a square wide enough
 * for the longer side, a little more than the map, and looks north of its middle, so the map sits low and the
 * card the page puts at the top left lies over empty sea, not over the Blue Mountains.
 */
export function wholeMapFraming(geo: MapGeography, aspect = 1.6): Framing {
  const b = boundsOf(geo, 0);
  const z = (b.z0 + b.z1) / 2, base = Math.max(b.x1 - b.x0, b.z1 - b.z0) + 2;
  const x = (b.x0 + b.x1) / 2;
  if (aspect < WIDE) {
    const slab = boundsOf(geo);
    return { x, z, width: Math.max(slab.x1 - slab.x0, aspect * ((slab.z1 - slab.z0) * Math.sin((MAP_ELEVATION * Math.PI) / 180) + MAP_HEADROOM)) };
  }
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
 * A shot slid so the dark a tall screen shows round the map is where it belongs. Where the map runs on below
 * while the dark shows above its northern edge (the shot's width is what fits, and the ground held north of it
 * runs off the slab), it slides south until that edge is at the top of the screen. Where the whole depth of the
 * map fits between the card and the foot, or is on the screen with dark both above and below, it is centred between the card's foot (`keep.card`) and
 * the small print (`keep.foot` pixels from the bottom): the slab reads as a made thing set down in a field, and
 * no land is invented to fill it. Either way, never so far that the ground at `keep.z` (the northernmost thing
 * the shot is about) rises above `keep.top` pixels, where the card is.
 */
export function slideOntoMap(shot: Framing, view: { w: number; h: number }, slab: { z0: number; z1: number }, keep: { z: number; top: number; card?: number; foot?: number }): Framing {
  const zoom = mapZoomFor(framingWidth(shot, view.w / view.h), view.w / view.h);
  const pxPerUnit = ((zoom * view.h) / (2 * MAP_HALF_HEIGHT)) * Math.sin((MAP_ELEVATION * Math.PI) / 180); // north to south
  const half = view.h / 2 / pxPerUnit;
  const dark = slab.z0 - (shot.z - half);
  const below = slab.z1 - (shot.z + half);
  const spare = keep.z - shot.z + (view.h / 2 - keep.top) / pxPerUnit;
  const fits = (slab.z1 - slab.z0) * pxPerUnit <= view.h - (keep.card ?? view.h) - (keep.foot ?? 0);
  if (dark > 0 && (below < 0 || fits)) {
    const middle = ((keep.card ?? 0) + view.h - (keep.foot ?? 0)) / 2;
    const to = (slab.z0 + slab.z1) / 2 - (middle - view.h / 2) / pxPerUnit;
    const by = Math.min(to - shot.z, spare);
    return by ? { ...shot, z: shot.z + by } : shot;
  }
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
 * How much of the story stands in a region: the scenes whose place lies within it (a round one by its radius, a
 * long one by its width about its course). When two regions want the same room the one with more is named: by
 * size alone the Blue Mountains outranked the Shire.
 */
export function regionWeight(region: PlacePoint, places: readonly Pick<Place, 'id' | 'map'>[], events: readonly { place?: string }[], map: MapId): number {
  const within = (p: PlacePoint | undefined) => !!p && (region.line
    ? distanceToLine(p.x, p.z, region.line) <= (region.width ?? 2) / 2
    : Math.hypot(p.x - region.x, p.z - region.z) <= (region.radius ?? 0));
  const inside = new Set(places.filter((p) => within(mapPoint(p, map))).map((p) => p.id));
  return events.filter((e) => e.place !== undefined && inside.has(e.place)).length;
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
  /** Never left out: with every place taken it stands where it covers least (the name of the place the view was framed on, and the diamonds, which have one place only). */
  always?: boolean;
}

/** The clear ground `placeNames` asks between two boxes, in pixels. */
const PAD = 4;

/**
 * Which names fit, and where. The most important goes first and keeps its place; a name that would overlap
 * one already kept tries its other spots, and is left out when they are all taken, until the view comes in far
 * enough to give it room, so the map never turns into a pile of letters but every name is there for whoever
 * zooms. Equal priorities keep the order they were given, so the same view always shows the same names.
 */
export function placeNames(boxes: readonly NameBox[], pad = PAD): Map<string, Spot> {
  const kept: NameBox[] = [];
  const placed = new Map<string, Spot>();
  const order = boxes.map((b, i) => ({ b, i })).sort((a, c) => c.b.priority - a.b.priority || a.i - c.i);
  for (const { b } of order) {
    /** How much of what is already placed a name at `s` would lie on. */
    const covered = (s: Spot) => kept.reduce((sum, k) =>
      sum + Math.max(0, (k.w + b.w) / 2 + pad - Math.abs(k.x - s.x)) * Math.max(0, (k.h + b.h) / 2 + pad - Math.abs(k.y - s.y)), 0);
    const spots = [{ x: b.x, y: b.y }, ...(b.elsewhere ?? [])];
    const spot = spots.find((s) => covered(s) === 0)
      ?? (b.always ? spots.reduce((best, s) => (covered(s) < covered(best) ? s : best)) : undefined);
    if (!spot) continue;
    kept.push({ ...b, ...spot });
    placed.set(b.id, spot);
  }
  return placed;
}

/** What `nameSpots` is told of a name: what it names, where that stands on the screen, and how big the name draws. */
export interface NameRequest {
  /** A single place, a round region, or a long place (a river, a range, a forest). */
  kind: 'point' | 'region' | 'long';
  /** The place's own mark on the screen: its diamond or pin, or the middle of a region. */
  mark: Spot;
  /** Where the name stands when nothing is in the way. */
  home: Spot;
  size: { w: number; h: number };
  view: { w: number; h: number };
  /** The other places' marks: a name that has been moved stays nearer its own than any of them. */
  others: readonly Spot[];
  /** Plain studs of other places: as `others`, except that a name nudged in from the edge may stand by one. */
  studs?: readonly Spot[];
  /** A second row above and below (the place the view was framed on). */
  more?: boolean;
  /** Half the width of the room the mark takes, which a name beside it clears; a diamond's when absent. */
  room?: number;
  /** A region's radius on the screen, in pixels. */
  reach?: number;
  /** Further spots along a long place's course (`alongCourse`). */
  along?: readonly Spot[];
  /** How much room the caller keeps between a name and the edge of the screen, in pixels. */
  spare?: number;
}

/** A row of names, in pixels. */
const ROW = 22;
/** How much of a name must stay past its place's point when it is moved aside, in pixels. */
const SPAN = 6;
/** Half the room a diamond takes, in pixels. */
const MARK_ROOM = 11;

/**
 * The places a name may stand, best first. A single place's name goes above its mark, else below it, else
 * either of those moved aside by less than half its own width, so it still spans the point it names; by the edge
 * of the screen it is first nudged inward the same way. Last, it stands beside the mark and hard against it, right
 * before left, for the mark with a road over and under it. A region's name moves only up and down, within the
 * region, and a long place's along its own course: aside, either could stand on other ground and say something false.
 */
export function nameSpots(r: NameRequest): Spot[] {
  const { kind, mark, home, size, view } = r;
  const below = { x: home.x, y: mark.y + Math.max(mark.y - home.y, ROW - 8) };
  const onMark = home.y < mark.y - 1;   // the name stands above a mark of its own, rather than on its ground
  const rows = onMark ? [home, below] : [home];
  if (kind === 'long') return [...rows, ...(r.along ?? [])];
  if (kind === 'region') {
    const further = [1, 2].flatMap((k) => [{ x: home.x, y: rows[0].y - k * ROW }, { x: home.x, y: rows[rows.length - 1].y + k * ROW }]);
    return [...rows, ...further.filter((s) => Math.abs(s.y - mark.y) <= 0.6 * (r.reach ?? 0))];
  }
  const aside = size.w / 2 - SPAN;
  const shifted = (row: Spot, dx: number) => ({ x: row.x + dx, y: row.y });
  const edge = size.w / 2 + (r.spare ?? 0);
  const inward = (row: Spot) => ({ x: Math.min(view.w - edge, Math.max(edge, row.x)), y: row.y });
  const second = r.more && rows.length > 1 ? [{ x: home.x, y: rows[0].y - ROW }, { x: home.x, y: below.y + ROW }] : [];
  const nudged = rows.map(inward).filter((s) => s.x !== home.x && Math.abs(s.x - mark.x) <= aside);
  const moved = [
    ...[aside / 2, aside].flatMap((d) => rows.flatMap((row) => [shifted(row, -d), shifted(row, d)])),
    ...second.flatMap((row) => [row, shifted(row, -aside / 2), shifted(row, aside / 2)]),
    ...[1, -1].map((side) => ({ x: mark.x + side * ((r.room ?? MARK_ROOM) + PAD + size.w / 2), y: mark.y })),
  ];
  return [...rows, ...nudged.filter(nearest(r, r.others)), ...moved.filter(nearest(r, r.studs ? [...r.others, ...r.studs] : r.others))];
}

/**
 * Whether a name drawn at a spot is nearer its own mark than any of these: a name reads as naming what it is
 * nearest to. (Squared, and its own mark measured once: this runs for every name of every frame the view moves in.)
 */
function nearest({ mark, size }: Pick<NameRequest, 'mark' | 'size'>, against: readonly Spot[]): (s: Spot) => boolean {
  const gap = (s: Spot, p: Spot) => Math.max(Math.abs(s.x - p.x) - size.w / 2, 0) ** 2 + Math.max(Math.abs(s.y - p.y) - size.h / 2, 0) ** 2;
  return (s) => { const own = gap(s, mark); return against.every((p) => gap(s, p) > own); };
}

/**
 * More places for a name with a road through all or most of `nameSpots`, nearest first: for a single place, rows
 * further above and below and the corners and sides of its mark, still nearer it than any other; for a region,
 * more rows within it. A long place has only its course (`alongCourse`, asked further along).
 */
export function furtherSpots(r: NameRequest): Spot[] {
  const { kind, mark, home, size } = r;
  if (kind === 'long') return [];
  const mine = nearest(r, r.studs ? [...r.others, ...r.studs] : r.others);
  if (kind === 'region') {
    const rows = [0.5, 1.5, 2.5, 3, 3.5, 4].flatMap((k) => [{ x: home.x, y: home.y - k * ROW }, { x: home.x, y: home.y + k * ROW }])
      .filter((s) => Math.abs(s.y - mark.y) <= 0.6 * (r.reach ?? 0));
    if (!r.more) return rows;
    // The framed one has a ring or an outline to say which it is, so its name may stand a little aside too.
    const aside = [home, ...rows].flatMap((row) => [size.w / 4, size.w / 2, size.w / 2 + FAR_X].flatMap((d) => [{ x: row.x - d, y: row.y }, { x: row.x + d, y: row.y }]));
    return [...rows, ...aside.filter(mine).filter((s) => Math.abs(s.y - mark.y) <= FAR_Y + size.h)];
  }
  const [farX, farY] = r.more ? [FOCUS_FAR_X, FOCUS_FAR_Y] : [FAR_X, FAR_Y];
  const aside = size.w / 2 - SPAN;
  const clear = (r.room ?? MARK_ROOM) + PAD + size.w / 2;
  const up = Math.min(home.y, mark.y - size.h / 2 - 2), down = mark.y + (mark.y - up);
  const spots: Spot[] = [];
  // Hard by the mark first: its sides a little up or down, then its corners, then a row or so further out.
  for (const dy of [-8, 8, -ROW / 2 - 4, ROW / 2 + 4]) spots.push({ x: mark.x + clear, y: mark.y + dy }, { x: mark.x - clear, y: mark.y + dy });
  for (const [y, away] of [[up, -1], [down, 1]] as const) {
    for (const out of r.more ? [0, ROW / 2, ROW, 1.5 * ROW, 2 * ROW, 2.5 * ROW] : [0, ROW / 2, ROW, 1.5 * ROW]) {
      for (const dx of [0, aside / 2, -aside / 2, aside, -aside, clear, -clear]) spots.push({ x: mark.x + dx, y: y + away * out });
    }
  }
  const gapX = (s: Spot) => Math.max(Math.abs(s.x - mark.x) - size.w / 2, 0), gapY = (s: Spot) => Math.max(Math.abs(s.y - mark.y) - size.h / 2, 0);
  return spots.filter(mine)
    .filter((s) => gapX(s) <= farX && gapY(s) <= farY)
    .sort((a, b) => Math.hypot(gapX(a), gapY(a)) - Math.hypot(gapX(b), gapY(b)));
}
/** How far from its mark a name may be sent to get off a road, in pixels, aside and up or down. */
const FAR_X = 24, FAR_Y = 45;
/** And the name of the place the view was framed on, which has a ring round it. */
const FOCUS_FAR_X = 40, FOCUS_FAR_Y = 64;

/**
 * Where a host's name may stand, in screen pixels: below its mark, else above, else to either side, else off a
 * corner, else a little along from one of those, else a line further out, else further still, nearest first. `at` is the mark's ground, `radius` its
 * size, `width` and `height` the name's, and `lift` how far above its ground a flight is drawn. Every spot clears
 * the mark itself. There are many because a name takes none that a road or a tail crosses (`orderSpots`).
 */
export function tagSpots(at: Spot, radius: number, width: number, lift: number, height = 18): Spot[] {
  const reach = radius + height / 2 + 3;
  const below = at.y + reach, above = at.y - reach - lift;
  const right = at.x + radius + width / 2 + 3, left = at.x - radius - width / 2 - 3;
  const middle = at.y - lift / 2;
  const line = height + 4, half = height / 2 + 4;
  const quarter = width / 4, wide = width / 2;
  const spots: Spot[] = [
    { x: at.x, y: below }, { x: at.x, y: above }, { x: right, y: middle }, { x: left, y: middle },
    { x: at.x + wide, y: below }, { x: at.x - wide, y: below }, { x: at.x + wide, y: above }, { x: at.x - wide, y: above },
    { x: at.x + quarter, y: below }, { x: at.x + quarter, y: above }, { x: at.x - quarter, y: below }, { x: at.x - quarter, y: above },
    { x: right, y: middle - half }, { x: left, y: middle - half }, { x: right, y: middle + half }, { x: left, y: middle + half },
    { x: right + 12, y: middle }, { x: left - 12, y: middle },
    { x: at.x, y: below + line }, { x: at.x, y: above - line }, { x: at.x + wide, y: below + line }, { x: at.x + wide, y: above - line },
    { x: at.x - wide, y: below + line }, { x: at.x - wide, y: above - line },
  ];
  // Plain loops: this is run for every host at every fit.
  const beside = [0, -half, half, -line, line], along = [0, quarter, -quarter, wide, -wide];
  for (const d of TAG_FURTHER) {
    for (const dy of beside) spots.push({ x: right + d, y: middle + dy }, { x: left - d, y: middle + dy });
    for (const dx of along) spots.push({ x: at.x + dx, y: below + d }, { x: at.x + dx, y: above - d });
  }
  return spots;
}
/** How much further out from a mark its name is tried, in pixels, when every spot close in is taken. */
const TAG_FURTHER = [12, 24, 36, 48];

/** A name longer than this many letters is broken in two. */
const ONE_LINE = 12;

/**
 * A host's name as the lines it is written in: a long one in two, broken between words where the longer line is
 * shortest. Half as wide, it finds room between the roads of a battle where one line does not.
 */
export function breakName(name: string): string[] {
  const words = name.split(' ');
  if (name.length <= ONE_LINE || words.length < 2) return [name];
  const breaks = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]);
  const longer = (lines: string[]) => Math.max(...lines.map((l) => l.length));
  return breaks.reduce((best, b) => (longer(b) < longer(best) ? b : best));
}

/**
 * How a mark's list of scenes opens: upward from a mark in the lower half of the screen, so a long list is not
 * run off its foot, and moved in from a side by as much as would be cut there (`dx`, in pixels).
 */
export function listPlace(mark: Spot, width: number, view: { w: number; h: number }): { up: boolean; dx: number } {
  const left = mark.x - width / 2;
  const kept = Math.max(8, Math.min(view.w - 8 - width, left));
  return { up: mark.y > view.h / 2, dx: kept - left };
}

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
  // Most of a road is nowhere near: both ends to one side of the box, and there is nothing to clip.
  if ((a.x < c.x - w / 2 && b.x < c.x - w / 2) || (a.x > c.x + w / 2 && b.x > c.x + w / 2) || (a.y < c.y - h / 2 && b.y < c.y - h / 2) || (a.y > c.y + h / 2 && b.y > c.y + h / 2)) return false;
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
 * The stretches of these lines that reach within `margin` pixels of the screen, as unbroken runs. A name is kept
 * only whole on the screen, so no other stretch can lie through one, and most of a road is elsewhere on a close shot.
 */
export function onScreenRuns(lines: readonly (readonly Spot[])[], view: { w: number; h: number }, margin: number): Spot[][] {
  const runs: Spot[][] = [];
  for (const line of lines) {
    let run: Spot[] | undefined;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i];
      const off = Math.max(a.x, b.x) < -margin || Math.min(a.x, b.x) > view.w + margin || Math.max(a.y, b.y) < -margin || Math.min(a.y, b.y) > view.h + margin;
      if (off) { run = undefined; continue; }
      if (run) run.push(b); else runs.push(run = [a, b]);
    }
  }
  return runs;
}

/** Whether any road runs through a box of this size at `s`. */
export function crossesRoad(size: { w: number; h: number }, s: Spot, roads: readonly (readonly Spot[])[]): boolean {
  return roads.some((line) => line.some((p, i) => i > 0 && crosses(line[i - 1], p, s, size.w, size.h)));
}

/**
 * The places a name may stand, in one order of preference: those clear of the roads and of other places' pins,
 * then those only a pin is under, then those a road runs through, each kept in the order given. A name stands
 * off the roads where it can, and on one only where it has nowhere else. Roads are lines of points on the
 * screen; `size` is the room a road must clear, `pinSize` the name itself.
 */
export function offRoads(size: { w: number; h: number }, spots: readonly Spot[], roads: readonly (readonly Spot[])[], pins: readonly Spot[] = [], pinSize = size): Spot[] {
  const crossed = (s: Spot) => crossesRoad(size, s, roads);
  const pinned = (s: Spot) => pins.some((p) => Math.abs(p.x - s.x) < pinSize.w / 2 && Math.abs(p.y - s.y) < pinSize.h / 2);
  return spots.map((s, i) => ({ s, i, cost: (crossed(s) ? 2 : 0) + (pinned(s) ? 1 : 0) })).sort((a, b) => a.cost - b.cost || a.i - b.i).map((x) => x.s);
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
    const a = course[i - 1];
    // A stretch wholly out of reach is not walked: on a close shot a course runs for thousands of pixels.
    if (Math.max(a.x, b.x) < from.x - reach || Math.min(a.x, b.x) > from.x + reach || Math.max(a.y, b.y) < from.y - reach || Math.min(a.y, b.y) > from.y + reach) return;
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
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

/** A stretch of road or of a host's tail on the screen, and half the width it is drawn with there. */
export interface Stroke { a: Spot; b: Spot; half: number }

/** Whether any of these strokes is drawn on a name of `size` standing at `s`. */
const struck = (s: Spot, size: { w: number; h: number }, strokes: readonly Stroke[]): boolean =>
  strokes.some(({ a, b, half }) => crosses(a, b, s, size.w + 2 * half, size.h + 2 * half));

/** Only the strokes that reach the ground these spots cover: most of a road is elsewhere. */
function nearStrokes(spots: readonly Spot[], size: { w: number; h: number }, strokes: readonly Stroke[]): readonly Stroke[] {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const s of spots) { x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y); }
  x0 -= size.w / 2; x1 += size.w / 2; y0 -= size.h / 2; y1 += size.h / 2;
  return strokes.filter(({ a, b, half }) =>
    Math.max(a.x, b.x) + half >= x0 && Math.min(a.x, b.x) - half <= x1 && Math.max(a.y, b.y) + half >= y0 && Math.min(a.y, b.y) - half <= y1);
}

/** The spots where no road is drawn through the name: a place's name stands on none, or waits (#237). */
export function clearSpots(spots: readonly Spot[], size: { w: number; h: number }, strokes: readonly Stroke[]): Spot[] {
  const near = nearStrokes(spots, size, strokes);
  return spots.filter((s) => !struck(s, size, near));
}

/**
 * A host's name spots in the order to try them. A spot a road or a tail crosses is never one of them: with none
 * left the name waits, as a name across the story's own lines cannot be read. A name reads as naming the mark it
 * is nearest to, so first come the spots nearer their own mark than any other's; among those, the ones that also
 * keep off the `places`' names, in the order given. After them, for a crowded field, the spots that are by another
 * mark as well: the one hiding least of the other marks first, then the closest to home. One of those that also
 * strays from its own mark is left out: no name is better than a name on the wrong mark. `fits` says whether a
 * spot may be used at all (on the screen, clear of the page); it is asked only of the spots looked at.
 */
export function orderSpots(spots: readonly Spot[], size: { w: number; h: number }, own: Disc, others: readonly Disc[], places: readonly ScreenRect[], strokes: readonly Stroke[] = [], fits?: (s: Spot) => boolean): Spot[] {
  if (!spots.length) return [];
  const gap = (s: Spot, d: Disc) => Math.hypot(Math.max(Math.abs(s.x - d.x) - size.w / 2, 0), Math.max(Math.abs(s.y - d.y) - size.h / 2, 0)) - d.r;
  // How much of another mark the name would lie on, the mark taken as the square round it.
  const hidden = (s: Spot, d: Disc) =>
    Math.max(0, Math.min(s.x + size.w / 2, d.x + d.r) - Math.max(s.x - size.w / 2, d.x - d.r))
    * Math.max(0, Math.min(s.y + size.h / 2, d.y + d.r) - Math.max(s.y - size.h / 2, d.y - d.r));
  const near = nearStrokes(spots, size, strokes);
  const crossed = (s: Spot) => struck(s, size, near);
  const box = { id: '', priority: 0, w: size.w, h: size.h, x: 0, y: 0 };
  const ranked: { s: Spot; rank: number; area: number; then: number }[] = [];
  let good = 0;
  for (let i = 0; i < spots.length && good < ENOUGH_SPOTS; i++) {
    const s = spots[i];
    if (fits && !fits(s)) continue;
    const home = gap(s, own);
    const mine = others.every((d) => gap(s, d) > home);
    if ((!mine && home > STRAY_PX) || crossed(s)) continue;
    box.x = s.x; box.y = s.y;
    const rank = !mine ? 2 : behindAny(box, places) ? 1 : 0;
    if (rank === 0) good++;
    ranked.push({ s, rank, area: mine ? 0 : others.reduce((sum, d) => sum + hidden(s, d), 0), then: mine ? i : home });
  }
  return ranked.sort((a, b) => a.rank - b.rank || a.area - b.area || a.then - b.then).map((x) => x.s);
}
/** How many spots with nothing against them are plenty: the rest are not looked at (this runs for every host at every fit). */
const ENOUGH_SPOTS = 12;
/** How far from its mark a name may stand when it is by another mark too. */
const STRAY_PX = 14;

/** Where a name draws and how much room it takes: it is kept only when all of it is on the screen. */
export function onScreen(b: NameBox, view: { w: number; h: number }, spare = 0): boolean {
  const w = b.w / 2 + spare, h = b.h / 2 + spare;
  return b.x - w >= 0 && b.x + w <= view.w && b.y - h >= 0 && b.y + h <= view.h;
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
 * One colour per road of the year (a journey's ribbon on the map and its swatch on the card), from the
 * palette in use (mapPalette.ts).
 */
export const ROAD_COLOURS = PALETTES[MAP_PALETTE].roads;

export type RoadPattern = 'solid' | 'dashed' | 'dotted';
/** How a road is told from the others: its colour and the pattern of its line. */
export interface RoadStyle { colour: string; pattern: RoadPattern }
const PATTERNS: readonly RoadPattern[] = ['solid', 'dashed', 'dotted'];
/** A pattern's dash and the bare casing after it, in screen pixels: on the map and on the key's swatch alike. */
export const ROAD_DASHES: Record<Exclude<RoadPattern, 'solid'>, { on: number; off: number }> = { dashed: { on: 9, off: 5 }, dotted: { on: 3, off: 3 } };

/**
 * A line of its own for every road of a year, in the order the roads come. With no more roads than colours,
 * each takes the next colour, solid. With more (T.A. 3019 has seventeen), the colours go round again dashed,
 * and then dotted, and the solid lines go to the roads with the most told legs, then the longest: the
 * companies the story follows read best. Twenty-four lines before one repeats.
 */
export function roadStyles(roads: readonly { legs: readonly { told: boolean; path: readonly (readonly [number, number])[] }[] }[], colours: readonly string[] = ROAD_COLOURS): RoadStyle[] {
  const told = (i: number) => roads[i].legs.filter((l) => l.told).length;
  const long = (i: number) => roads[i].legs.reduce((sum, l) => sum + l.path.slice(1).reduce((d, p, k) => d + Math.hypot(p[0] - l.path[k][0], p[1] - l.path[k][1]), 0), 0);
  const order = roads.map((_, i) => i);
  if (roads.length > colours.length) order.sort((a, b) => told(b) - told(a) || long(b) - long(a) || a - b);
  const rank = new Map(order.map((road, r) => [road, r]));
  return roads.map((_, i) => ({ colour: colours[rank.get(i)! % colours.length], pattern: PATTERNS[Math.floor(rank.get(i)! / colours.length) % PATTERNS.length] }));
}

/** The road's swatch on the card, as the CSS of its background: the line the map draws, dashes and all. */
export function swatchStyle({ colour, pattern }: RoadStyle): string {
  if (pattern === 'solid') return `background:${colour}`;
  const { on, off } = ROAD_DASHES[pattern];
  return `background:repeating-linear-gradient(90deg, ${colour} 0 ${on}px, var(--map-casing) ${on}px ${on + off}px)`;
}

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

/**
 * Which diamonds are drawn as one, as groups of indices with the seed first. The one with the most scenes goes
 * first and takes in every other within `reach` pixels of itself; three or more become a cluster, standing at the
 * seed's own point, and a pair is left to be parted (`spreadMarks`). The reach is from the seed, never passed along
 * a chain, or the places of Gondor would swallow the whole south. A mark that says `keep` (the place the view was
 * framed on) is never taken in. Only distances count, so panning changes nothing: zooming in parts a cluster.
 */
export function clusterMarks(marks: readonly { id: string; x: number; y: number; weight: number; keep?: boolean }[], reach: number): number[][] {
  const order = marks.map((_, i) => i).sort((a, b) => marks[b].weight - marks[a].weight || (marks[a].id < marks[b].id ? -1 : 1));
  const taken = new Set<number>();
  const clusters: number[][] = [];
  for (const seed of order) {
    if (taken.has(seed) || marks[seed].keep) continue;
    const near = order.filter((i) => i !== seed && !taken.has(i) && !marks[i].keep && Math.hypot(marks[i].x - marks[seed].x, marks[i].y - marks[seed].y) <= reach);
    if (near.length < 2) continue;
    const cluster = [seed, ...near.sort((a, b) => a - b)];
    for (const i of cluster) taken.add(i);
    clusters.push(cluster);
  }
  return clusters;
}

/** Points on a sea's water, a grid `step` apart, the farthest from any shore first: where its name has most room. */
export function seaSpots(outline: readonly LinePoint[], step: number): LinePoint[] {
  const xs = outline.map((p) => p[0]), zs = outline.map((p) => p[1]);
  const found: { p: LinePoint; off: number }[] = [];
  for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step) {
    for (let z = Math.min(...zs) + step / 2; z < Math.max(...zs); z += step) {
      if (insidePolygon(x, z, outline)) found.push({ p: [x, z], off: distanceToPolygon(x, z, outline) });
    }
  }
  return found.sort((a, b) => b.off - a.off).map((f) => f.p);
}

/** Whether a box of ground, `halfX` by `halfZ` about (x, z), lies wholly on a sea: a sea's name is never written on land. */
export function onWater(outline: readonly LinePoint[], x: number, z: number, halfX: number, halfZ: number): boolean {
  return [-1, -0.5, 0, 0.5, 1].every((i) => [-1, 0, 1].every((j) => insidePolygon(x + i * halfX, z + j * halfZ, outline)));
}
