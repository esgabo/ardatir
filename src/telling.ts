// What an arc's telling puts on the map at a moment (docs/DESIGN.md §4.10; #140). The telling runs
// on the event machinery, so everything here is a pure function of `t` (0 → 1, narration time) and
// of the arc's own data: a road paints itself between its `from` and `to`, a scene lights at its
// `t` and stays lit, and the roads and diamonds it draws are the arc's, not a year's. The stage
// (worldStage.ts) only draws what is decided here.

import type { LinePoint } from './data/geometry';
import type { ArcDetail, ArcScene, ContentIndex, Faction, Host, LocalizedText, Road as ArcRoad } from './data/types';
import { diamondsAt, roadOf, type Diamond, type Road, type RoadLeg, type Scope } from './worldScope';

/**
 * How much of a road is painted at `t`: nothing before its `from`, the whole of it after its `to`,
 * and a straight line between. A road with no time to paint in (`to` not after `from`) is whole
 * from its `from`.
 */
export function roadPaint(road: Pick<ArcRoad, 'from' | 'to'>, t: number): number {
  if (t < road.from) return 0;
  if (road.to <= road.from) return 1;
  return Math.min(1, (t - road.from) / (road.to - road.from));
}

const length = (path: readonly LinePoint[]): number =>
  path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0);

/**
 * How much of each leg is painted when `paint` of the whole road is: the road is painted at one
 * pace along its length, so a long leg takes longer than a short one and the pen never jumps.
 */
export function legPaint(legs: readonly Pick<RoadLeg, 'path'>[], paint: number): number[] {
  const lens = legs.map((l) => length(l.path));
  const total = lens.reduce((a, b) => a + b, 0);
  let before = 0;
  return lens.map((len) => {
    const done = len > 0 ? Math.min(1, Math.max(0, (paint * total - before) / len)) : paint > 0 ? 1 : 0;
    before += len;
    return done;
  });
}

/** The scenes the telling has reached by `t`: lit from their own `t` on, and lit for good. */
export function litScenes(scenes: readonly ArcScene[], t: number): ReadonlySet<string> {
  return new Set(scenes.filter((s) => s.t <= t).map((s) => s.event));
}

/** A diamond is lit when any of the scenes standing there is. */
export function diamondLit(diamond: Pick<Diamond, 'events'>, lit: ReadonlySet<string>): boolean {
  return diamond.events.some((id) => lit.has(id));
}

/**
 * The roads and diamonds of an arc's telling, in the shape the atlas draws a year's (`Scope`): its
 * `roads` as the journeys' legs on the arc's map, in the order the staging names them, and a
 * diamond for each place one of the arc's own scenes stands in. The year's other scenes are not
 * the telling's and are not on its map.
 */
export function tellingScope(
  arc: Pick<ArcDetail, 'map' | 'events' | 'roads'>,
  index: Pick<ContentIndex, 'journeys' | 'events' | 'places'>,
): Scope {
  const roads: Road[] = [];
  for (const r of arc.roads) {
    const j = index.journeys.find((x) => x.id === r.journey);
    const legs = j ? roadOf(j, index.places, arc.map) : [];
    if (j && legs.length) roads.push({ id: j.id, title: j.title, legs });
  }
  const events = index.events.filter((e) => arc.events.includes(e.id));
  const diamonds = diamondsAt(events, index.places, arc.map, roads);
  return { roads, diamonds, empty: roads.length === 0 && diamonds.length === 0 };
}

/** A host as the stage draws it: who it is, in words, and the colour of its mark. */
export interface HostDraw {
  host: Host;
  name: LocalizedText;
  color: string;
}

/**
 * Who each host of an arc is and what colour it is drawn in (#141): a faction's own name and banner
 * colour, so the map, the battle pages and the time cursor say the same words, or the `label` and
 * `color` of a host that is no side. The colours are the banners' own, placeholders until the map's
 * palette is picked (#143).
 */
export function hostDraws(hosts: readonly Host[], factions: readonly Pick<Faction, 'id' | 'name' | 'color'>[]): HostDraw[] {
  return hosts.map((host) => {
    const f = host.faction ? factions.find((x) => x.id === host.faction) : undefined;
    return { host, name: host.label ?? f?.name ?? { en: host.faction ?? '' }, color: host.color ?? f?.color ?? '#cccccc' };
  });
}
