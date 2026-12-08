// The URL is the state (docs/DESIGN.md §7). Every view has a route:
//
//   #/event/<id>?t=0.42&follow=bilbo&lang=es   a staged event's stage; any other event's page
//   #/event/<id>?audio=en&lang=es              hear English, read Spanish (audio=off: no voice)
//   #/event/<id>?from=<arc>                     opened from an arc's telling: the way back is offered
//   #/lives?with=tuor,turin&lang=es             character lanes, side by side
//   #/kin/elrond?up=3&down=all&also=aragorn     a family tree, grown and grafted (§3.6)
//   #/time/third-age/3019-03-15?zoom=year       the time cursor at a moment (moment.ts), at a scale
//   #/time/first-age/495   #/time/before-time   a whole year; a timeless age
//   #/time/7050.2                               an axis position (years of the Sun): the day it falls on
//   #/time?from=roast-mutton                    from an event: the timeline offers the way back
//   #/arc/the-fall-of-gondolin?t=0.42            an arc's telling over the map of its age (docs/DESIGN.md §4.10)
//   #/world/middle-earth/third-age/2941?focus=erebor   a map, at a year, framed on a place (docs/DESIGN.md §2, World)
//   #/start                                     the opening over the cosmos (a first visit's welcome)
//   …?perf=1  …?perf=0                          on any of them: the performance readout, on or off for the tab
//
// Links inside the site are plain hrefs built here, so the back button and sharing just work.

import { MAP_IDS, type Lang, type MapId } from './data/types.ts';

export type Route =
  /** `from`: the arc whose telling this was opened from, so the way back to it is offered (docs/DESIGN.md §4.10). */
  | { kind: 'event'; eventId?: string; t?: number; follow?: string; from?: string; lang?: string; audio?: string }
  /** An arc that tells its own story over the map: `t` and the languages behave as an event's. */
  | { kind: 'arc'; id: string; t?: number; lang?: string; audio?: string }
  | { kind: 'lives'; with: string[]; lang?: string }
  /**
   * A map of the world (docs/DESIGN.md §2): `where` is a moment's path as written (parsed by
   * moment.ts; only its year is shown, there is no clock), `focus` a place to frame it on.
   */
  | { kind: 'world'; map: MapId; where?: string; focus?: string; lang?: string }
  /**
   * A family tree (docs/DESIGN.md §3.6): one life at the centre, so many generations each
   * way (a whole number or 'all'; 2 and 2 by default and left out of the URL), and the lines
   * grafted in beside it.
   */
  | { kind: 'kin'; id?: string; up?: Depth; down?: Depth; also: string[]; lang?: string }
  /** `where` is the moment's path as written (parsed by moment.ts); absent: the default moment. */
  | { kind: 'time'; where?: string; zoom?: string; from?: string; lang?: string }
  /** The opening (docs/DESIGN.md §3.5): the Ainulindalë with a few words, then three ways in. */
  | { kind: 'start'; lang?: string };

/** Generations drawn above or below the centre: a whole number, or the whole line. */
export type Depth = number | 'all';

export const DEFAULT_DEPTH = 2;

/** `up=4`, `up=all`; anything else (or nothing) means the default two generations. */
export function parseDepth(v: string | null): Depth | undefined {
  if (v === 'all') return 'all';
  if (v === null || !/^\d{1,2}$/.test(v)) return undefined;
  const n = Number(v);
  return n === DEFAULT_DEPTH ? undefined : n;
}

/** A single id, or nothing: a value that is not one is never carried into a link. */
const idParam = (v: string | null): string | undefined => (v && /^[\w-]+$/.test(v) ? v : undefined);
const idList = (v: string | null) => (v ?? '').split(',').filter((x) => /^[\w-]+$/.test(x));

/**
 * Whether the readout is on: `?perf=1` before the hash or in the hash's query, else what the tab
 * remembers (in-site links don't carry it). `?perf=0` turns it off; the hash has the last word.
 */
export function perfWanted(search: string, hash: string, remembered: boolean): boolean {
  const asked = new URLSearchParams(hash.split('?')[1] ?? '').get('perf') ?? new URLSearchParams(search).get('perf');
  return asked === '1' || (asked !== '0' && remembered);
}

/**
 * The part of the address before the hash, without a `perf=` that no longer holds. In-site links
 * and reloads keep that part, so a `?perf=1` left there would bring back a readout turned off.
 */
export function perfSearch(search: string, wanted: boolean): string {
  const q = new URLSearchParams(search);
  const asked = q.get('perf');
  if (asked === null || (asked === '1') === wanted) return search;
  q.delete('perf');
  const rest = q.toString();
  return rest ? `?${rest}` : '';
}

export function parseRoute(hash = location.hash): Route {
  const [path, query = ''] = hash.replace(/^#/, '').split('?');
  const q = new URLSearchParams(query);
  const lang = q.get('lang') ?? undefined;
  if (/^\/start\/?$/.test(path)) return { kind: 'start', lang };
  if (/^\/lives\/?$/.test(path)) return { kind: 'lives', with: idList(q.get('with')), lang };
  const wm = path.match(/^\/world\/([\w-]+)(?:\/(.*))?$/);
  // An unknown map is no route at all: it falls through to the front door.
  if (wm && (MAP_IDS as readonly string[]).includes(wm[1])) {
    const focus = q.get('focus');
    return {
      kind: 'world', map: wm[1] as MapId, where: wm[2]?.replace(/\/+$/, '') || undefined,
      focus: focus && /^[\w-]+$/.test(focus) ? focus : undefined, lang,
    };
  }
  const km = path.match(/^\/kin(?:\/([\w-]+))?/);
  if (km) return { kind: 'kin', id: km[1], up: parseDepth(q.get('up')), down: parseDepth(q.get('down')), also: idList(q.get('also')), lang };
  const tm = path.match(/^\/time(?:\/(.*))?$/);
  if (tm) {
    const from = q.get('from') ?? undefined;
    return { kind: 'time', where: tm[1]?.replace(/\/+$/, '') || undefined, zoom: q.get('zoom') ?? undefined, from: from && /^[\w-]+$/.test(from) ? from : undefined, lang };
  }
  const tv = q.get('t') === null ? NaN : Number(q.get('t'));
  const t = Number.isFinite(tv) ? Math.min(Math.max(tv, 0), 1) : undefined;
  const am = path.match(/^\/arc\/([\w-]+)/);
  if (am) return { kind: 'arc', id: am[1], t, lang, audio: q.get('audio') ?? undefined };
  const m = path.match(/^\/event\/([\w-]+)/);
  return {
    kind: 'event',
    eventId: m?.[1],
    t,
    follow: q.get('follow') ?? undefined,
    from: idParam(q.get('from')),
    lang,
    audio: q.get('audio') ?? undefined,
  };
}

/** `?a=b&lang=es`, leaving out English (the default) and empty values. */
function query(params: Record<string, string | undefined>, lang: Lang): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  if (lang !== 'en') q.set('lang', lang);
  const s = q.toString().replace(/%2C/g, ','); // keep lists readable: with=tuor,turin
  return s ? `?${s}` : '';
}

export function eventHref(id: string, lang: Lang, params: { t?: string; follow?: string; audio?: string; from?: string } = {}): string {
  return `#/event/${id}${query(params, lang)}`;
}

/** An arc's telling over the map, as an event's link: `t` and the recording heard (`audio`) when asked for. */
export function arcHref(id: string, lang: Lang, params: { t?: string; audio?: string } = {}): string {
  return `#/arc/${id}${query(params, lang)}`;
}

/** Character lanes for these characters, in this order. */
export function livesHref(ids: string[], lang: Lang): string {
  return `#/lives${query({ with: ids.join(',') || undefined }, lang)}`;
}

/**
 * A family tree at this person, grown this far and with these lines grafted in. The default
 * depth (two generations each way) is left out, so the plain tree has a plain URL.
 */
export function kinHref(id: string, lang: Lang, params: { up?: Depth; down?: Depth; also?: string[] } = {}): string {
  const depth = (d: Depth | undefined) => (d === undefined || d === DEFAULT_DEPTH ? undefined : String(d));
  return `#/kin/${id}${query({ up: depth(params.up), down: depth(params.down), also: params.also?.join(',') || undefined }, lang)}`;
}

/** The time cursor at a moment (its readable path, `momentPath` in moment.ts); `zoom` only when not the moment's default scale. */
export function timeHref(where: string | undefined, lang: Lang, params: { zoom?: string; from?: string } = {}): string {
  return `#/time${where ? `/${where}` : ''}${query(params, lang)}`;
}

/** A map, at the year of a moment (its readable path), framed on a place when `focus` names one. */
export function worldHref(map: MapId, where: string | undefined, lang: Lang, params: { focus?: string } = {}): string {
  return `#/world/${map}${where ? `/${where}` : ''}${query(params, lang)}`;
}

/** The opening over the cosmos: the welcome a first visit sees, reopened from the sidebar. */
export function startHref(lang: Lang): string {
  return `#/start${query({}, lang)}`;
}
