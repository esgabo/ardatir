// How the world view looks at a map: where it frames, which names it shows, how big a pin is.
// Pure, so a test can hold the policy without a renderer (the stage that uses it is worldStage.ts).
// Units are the map's (ten miles); a width is the side of the square of ground the view holds.

import type { MapGeography, MapId, Place, PlacePoint } from '../data/types';
import type { Framing } from './framing';
import { boundsOf } from './mapTerrain';

/** A place's entry on the map being drawn: a place can be on several (the Blue Mountains), or on none. */
export function mapPoint(place: Pick<Place, 'map'>, map: MapId): PlacePoint | undefined {
  return place.map?.find((m) => m.on === map);
}

/** A region (round, or long along a course) is named whatever the zoom; a single place only once the view has come in. */
export const isRegion = (p: PlacePoint): boolean => p.radius !== undefined || !!p.line;

/** The whole map: its centre, on a square wide enough for the longer side (the camera holds both ways). */
export function wholeMapFraming(geo: MapGeography): Framing {
  const b = boundsOf(geo, 0);
  return { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, width: Math.max(b.x1 - b.x0, b.z1 - b.z0) + 2 };
}

/** About a hundred and sixty miles of country round a place standing on its own: enough to see which road it is on. */
const POINT_WIDTH = 16;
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
 * How big a pin is drawn at this camera zoom, as a multiple of its size at zoom 1. A pin of fixed
 * size would be a speck over the whole map and a tower over one valley: it grows as the view
 * pulls back, though not as fast as the view does, so it still reads as standing on the ground.
 */
export function pinScale(zoom: number): number {
  return Math.min(3, Math.max(0.4, 0.9 * Math.pow(Math.max(zoom, 1e-6), -0.6)));
}

/** A name competing for room on the screen: where its centre is (pixels) and how big it draws. */
export interface NameBox { id: string; x: number; y: number; w: number; h: number; priority: number }

/**
 * Which names fit. The most important goes first and keeps its place; a name that would overlap
 * one already kept is left out until the view comes in far enough to give it room, so the map
 * never turns into a pile of letters but every name is there for whoever zooms. Equal priorities
 * keep the order they were given, so the same view always shows the same names.
 */
export function fitNames(boxes: readonly NameBox[], pad = 4): Set<string> {
  const kept: NameBox[] = [];
  const order = boxes.map((b, i) => ({ b, i })).sort((a, c) => c.b.priority - a.b.priority || a.i - c.i);
  for (const { b } of order) {
    const clash = kept.some((k) => Math.abs(k.x - b.x) < (k.w + b.w) / 2 + pad && Math.abs(k.y - b.y) < (k.h + b.h) / 2 + pad);
    if (!clash) kept.push(b);
  }
  return new Set(kept.map((k) => k.id));
}
