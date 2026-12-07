// npm run content -- show <id>: one thing from the compiled index, said briefly (#96).
// Pure: it reads a built index and returns text; cli.ts does the printing and never writes.

import type { ContentIndex, LocalizedText, Status } from '../../src/data/types.ts';

export interface Thing {
  id: string;
  kind: 'age' | 'character' | 'place' | 'arc' | 'journey' | 'faction' | 'event';
  /** An age's, character's, place's or faction's name; an arc's, journey's or event's title. */
  name: LocalizedText;
  /** Ids of the events it appears in; an event's is its own. */
  events: string[];
  /** An arc's or an event's status (outline, scripted, staged, animated); the other kinds have none. */
  status?: Status;
}

function allThings(index: ContentIndex): Thing[] {
  const { events } = index;
  return [
    ...index.ages.map((a): Thing => ({ id: a.id, kind: 'age', name: a.name, events: events.filter((e) => e.age === a.id).map((e) => e.id) })),
    ...index.characters.map((c): Thing => ({ id: c.id, kind: 'character', name: c.name, events: index.byCharacter[c.id] })),
    ...index.places.map((p): Thing => ({ id: p.id, kind: 'place', name: p.name, events: index.byPlace[p.id] })),
    ...index.arcs.map((a): Thing => ({ id: a.id, kind: 'arc', name: a.title, events: a.events, status: a.status })),
    ...index.journeys.map((j): Thing => ({ id: j.id, kind: 'journey', name: j.title, events: j.events })),
    ...index.factions.map((f): Thing => ({ id: f.id, kind: 'faction', name: f.name, events: index.byFaction[f.id] })),
    ...events.map((e): Thing => ({ id: e.id, kind: 'event', name: e.title, events: [e.id], status: e.status })),
  ];
}

/**
 * Everything this id names, whatever its letter case (ids are all lower case): more than one when,
 * say, a place and an event share it.
 */
export function findThings(index: ContentIndex, id: string): Thing[] {
  const typed = id.toLowerCase();
  return allThings(index).filter((t) => t.id === typed);
}

export function formatThing(t: Thing): string {
  return [
    t.id,
    `  kind:    ${t.kind}`,
    ...(t.status ? [`  status:  ${t.status}`] : []),
    `  English: ${t.name.en}`,
    `  Spanish: ${t.name.es ?? 'no Spanish yet'}`,
    `  events:  ${t.events.join(', ') || 'none'}`,
  ].join('\n');
}

/** Levenshtein distance: the single-character edits that turn one string into the other. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

/**
 * Up to `limit` known ids nearest to a mistyped one. An id the typed one begins with, as whole
 * words (`bilbo` in `bilbo-baginz`), comes first: edit distance alone ranks it behind strangers
 * of a similar length. The rest go by edit distance, ties alphabetical. Letter case is ignored,
 * as in the lookup.
 */
export function closestIds(index: ContentIndex, id: string, limit = 3): string[] {
  const typed = id.toLowerCase();
  return [...new Set(allThings(index).map((t) => t.id))]
    .map((known) => ({ known, begins: typed.startsWith(`${known}-`), d: distance(typed, known) }))
    .sort((a, b) => Number(b.begins) - Number(a.begins) || a.d - b.d || a.known.localeCompare(b.known))
    .slice(0, limit)
    .map((x) => x.known);
}
