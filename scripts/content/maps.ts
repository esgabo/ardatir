// Geographies: the land and water under one map's places (content/maps/<map>.yaml). Kept apart
// from build.ts, which calls this with its own readers and report, exactly as arcs.ts is.
// See docs/MAP.md, "Geography: the drawing".
//
// The coordinates of places are facts the sources give (docs/MAP.md); an outline is a drawing,
// and the IP rule is that nobody's drawing is ours to copy. So the outline is coarse on purpose
// and checkable: every point is either the anchor of a place the content already holds
// (`grey-havens`) or an `[x, z]` with a comment saying which text puts it there, and a polygon
// of more than forty points is a warning, because forty is more coast than the books describe.

import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { distanceToPolygon, insidePolygon } from '../../src/data/geometry.ts';
import {
  GEOGRAPHY_KINDS, GROUND_KINDS, MAP_IDS,
  type GeographyKind, type GroundKind, type LocalizedText, type MapFeature, type MapGeography, type MapId, type Place,
} from '../../src/data/types.ts';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
/** No map we draw reaches further than this from its origin (units of ten miles): a typo guard, as in build.ts. */
const MAP_LIMIT = 500;
/** More points than this in a sea or a lake is a coastline traced, not a coast described. */
export const MAX_OUTLINE_POINTS = 40;
/** A place within this many units of the water's edge is on the shore, not in the sea (ten miles). */
export const SHORE = 1;
export const HEIGHTS = { min: 1, max: 5 };

/** What build.ts lends this reader: its report and its field readers. */
export interface GeographyContext {
  error(file: string, msg: string): void;
  warn(file: string, msg: string): void;
  readYaml(file: string): unknown;
  yamlFiles(dir: string): string[];
  keys(file: string, o: Obj, allowed: string[], what: string): void;
  text(file: string, v: unknown, what: string, required?: boolean): LocalizedText | undefined;
}

const KEYS: Record<GeographyKind, string[]> = {
  seas: ['id', 'name', 'points'],
  lakes: ['id', 'name', 'points'],
  ranges: ['id', 'name', 'course', 'place', 'width', 'height', 'snow', 'fine'],
  rivers: ['id', 'name', 'course', 'place'],
  forests: ['id', 'name', 'course', 'width', 'circle', 'place'],
  grounds: ['id', 'name', 'kind', 'points'],
};

/** The YAML nodes of one feature's point list, to see which points carry a reason comment. */
type Node = { comment?: string | null; commentBefore?: string | null; items?: Node[] } | null | undefined;
const hasReason = (n: Node) => !!(n && (n.comment?.trim() || n.commentBefore?.trim()));

export function readGeographies(C: GeographyContext, contentDir: string, places: Place[]): MapGeography[] {
  const byId = new Map(places.map((p) => [p.id, p]));
  const out: MapGeography[] = [];
  const seenMaps = new Set<string>();
  for (const file of C.yamlFiles(path.join(contentDir, 'maps'))) {
    const o = C.readYaml(file);
    if (!isObj(o)) { C.error(file, 'expected a mapping'); continue; }
    C.keys(file, o, ['map', ...GEOGRAPHY_KINDS], 'geography');
    if (typeof o.map !== 'string' || !(MAP_IDS as readonly string[]).includes(o.map)) {
      C.error(file, `map: unknown map id ${JSON.stringify(o.map)} (one of ${MAP_IDS.join(', ')})`);
      continue;
    }
    const map = o.map as MapId;
    if (seenMaps.has(map)) { C.error(file, `map: a second geography for "${map}"`); continue; }
    seenMaps.add(map);
    if (path.basename(file, '.yaml') !== map) C.warn(file, `should be named after its map "${map}"`);

    // The same file read again for its comments: YAML.parse drops them, and a point without a
    // reason is the one thing the build can check about whether an outline was invented.
    let doc: YAML.Document | undefined;
    try { doc = YAML.parseDocument(fs.readFileSync(file, 'utf8')); } catch { /* readYaml reported it */ }

    const geo: MapGeography & { grounds: MapFeature[] } = { id: map, seas: [], lakes: [], ranges: [], rivers: [], forests: [], grounds: [] };
    const seen = new Set<string>();
    for (const kind of GEOGRAPHY_KINDS) {
      const list = o[kind];
      if (list === undefined) continue;
      if (!Array.isArray(list)) { C.error(file, `${kind}: a list of features`); continue; }
      const listNode = doc?.get(kind, true) as Node;
      list.forEach((raw, i) => {
        const at = `${kind}[${i}]`;
        if (!isObj(raw)) { C.error(file, `${at}: expected a mapping`); return; }
        C.keys(file, raw, KEYS[kind], at.replace(/s\[/, '['));
        const fid = featureId(C, file, raw.id, seen);
        if (!fid) return;
        const where = `${kind} "${fid}"`;
        const featureNode = listNode?.items?.[i] as (Node & { get?: (k: string, keep: boolean) => Node }) | undefined;
        const f = readFeature(C, file, kind, map, fid, where, raw, featureNode, byId);
        if (f) geo[kind].push(f);
      });
    }
    markOpenEdges(geo);
    waterCheck(C, file, geo, places);
    out.push(geo);
  }
  return out;
}

/** Which of a sea's or lake's points the author marked `frame: true`, until the open edges are worked out. */
const frames = new WeakMap<MapFeature, boolean[]>();

/**
 * Not every edge of a water polygon is a coast. An edge between two points marked `frame` is the
 * picture's edge, not a shore; an edge another sea or lake shares exactly (the Gulf of Lune's
 * mouth on the Great Sea) is water continuing into water. Both are `open`, so whatever measures
 * the distance to a shore (the terrain, #133) can skip them instead of raising a shallow seam
 * across open water. Indices are edges: `i` runs from `points[i]` to `points[(i + 1) % n]`.
 */
function markOpenEdges(geo: MapGeography): void {
  const water = [...geo.seas, ...geo.lakes].filter((f) => f.points);
  const key = (a: [number, number], b: [number, number]) => [a, b].map((q) => q.join(',')).sort().join('|');
  const shared = new Map<string, number>();
  for (const f of water) {
    const pts = f.points!;
    for (let i = 0; i < pts.length; i++) {
      const k = key(pts[i], pts[(i + 1) % pts.length]);
      shared.set(k, (shared.get(k) ?? 0) + 1);
    }
  }
  for (const f of water) {
    const pts = f.points!, fr = frames.get(f) ?? [];
    const open: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const j = (i + 1) % pts.length;
      if ((fr[i] && fr[j]) || (shared.get(key(pts[i], pts[j])) ?? 0) > 1) open.push(i);
    }
    if (open.length) f.open = open;
  }
}

/** A feature's id: kebab-case and unique in its file (the shared id reader would also ask the file to be named after it). */
function featureId(C: GeographyContext, file: string, v: unknown, seen: Set<string>): string | undefined {
  if (typeof v !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v)) { C.error(file, `feature id must be kebab-case, not ${JSON.stringify(v)}`); return undefined; }
  if (seen.has(v)) { C.error(file, `duplicate feature id "${v}"`); return undefined; }
  seen.add(v);
  return v;
}

/** One feature: its points resolved, its numbers checked, its name read. */
function readFeature(
  C: GeographyContext, file: string, kind: GeographyKind, map: MapId, id: string, where: string, raw: Obj,
  node: (Node & { get?: (k: string, keep: boolean) => Node }) | undefined, places: Map<string, Place>,
): MapFeature | undefined {
  const f: MapFeature = { id };
  const name = C.text(file, raw.name, `${where}: name`, false);
  if (name) f.name = name;
  let ok = true;

  const polygon = kind === 'seas' || kind === 'lakes' || kind === 'grounds';
  if (kind === 'grounds') {
    if (!(GROUND_KINDS as readonly unknown[]).includes(raw.kind)) { C.error(file, `${where}: kind: ashen, marsh or barren, not ${JSON.stringify(raw.kind)}`); ok = false; }
    else f.kind = raw.kind as GroundKind;
  }
  const field = polygon ? 'points' : 'course';
  const minPoints = polygon ? 3 : 2;

  if (raw.place !== undefined) {
    // A feature that *is* a place: its course and breadth come from the place's own entry on this
    // map (`place: anduin`, `place: mirkwood`), so the two can never disagree.
    if (polygon) { C.error(file, `${where}: a ${kind === 'seas' ? 'sea' : kind === 'lakes' ? 'lake' : 'ground'} is outlined with points, not taken from a place`); ok = false; }
    else if (typeof raw.place !== 'string' || !places.has(raw.place)) { C.error(file, `${where}: place: unknown place ${JSON.stringify(raw.place)}`); ok = false; }
    else {
      const here = places.get(raw.place)!.map?.find((m) => m.on === map);
      if (!here) { C.error(file, `${where}: place "${raw.place}" is not on the ${map} map`); ok = false; }
      else {
        f.place = raw.place;
        if (!name) f.name = places.get(raw.place)!.name;
        if (raw.course !== undefined || raw.circle !== undefined) { C.error(file, `${where}: place: and ${raw.course !== undefined ? 'course' : 'circle'} together; the place already says where it is`); ok = false; }
        else if (here.line) { f.points = here.line.map(([x, z]) => [x, z]); if (here.width !== undefined) f.width = here.width; }
        else if (kind === 'forests' && here.radius) f.circle = { x: here.x, z: here.z, radius: here.radius };
        else { C.error(file, `${where}: place "${raw.place}" has no \`line\`${kind === 'forests' ? ' or `radius`' : ''} on the ${map} map to draw from`); ok = false; }
      }
    }
  } else if (kind === 'forests' && raw.circle !== undefined) {
    if (raw.course !== undefined) { C.error(file, `${where}: course and circle together; a wood is long or round`); ok = false; }
    const c = raw.circle;
    if (!isObj(c) || !finite(c.x) || !finite(c.z) || !(typeof c.radius === 'number' && c.radius > 0 && c.radius <= MAP_LIMIT)) { C.error(file, `${where}: circle: expected { x, z, radius } with a positive radius`); ok = false; }
    else {
      C.keys(file, c, ['x', 'z', 'radius'], `${where}: circle`);
      f.circle = { x: c.x as number, z: c.z as number, radius: c.radius as number };
      if (!hasReason(node?.get?.('circle', true))) C.warn(file, `${where}: the circle has no reason comment (say which text puts the wood there)`);
    }
  } else {
    const pts = raw[field];
    if (!Array.isArray(pts)) { C.error(file, `${where}: ${field}: a list of [x, z] points or place ids`); ok = false; }
    else {
      if (pts.length < minPoints) {
        C.error(file, `${where}: ${kind === 'seas' ? 'a sea' : kind === 'lakes' ? 'a lake' : kind === 'grounds' ? 'a ground' : 'a course'} of fewer than ${minPoints === 3 ? 'three' : 'two'} points is not ${polygon ? 'an outline' : 'a line'} (${pts.length} given)`);
        ok = false;
      }
      if (polygon && pts.length > MAX_OUTLINE_POINTS) {
        C.warn(file, `${where}: ${pts.length} points; more than ${MAX_OUTLINE_POINTS} is a coast traced, not described (docs/MAP.md: coarse on purpose, never digitised from a published map)`);
      }
      const resolved: [number, number][] = [];
      const frame: boolean[] = [];
      const pointNodes = (node?.get?.(field, true) as Node)?.items ?? [];
      pts.forEach((p, i) => {
        // `{ at: [x, z], frame: true }`: the picture's edge, not a coast (only an outline has one).
        let raw = p, framed = false;
        if (isObj(p)) {
          C.keys(file, p, ['at', 'frame'], `${where}: point ${i + 1}`);
          if (!polygon || kind === 'grounds') { C.error(file, `${where}: point ${i + 1}: \`frame\` belongs to a sea's or lake's outline, not a course`); ok = false; return; }
          raw = p.at; framed = p.frame === true;
          if (p.frame !== undefined && typeof p.frame !== 'boolean') { C.error(file, `${where}: point ${i + 1}: frame: true or false`); ok = false; return; }
        }
        const r = point(C, file, where, map, raw, i, places);
        if (!r) { ok = false; return; }
        resolved.push(r);
        frame.push(framed);
        // A place id is its own reason; a bare coordinate must say where it came from.
        if (typeof raw !== 'string' && !hasReason(pointNodes[i])) C.warn(file, `${where}: point ${i + 1} [${raw}] has no reason comment (say which text puts it there)`);
      });
      if (ok) { f.points = resolved; if (frame.some(Boolean)) frames.set(f, frame); }
    }
  }

  const widthed = kind === 'ranges' || kind === 'forests';
  if (raw.width !== undefined && raw.place !== undefined) {
    // The place already says how broad it is; a second figure would silently replace it.
    C.error(file, `${where}: width: and place: together; the place's own width is the one drawn (change it in content/places/${raw.place})`);
    ok = false;
  } else if (raw.width !== undefined && raw.circle !== undefined) {
    C.error(file, `${where}: width: with a circle; a round wood has a radius, not a width`);
    ok = false;
  } else if (raw.width !== undefined && widthed) {
    if (!(typeof raw.width === 'number' && raw.width > 0 && raw.width <= MAP_LIMIT)) { C.error(file, `${where}: width: a positive number of units`); ok = false; }
    else f.width = raw.width;
  }
  if (kind === 'ranges') {
    const h = raw.height;
    if (typeof h !== 'number' || !Number.isFinite(h) || h < HEIGHTS.min || h > HEIGHTS.max) { C.error(file, `${where}: height: ${HEIGHTS.min} to ${HEIGHTS.max} (1 low hills, 5 the highest peaks), not ${JSON.stringify(h)}`); ok = false; }
    else f.height = h;
    if (raw.snow !== undefined && typeof raw.snow !== 'boolean') { C.error(file, `${where}: snow: true or false`); ok = false; }
    else if (raw.snow) f.snow = true;
    if (raw.fine !== undefined && typeof raw.fine !== 'boolean') { C.error(file, `${where}: fine: true or false`); ok = false; }
    else if (raw.fine) f.fine = true;
    if (ok && f.width === undefined) { C.error(file, `${where}: a range needs a width, edge to edge (or a place whose map entry has one)`); ok = false; }
  }
  if (kind === 'forests' && ok && f.points && f.width === undefined) { C.error(file, `${where}: a forest along a course needs a width (or use a circle)`); ok = false; }
  return ok ? f : undefined;
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= MAP_LIMIT;

/** `[x, z]`, or the id of a place on this map (its anchor). */
function point(C: GeographyContext, file: string, where: string, map: MapId, p: unknown, i: number, places: Map<string, Place>): [number, number] | undefined {
  if (typeof p === 'string') {
    const place = places.get(p);
    if (!place) { C.error(file, `${where}: point ${i + 1}: unknown place "${p}"`); return undefined; }
    const here = place.map?.find((m) => m.on === map);
    if (!here) { C.error(file, `${where}: point ${i + 1}: place "${p}" is not on the ${map} map`); return undefined; }
    return [here.x, here.z];
  }
  if (!Array.isArray(p) || p.length !== 2 || !finite(p[0]) || !finite(p[1])) {
    C.error(file, `${where}: point ${i + 1}: expected [x, z] (within ±${MAP_LIMIT}) or a place id`);
    return undefined;
  }
  return [p[0], p[1]];
}

/**
 * A place drawn in the water: its anchor inside a sea or a lake and further than a shore's width
 * from its edge. A port stands on the shore (Pelargir, Umbar, the Grey Havens) and a town on a
 * lake stands at its edge, so within `SHORE` of the water passes; a place well out in it means a
 * coordinate or an outline is wrong, and one of them has to move.
 */
function waterCheck(C: GeographyContext, file: string, geo: MapGeography, places: Place[]): void {
  for (const kind of ['seas', 'lakes'] as const) {
    for (const water of geo[kind]) {
      if (!water.points) continue;
      for (const p of places) {
        const here = p.map?.find((m) => m.on === geo.id);
        if (!here) continue;
        if (!insidePolygon(here.x, here.z, water.points)) continue;
        const d = distanceToPolygon(here.x, here.z, water.points);
        if (d > SHORE) C.warn(file, `${kind} "${water.id}": place "${p.id}" is drawn ${(d * 10).toFixed(0)} miles inside it (a place within ${SHORE * 10} miles of the shore passes); move the place or the outline`);
      }
    }
  }
}
