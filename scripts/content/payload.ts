// What a visitor downloads to watch one staged event, beyond the site itself: its set, the models
// its figures wear and its recordings, each with its size on disk. build.ts writes it into
// public/data/events/<id>.json (`EventDetail.payload`), for `npm run budget` (scripts/budget.ts)
// and for a loading card to show honest progress (#30).

import type { Character, EventDetail, PayloadFile } from '../../src/data/types.ts';

export type { PayloadFile };

/**
 * Every file the event can fetch, each once: the set, its crowds' figures, the models its tracks use (a track's own,
 * else its character's, and every `becomes` model: the same choice scene/dioramaStage.ts makes), its
 * beasts' (theirs too, and their riders' riding clips), then
 * the recording of each language. `modelOf` gives a character's usual model, `sizeOf` the bytes of
 * a file the build publishes.
 */
export function eventPayload(
  event: Pick<EventDetail, 'set' | 'tracks' | 'beasts' | 'crowd' | 'audioFiles'>,
  modelOf: (characterId: string) => Character['model'],
  sizeOf: (src: string) => number,
): PayloadFile[] {
  const files = new Map<string, PayloadFile['kind']>();
  if (event.set) files.set(event.set, 'set');
  if (event.crowd) files.set(event.crowd, 'model');
  for (const t of event.tracks) {
    for (const src of [t.model ?? modelOf(t.characterId), ...(t.becomes ?? []).map((b) => b.model)]) if (src) files.set(src, 'model');
  }
  for (const b of event.beasts ?? []) {
    for (const src of [b.model, ...(b.becomes ?? []).map((v) => v.model), b.ride]) if (src) files.set(src, 'model');
  }
  for (const rec of Object.values(event.audioFiles)) files.set(rec.src, 'recording');
  return [...files].map(([src, kind]) => ({ src, bytes: sizeOf(src), kind }));
}
