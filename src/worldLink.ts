// Where the World button opens (docs/DESIGN.md §2, World): the map, the year and the place an
// event gives, or the default moment's. Pure; main.ts only turns the answer into a link.

import type { Age, EventSummary, MapId, Place } from './data/types';
import { DEFAULT_MOMENT, momentOfEvent, momentPath, parseMoment, type Moment } from './moment';

/** What a link needs: the places (with their `map:`), the maps that are drawn, the ages. */
export interface WorldContext {
  places: Pick<Place, 'id' | 'map'>[];
  /** The maps there is a geography for: a place on another map is on a map nobody has drawn yet. */
  maps: readonly MapId[];
  ages: Pick<Age, 'id' | 'axis'>[];
}

export interface WorldTarget { map: MapId; where?: string; focus?: string }

/**
 * The maps an age is told on, most likely first (docs/MAP.md): Beleriand is the First Age's and the
 * Years' (what lies beyond it, Aman, has its own); Middle-earth is every age after. Ages that are
 * outside the world (before it, and what is foretold) are on no map.
 */
const AGE_MAPS: Record<string, readonly MapId[]> = {
  'years-of-the-lamps': ['beleriand', 'aman', 'middle-earth'],
  'years-of-the-trees': ['beleriand', 'aman', 'middle-earth'],
  'first-age': ['beleriand', 'aman', 'middle-earth'],
  'second-age': ['middle-earth', 'numenor', 'aman'],
  'third-age': ['middle-earth', 'aman', 'numenor'],
  'fourth-age': ['middle-earth', 'aman', 'numenor'],
};

/**
 * The map to read a place on in an age: the first of the age's maps the place is on, else (a
 * drowned land seen from a later age) the first map it is on at all. Only maps in `drawn` count
 * when given. Nothing for a place on no map.
 */
export function mapFor(place: Pick<Place, 'map'>, age: string, drawn?: readonly MapId[]): MapId | undefined {
  const on = (place.map ?? []).map((m) => m.on).filter((m) => !drawn || drawn.includes(m));
  return (AGE_MAPS[age] ?? []).find((m) => on.includes(m)) ?? on[0];
}

/**
 * The map a moment of an age is read on, when there is no place to say (docs/MAP.md): Beleriand for
 * the First Age and the Years of the Trees, Middle-earth for the three after. Never another age's
 * coast as a fallback, and none for the Years of the Lamps, whose land had a shape no map of ours
 * draws, nor for the timeless ages: a missing map is a missing link, not a wrong picture.
 */
const MOMENT_MAP: Record<string, MapId> = {
  'years-of-the-trees': 'beleriand',
  'first-age': 'beleriand',
  'second-age': 'middle-earth',
  'third-age': 'middle-earth',
  'fourth-age': 'middle-earth',
};

export function mapForAge(age: string, drawn: readonly MapId[]): MapId | undefined {
  const m = MOMENT_MAP[age];
  return m && drawn.includes(m) ? m : undefined;
}

/** The path of a moment's year: the atlas has no clock, so a day or a season is only ever the year it falls in. */
export function yearOf(m: Moment): string | undefined {
  return m.date ? momentPath({ age: m.age, date: { age: m.age, year: m.date.year }, precision: 'year' }) : undefined;
}

/** The map, year and place of an event: nothing when its place is on no map (or on one that has not been drawn). */
export function worldLinkFor(e: Pick<EventSummary, 'age' | 'when' | 'place'>, ctx: WorldContext): WorldTarget | undefined {
  const place = e.place ? ctx.places.find((p) => p.id === e.place) : undefined;
  const map = place && mapFor(place, e.age, ctx.maps);
  if (!place || !map) return undefined;
  return { map, where: yearOf(momentOfEvent(e, ctx.ages)), focus: place.id };
}

/** With no event to start from: Middle-earth in the default moment's year, unframed. */
export function defaultWorld(ctx: WorldContext): WorldTarget | undefined {
  const map = (['middle-earth'] as const).find((m) => ctx.maps.includes(m)) ?? ctx.maps[0];
  const m = parseMoment(DEFAULT_MOMENT, ctx.ages);
  return map ? { map, where: m && yearOf(m) } : undefined;
}

/** "On the map →" for a place: its first story's map and year, framed on it. Nothing when it has none or is on no drawn map. */
export function onTheMapFor(placeId: string, events: readonly Pick<EventSummary, 'age' | 'when' | 'place'>[], ctx: WorldContext): WorldTarget | undefined {
  const first = events.find((e) => e.place === placeId);
  return first && worldLinkFor(first, ctx);
}

/** "See this moment on the map →": the age's map at the moment's year, unframed. Nothing for a timeless age. */
export function momentOnTheMap(m: Moment, drawn: readonly MapId[]): WorldTarget | undefined {
  const map = m.date ? mapForAge(m.age, drawn) : undefined;
  return map ? { map, where: yearOf(m) } : undefined;
}
