// What the world view tells at a year (docs/DESIGN.md §2, World; #138): the journeys that run
// through it, drawn as roads of legs with the ones we have told marked, and a diamond for each
// place a scene of the year stands in. Pure — the stage draws what this decides, and a test holds
// the rules without a renderer. Units are the map's (ten miles), as in docs/MAP.md.

import { nearestOnLine, type LinePoint } from './data/geometry';
import { EPS, overlaps } from './data/calendar';
import type { ContentIndex, EventSummary, Journey, LocalizedText, MapId, Place, PlacePoint, Span } from './data/types';

/** A place's entry on the map being drawn (a place can be on several maps, or none). */
const pointOn = (place: Pick<Place, 'map'> | undefined, map: MapId): PlacePoint | undefined => place?.map?.find((m) => m.on === map);

/** One stretch of a road: from one stop to the next. */
export interface RoadLeg {
  journey: string;
  /** The place ids it runs between, as the journey names them. */
  from: string;
  to: string;
  /** Where it runs, as `[x, z]` points: its two stops, and the point of a long place's course it passes through. */
  path: LinePoint[];
  /** The stop it arrives at has a scene of ours: a stretch of road we have walked, not one left plain. */
  told: boolean;
}

/** A journey as the map draws it. */
export interface Road { id: string; title: LocalizedText; legs: RoadLeg[] }

/** A place where scenes of the year stand: one mark however many there are. */
export interface Diamond {
  place: string;
  x: number;
  z: number;
  /** The scenes, in story order. */
  events: string[];
  /** At least one of them can be watched (it has a stage); otherwise it is a page only. */
  watchable: boolean;
}

/** Everything a year puts on a map. */
export interface Scope {
  roads: Road[];
  diamonds: Diamond[];
  /** Nothing of ours to draw: the map is told so, in one quiet line. */
  empty: boolean;
}

/**
 * A journey as legs between its stops, on one map. A stop on another map, or on none, breaks the
 * road there: nothing is drawn across the gap (a straight line over a country we have not placed is
 * a claim nobody made). A journey with fewer than two stops on the map is not drawn at all.
 *
 * A stop at a long place (a forest, a range, a river) is passed through at the point of its course
 * nearest where the road came from, not at the place's anchor — the anchor is the middle of the
 * place, and a road to the Forest Gate and on to the Elvenking would dip south to Mirkwood's heart
 * and back (review of #136). With nothing before it the road leaves from the point nearest the next stop.
 */
export function roadOf(journey: Pick<Journey, 'id' | 'waypoints'>, places: readonly Pick<Place, 'id' | 'map'>[], map: MapId): RoadLeg[] {
  const stops = journey.waypoints.map((w) => ({ place: w.place, at: pointOn(places.find((p) => p.id === w.place), map) }));
  const points: (LinePoint | undefined)[] = stops.map((s) => (s.at && !s.at.line ? [s.at.x, s.at.z] : undefined));
  // A long place is resolved from the stop before it, else the one after (anchors of point places, or an already resolved course point).
  stops.forEach((s, i) => {
    if (!s.at?.line) return;
    const near = points[i - 1] ?? (stops[i + 1]?.at && (points[i + 1] ?? [stops[i + 1].at!.x, stops[i + 1].at!.z]));
    points[i] = near ? nearestOnLine(near[0], near[1], s.at.line) : [s.at.x, s.at.z];
  });
  const legs: RoadLeg[] = [];
  for (let i = 1; i < stops.length; i++) {
    const a = points[i - 1], b = points[i];
    if (!a || !b || (a[0] === b[0] && a[1] === b[1])) continue;
    legs.push({ journey: journey.id, from: stops[i - 1].place, to: stops[i].place, path: [a, b], told: !!journey.waypoints[i].event });
  }
  return legs;
}

/**
 * One diamond for each place the events stand in, on the map; a scene with no place, or at a place the map does not hold, has none.
 * A diamond stands on its place's anchor, except at a long place (a forest, a range, a river), whose anchor is its middle:
 * there it stands where a road of the scene's own journeys passes through the place (`roadOf`), which is where the scene
 * happens on that road — the Spiders of Mirkwood are by the elf-path, not two hundred miles south of it. With no road to
 * go by, the anchor.
 */
export function diamondsAt(events: readonly (Pick<EventSummary, 'id' | 'place' | 'stage'> & { journeys?: string[] })[], places: readonly Pick<Place, 'id' | 'map'>[], map: MapId, roads: readonly Road[] = []): Diamond[] {
  const byPlace = new Map<string, Diamond>();
  for (const e of events) {
    if (!e.place) continue;
    let d = byPlace.get(e.place);
    if (!d) {
      const at = pointOn(places.find((p) => p.id === e.place), map);
      if (!at) continue;
      const on = at.line ? roadPoint(roads, e.place, e.journeys) : undefined;
      d = { place: e.place, x: on?.[0] ?? at.x, z: on?.[1] ?? at.z, events: [], watchable: false };
      byPlace.set(e.place, d);
    }
    d.events.push(e.id);
    if (e.stage) d.watchable = true;
  }
  return [...byPlace.values()];
}

/** Where a road of these journeys (any, when none is named) passes through a place: the end of a leg that arrives there, else the start of one that leaves. */
function roadPoint(roads: readonly Road[], place: string, journeys?: readonly string[]): LinePoint | undefined {
  const mine = roads.filter((r) => !journeys?.length || journeys.includes(r.id));
  for (const r of mine) for (const l of r.legs) if (l.to === place) return l.path[l.path.length - 1];
  for (const r of mine) for (const l of r.legs) if (l.from === place) return l.path[0];
  return undefined;
}

/** The journeys and scenes of a window of the axis (the year of the moment), on a map: a journey runs through the year when its span does; a scene stands in it when its whole range can (see below). */
export function scopeAt(index: Pick<ContentIndex, 'journeys' | 'events' | 'places'>, map: MapId, window: Span): Scope {
  const roads: Road[] = [];
  for (const j of index.journeys) {
    if (!j.span || !overlaps(j.span, window)) continue;
    const legs = roadOf(j, index.places, map);
    if (legs.length) roads.push({ id: j.id, title: j.title, legs });
  }
  // A scene is in a year when its honest range touches it and is no longer than it: a range of centuries
  // (the Bombadil poems) says nothing of this year, and picking one inside it would be a guess shown as a date.
  const events = index.events.filter((e) => e.span && overlaps(e.span, window) && e.span.to - e.span.from <= window.to - window.from + EPS);
  const diamonds = diamondsAt(events, index.places, map, roads);
  return { roads, diamonds, empty: roads.length === 0 && diamonds.length === 0 };
}

/** A leg's identity whichever way it is walked: two roads that go the same way over the same ground are one strand. */
const legKey = (l: Pick<RoadLeg, 'from' | 'to'>): string => (l.from < l.to ? `${l.from}|${l.to}` : `${l.to}|${l.from}`);

/** A stretch of ground more than one road walks (or one, alone): drawn side by side where it is shared, so where companies part is seen. */
export interface Strand { key: string; from: string; to: string; journeys: string[] }

/** Every leg of the roads, grouped by the ground it covers, in the order the roads and legs come. */
export function strands(roads: readonly Road[]): Strand[] {
  const byKey = new Map<string, Strand>();
  for (const r of roads) {
    for (const l of r.legs) {
      const k = legKey(l);
      const s = byKey.get(k) ?? { key: k, from: l.from, to: l.to, journeys: [] };
      if (!s.journeys.includes(r.id)) s.journeys.push(r.id);
      byKey.set(k, s);
    }
  }
  return [...byKey.values()];
}

/** Where a road lies across a strand of `count` roads: its slot, centred on the leg (−1, 0, 1 for three). */
export function strandSlot(count: number, index: number): number {
  return index - (count - 1) / 2;
}

/** The key of the strand a leg belongs to. */
export const strandOf = legKey;

/** The box that holds everything a year draws (roads and diamonds), in map units; nothing for an empty scope. */
export function scopeBounds(scope: Pick<Scope, 'roads' | 'diamonds'>): { x0: number; x1: number; z0: number; z1: number } | undefined {
  const pts: LinePoint[] = [...scope.roads.flatMap((r) => r.legs.flatMap((l) => l.path)), ...scope.diamonds.map((d): LinePoint => [d.x, d.z])];
  if (!pts.length) return undefined;
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}
