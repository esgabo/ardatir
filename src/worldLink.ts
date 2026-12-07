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

/** The path of a moment's year: the atlas has no clock, so a day or a season is only ever the year it falls in. */
export function yearOf(m: Moment): string | undefined {
  return m.date ? momentPath({ age: m.age, date: { age: m.age, year: m.date.year }, precision: 'year' }) : undefined;
}

/** The map, year and place of an event: nothing when its place is on no map (or on one that has not been drawn). */
export function worldLinkFor(e: Pick<EventSummary, 'age' | 'when' | 'place'>, ctx: WorldContext): WorldTarget | undefined {
  const place = e.place ? ctx.places.find((p) => p.id === e.place) : undefined;
  const entry = place?.map?.find((m) => ctx.maps.includes(m.on));
  if (!place || !entry) return undefined;
  return { map: entry.on, where: yearOf(momentOfEvent(e, ctx.ages)), focus: place.id };
}

/** With no event to start from: Middle-earth in the default moment's year, unframed. */
export function defaultWorld(ctx: WorldContext): WorldTarget | undefined {
  const map = (['middle-earth'] as const).find((m) => ctx.maps.includes(m)) ?? ctx.maps[0];
  const m = parseMoment(DEFAULT_MOMENT, ctx.ages);
  return map ? { map, where: m && yearOf(m) } : undefined;
}
