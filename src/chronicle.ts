// Loads the generated content (public/data/, built from content/ by scripts/content).
// The index loads once at startup; each playable event's detail loads when opened, and a
// scripted event's narration (to read as text) when its page opens.

import type { ArcDetail, Character, ContentIndex, EventDetail, EventScript, EventSummary, MapGeography, MapId } from './data/types';

const base = import.meta.env.BASE_URL + 'data/';

export let index: ContentIndex;
export let characterMap = new Map<string, Character>();

export async function loadIndex(): Promise<ContentIndex> {
  const res = await fetch(base + 'index.json');
  if (!res.ok) throw new Error(`content index missing (${res.status}); run npm run content`);
  index = (await res.json()) as ContentIndex;
  characterMap = new Map(index.characters.map((c) => [c.id, c]));
  return index;
}

/** Events that can be played (they have staging). */
export function playable(): EventSummary[] {
  return index.events.filter((e) => e.stage);
}

const cache = new Map<string, Promise<EventDetail>>();

/** Load a playable event; falls back to the first playable one. */
export function loadEvent(id: string | undefined): Promise<EventDetail> {
  const target = index.events.find((e) => e.id === id && e.stage) ?? playable()[0];
  let p = cache.get(target.id);
  if (!p) {
    p = fetch(`${base}events/${target.id}.json`).then((r) => {
      if (!r.ok) throw new Error(`event ${target.id} missing (${r.status})`);
      return r.json() as Promise<EventDetail>;
    });
    p.catch(() => cache.delete(target.id)); // a failed fetch can be retried
    cache.set(target.id, p);
  }
  return p;
}

const arcCache = new Map<string, Promise<ArcDetail>>();

/** Load an arc's telling (data/arcs/<id>.json): only the arcs that tell have one. */
export function loadArc(id: string): Promise<ArcDetail> {
  let p = arcCache.get(id);
  if (!p) {
    p = fetch(`${base}arcs/${id}.json`).then((r) => {
      if (!r.ok) throw new Error(`arc ${id} missing (${r.status})`);
      return r.json() as Promise<ArcDetail>;
    });
    p.catch(() => arcCache.delete(id));
    arcCache.set(id, p);
  }
  return p;
}

const mapCache = new Map<string, Promise<MapGeography>>();

/** Load a map's geography (data/maps/<id>.json): the land and water the world stage builds its terrain from. */
export function loadMap(id: MapId): Promise<MapGeography> {
  let p = mapCache.get(id);
  if (!p) {
    p = fetch(`${base}maps/${id}.json`).then((r) => {
      if (!r.ok) throw new Error(`map ${id} missing (${r.status})`);
      return r.json() as Promise<MapGeography>;
    });
    p.catch(() => mapCache.delete(id));
    mapCache.set(id, p);
  }
  return p;
}

const scripts = new Map<string, Promise<EventScript>>();

/** The narration of an event that has one (status scripted or later), to read as text. */
export function loadScript(id: string): Promise<EventScript> {
  let p = scripts.get(id);
  if (!p) {
    p = fetch(`${base}scripts/${id}.json`).then((r) => {
      if (!r.ok) throw new Error(`script ${id} missing (${r.status})`);
      return r.json() as Promise<EventScript>;
    });
    p.catch(() => scripts.delete(id));
    scripts.set(id, p);
  }
  return p;
}

export const eventById = (id: string): EventSummary | undefined => index.events.find((e) => e.id === id);

/**
 * Has this character a family a tree could draw (docs/DESIGN.md §3.6)? Asked by every way in
 * — the sidebar, an event page, the stage's selection card — so it lives here, beside the
 * index, and not in the tree's own chunk: a *See their family →* that opened on nothing would
 * be worse than no link.
 */
export function hasFamily(id: string): boolean {
  const f = index.family?.[id];
  if (!f) return false;
  return !!(f.parents.length || f.children.length || f.spouses.length || f.betrothed.length || f.siblings.length || f.kin.length);
}
