// npm run map: draw every place on its map, and check the coordinates against the journeys.
//
// The coordinates (docs/MAP.md) are numbers typed by hand into 116 files, and a number typed by
// hand goes wrong quietly: `x: 750` for `x: 75` builds, validates and sits there until somebody
// draws terrain on it. Nothing reads them yet but this, so this does two things.
//
//   1. draws each map, one SVG per map in out/map/, so a misplaced place is seen and not argued
//   2. checks every journey leg: the slowest reading the dates allow still asks a speed of the
//      travellers, and a speed nobody on the road keeps up means a coordinate (or a date) is wrong
//
// The check invents no canon. It does not know how far it is from Bree to Rivendell; it knows
// only what the content itself says, the place on each side and the honest range of each date,
// and it reports where those disagree with each other. Read the plot for everything subtler.
//
// This is a picture of the data, not the map. The map is ours to draw, in our own geometry, at
// these coordinates (docs/MAP.md); these SVGs are a review aid and never ship. Nothing here
// reaches the site bundle or writes public/data/.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ONE_DAY } from '../../src/data/calendar.ts';
import { distanceToLine } from '../../src/data/geometry.ts';
import { MAP_IDS, type Journey, type MapFeature, type MapGeography, type MapId, type Place } from '../../src/data/types.ts';
import { buildContent } from './build.ts';

/** One map unit is ten miles (docs/MAP.md). */
export const MILES_PER_UNIT = 10;

/**
 * Miles a day that no company on the road keeps up, even ahorse; above it a leg is reported. Set
 * high on purpose, because the check is for numbers typed wrong, not for slow journeys: a leg
 * the dates already allow ample time for can never trip it. Eagles and ships may, and are worth
 * a look when they do.
 */
export const CEILING = 150;

export interface Point { id: string; name: string; x: number; z: number; radius?: number; line?: [number, number][]; width?: number }

/** Every placed place, grouped by the map it is on. A place on two maps appears on both. */
export function pointsByMap(places: Place[]): Partial<Record<MapId, Point[]>> {
  const out: Partial<Record<MapId, Point[]>> = {};
  for (const p of places) {
    for (const m of p.map ?? []) {
      (out[m.on] ??= []).push({
        id: p.id, name: p.name.en, x: m.x, z: m.z,
        ...m.radius ? { radius: m.radius } : {}, ...m.line ? { line: m.line } : {}, ...m.width ? { width: m.width } : {},
      });
    }
  }
  return out;
}

/** Places that say `map: nowhere`, or carry no position at all: on no map this draws. */
export const unplaced = (places: Place[]): string[] => places.filter((p) => !p.map?.length).map((p) => p.id).sort();

export interface Leg {
  journey: string;
  from: string;
  to: string;
  map: MapId;
  miles: number;
  /** The most days the honest ranges allow between leaving one stop and reaching the next. */
  days: number;
  /** The least speed that still fits: miles over the most days allowed. */
  perDay: number;
}

const placeOn = (p: Place | undefined, map: MapId) => p?.map?.find((m) => m.on === map);

/**
 * Every journey leg whose two stops share a map, with the least speed the dates allow. A leg
 * between two maps (out of Númenor, over the Sea) has no distance this can measure, and is left
 * out rather than guessed; a leg whose dates leave no time at all is left out too, since then the
 * dates say nothing about speed.
 */
export function legs(places: Place[], journeys: Journey[]): Leg[] {
  const byId = new Map(places.map((p) => [p.id, p]));
  const out: Leg[] = [];
  for (const j of journeys) {
    for (let i = 1; i < j.waypoints.length; i++) {
      const a = j.waypoints[i - 1], b = j.waypoints[i];
      if (a.place === b.place) continue;
      const pa = byId.get(a.place), pb = byId.get(b.place);
      const map = MAP_IDS.find((m) => placeOn(pa, m) && placeOn(pb, m));
      if (!map) continue;
      const ma = placeOn(pa, map)!, mb = placeOn(pb, map)!;
      // To a long place the distance is to the nearest point of its course, not to its anchor:
      // a company reaches the Anduin wherever it meets the river, and Pelargir stands on it.
      const units = mb.line ? distanceToLine(ma.x, ma.z, mb.line)
        : ma.line ? distanceToLine(mb.x, mb.z, ma.line)
        : Math.hypot(mb.x - ma.x, mb.z - ma.z);
      const miles = units * MILES_PER_UNIT;
      // The longest the leg can have taken: left at the very start of the first stop's range,
      // arrived at the very end of the next one's.
      const days = (b.span.to - a.span.from) / ONE_DAY;
      if (!(days > 0)) continue;
      out.push({ journey: j.id, from: a.place, to: b.place, map, miles, days, perDay: miles / days });
    }
  }
  return out.sort((x, y) => y.perDay - x.perDay);
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * The geography as SVG elements, a review aid in the same spirit as the rest: water as filled
 * polygons, a wood as a green band or disc, a range as a brown band darker with its height, and
 * a river as a thin line. Each carries the feature's id in a `<title>` so a wrong one is findable.
 */
function drawGeography(g: MapGeography, X: (v: number) => string, Y: (v: number) => string, k: number): string[] {
  const o: string[] = [];
  const poly = (f: MapFeature) => (f.points ?? []).map(([x, z]) => `${X(x)},${Y(z)}`).join(' ');
  const line = (f: MapFeature) => (f.points ?? []).map(([x, z]) => `${X(x)},${Y(z)}`).join(' ');
  for (const f of g.seas) o.push(`<polygon class="sea" points="${poly(f)}" fill="#1c3a5c" fill-opacity="0.55" stroke="#7fa8c9" stroke-opacity="0.45"><title>${esc(f.id)}</title></polygon>`);
  for (const f of g.lakes) o.push(`<polygon class="lake" points="${poly(f)}" fill="#25507a" fill-opacity="0.7" stroke="#7fa8c9" stroke-opacity="0.6"><title>${esc(f.id)}</title></polygon>`);
  const GROUND = { ashen: '#6b625c', marsh: '#5c7a5a', barren: '#8a7552' };
  for (const f of g.grounds ?? []) o.push(`<polygon class="ground" points="${poly(f)}" fill="${GROUND[f.kind!]}" fill-opacity="0.45"><title>${esc(f.id)} (${f.kind})</title></polygon>`);
  for (const f of g.forests) {
    if (f.circle) o.push(`<circle class="forest" cx="${X(f.circle.x)}" cy="${Y(f.circle.z)}" r="${(f.circle.radius * k).toFixed(1)}" fill="#2f6a3a" fill-opacity="0.4"><title>${esc(f.id)}</title></circle>`);
    else o.push(`<polyline class="forest" points="${line(f)}" fill="none" stroke="#2f6a3a" stroke-opacity="0.4" stroke-width="${((f.width ?? 1) * k).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"><title>${esc(f.id)}</title></polyline>`);
  }
  for (const f of g.ranges) {
    const a = (0.25 + 0.1 * (f.height ?? 1)).toFixed(2);
    o.push(`<polyline class="range" points="${line(f)}" fill="none" stroke="#a88a5a" stroke-opacity="${a}" stroke-width="${((f.width ?? 1) * k).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"><title>${esc(f.id)} (height ${f.height})</title></polyline>`);
  }
  for (const f of g.rivers) o.push(`<polyline class="river" points="${line(f)}" fill="none" stroke="#7fa8c9" stroke-opacity="0.8" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><title>${esc(f.id)}</title></polyline>`);
  return o;
}

/** Every point a geography draws, for the extent of the picture. */
function geographyCorners(g: MapGeography | undefined): { x: number; z: number; r: number }[] {
  if (!g) return [];
  const all: MapFeature[] = [...g.seas, ...g.lakes, ...g.ranges, ...g.rivers, ...g.forests, ...g.grounds ?? []];
  return all.flatMap((f) => [
    ...(f.points ?? []).map(([x, z]) => ({ x, z, r: (f.width ?? 0) / 2 })),
    ...f.circle ? [{ x: f.circle.x, z: f.circle.z, r: f.circle.radius }] : [],
  ]);
}

/**
 * One map as an SVG: the geography under the places when there is one (water, then woods, then
 * ranges as bands, then rivers), then a point and a name per place, a dashed circle for a
 * region's radius, the origin ringed, a grid every hundred miles and a scale bar. +x east and +z
 * south, so the page reads like a map with north at the top.
 */
export function svg(map: MapId, points: Point[], width = 1600, geography?: MapGeography): string {
  const pad = 9;
  const reach = (p: Point) => p.radius ?? (p.width ?? 0) / 2;
  const corners = [
    ...points.flatMap((p) => [[p.x, p.z] as [number, number], ...p.line ?? []].map(([x, z]) => ({ x, z, r: reach(p) }))),
    ...geographyCorners(geography),
  ];
  const xs = corners.flatMap((c) => [c.x - c.r, c.x + c.r]);
  const zs = corners.flatMap((c) => [c.z - c.r, c.z + c.r]);
  const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad;
  const z0 = Math.min(...zs) - pad, z1 = Math.max(...zs) + pad;
  const k = width / (x1 - x0), height = Math.round((z1 - z0) * k);
  const X = (v: number) => ((v - x0) * k).toFixed(1), Y = (v: number) => ((v - z0) * k).toFixed(1);
  const gold = '#e8c77a', ink = '#e8e2d0';
  const o: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Inter, system-ui, sans-serif">`,
    `<rect width="${width}" height="${height}" fill="#07080d"/>`,
  ];
  for (let g = Math.ceil(x0 / 10) * 10; g <= x1; g += 10) o.push(`<line x1="${X(g)}" y1="0" x2="${X(g)}" y2="${height}" stroke="${gold}" stroke-opacity="0.06"/>`);
  for (let g = Math.ceil(z0 / 10) * 10; g <= z1; g += 10) o.push(`<line x1="0" y1="${Y(g)}" x2="${width}" y2="${Y(g)}" stroke="${gold}" stroke-opacity="0.06"/>`);
  if (geography) o.push(...drawGeography(geography, X, Y, k));
  // A long place: a broad soft band for a wall or a forest, a thin bright line for a river.
  for (const p of points) if (p.line) {
    const pts = p.line.map(([x, z]) => `${X(x)},${Y(z)}`).join(' ');
    o.push(p.width
      ? `<polyline points="${pts}" fill="none" stroke="${gold}" stroke-opacity="0.12" stroke-width="${(p.width * k).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>`
      : `<polyline points="${pts}" fill="none" stroke="#7fa8c9" stroke-opacity="0.7" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`);
  }
  for (const p of points) if (p.radius) {
    o.push(`<circle cx="${X(p.x)}" cy="${Y(p.z)}" r="${(p.radius * k).toFixed(1)}" fill="${gold}" fill-opacity="0.045" stroke="${gold}" stroke-opacity="0.18" stroke-dasharray="3 4"/>`);
  }
  for (const p of points) {
    const origin = p.x === 0 && p.z === 0;
    o.push(`<circle cx="${X(p.x)}" cy="${Y(p.z)}" r="${origin ? 5 : 3}" fill="${ink}"${origin ? ` stroke="${gold}" stroke-width="2"` : ''}><title>${esc(p.id)} (${p.x}, ${p.z})</title></circle>`);
    o.push(`<text x="${(+X(p.x) + 6).toFixed(1)}" y="${(+Y(p.z) + 3.5).toFixed(1)}" font-size="11.5" fill="${ink}" fill-opacity="0.78">${esc(p.name)}</text>`);
  }
  const bar = 50 * k;
  o.push(`<g transform="translate(26,${height - 34})"><line x1="0" y1="0" x2="${bar.toFixed(1)}" y2="0" stroke="${gold}" stroke-opacity="0.65" stroke-width="2"/><text x="0" y="16" font-size="12" fill="${gold}" fill-opacity="0.7">${50 * MILES_PER_UNIT} miles</text></g>`);
  o.push(`<text x="26" y="34" font-size="20" fill="${gold}" fill-opacity="0.85">${esc(map)}</text>`);
  o.push(`<text x="26" y="54" font-size="12" fill="${ink}" fill-opacity="0.5">${points.length} places · +x east, +z south · grid ${10 * MILES_PER_UNIT} miles · a picture of the data, not the map</text>`);
  o.push('</svg>');
  return o.join('\n');
}

// ---------- the CLI ----------

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const built = buildContent(path.join(root, 'content'));
  if (built.errors.length) {
    for (const e of built.errors) console.error(`  error  ${e}`);
    console.error('\nmap: the content has errors; fix them first (npm run content)');
    process.exit(1);
  }
  const { places, journeys } = built.index;
  const geographies = new Map(built.geographies.map((g) => [g.id, g]));
  const outDir = path.join(root, 'out', 'map');
  fs.mkdirSync(outDir, { recursive: true });

  const byMap = pointsByMap(places);
  console.log(`map: ${places.length} places\n`);
  for (const m of MAP_IDS) {
    const pts = byMap[m];
    if (!pts?.length) continue;
    const file = path.join(outDir, `${m}.svg`);
    fs.writeFileSync(file, svg(m, pts, 1600, geographies.get(m)));
    console.log(`  ${m.padEnd(14)} ${String(pts.length).padStart(3)}  → ${path.relative(root, file)}`);
  }
  const none = unplaced(places);
  if (none.length) console.log(`  ${'on no map'.padEnd(14)} ${String(none.length).padStart(3)}  ${none.join(', ')}`);

  const all = legs(places, journeys);
  const over = all.filter((l) => l.perDay > CEILING);
  console.log(`\n  ${all.length} journey legs measured; the fastest the dates still allow:`);
  for (const l of all.slice(0, 5)) {
    const flag = l.perDay > CEILING ? '  ← above ' + CEILING + ' mi/day' : '';
    console.log(`    ${l.perDay.toFixed(0).padStart(5)} mi/day  ${l.from} → ${l.to} (${l.miles.toFixed(0)} mi in at most ${l.days.toFixed(1)} days, ${l.journey})${flag}`);
  }
  console.log(over.length
    ? `\n  ${over.length} leg${over.length === 1 ? '' : 's'} asks more than ${CEILING} miles a day even at its slowest: a coordinate or a date is probably wrong.`
    : `\n  No leg asks more than ${CEILING} miles a day: nothing typed wildly wrong. Read the plots for the rest.`);
}
