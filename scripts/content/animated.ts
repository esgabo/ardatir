// Status `animated`: the event is finished, so the build refuses anything a staged event may
// still leave as a placeholder (content/README.md, "Status `animated`"; docs/DESIGN.md §4.3).
// Read and checked for build.ts.

import path from 'node:path';
import type { EventDetail, Lang, Track } from '../../src/data/types.ts';
import { flownFight, samplePose } from '../../src/timeline.ts';
import { clipNames, MODELS_URL } from './models.ts';

/** The audio languages a finished event is recorded in. */
const RECORDED: readonly Lang[] = ['en', 'es'];

/**
 * The actions a figure needs clips for, under each model it wears (`usual`, and its `becomes`
 * list): what each keyframe says, and what the figure plays between keyframes (a move is a walk
 * or a run whatever the keyframe it sets off from says).
 */
function actionsByModel(track: Track, usual: string): Map<string, Set<string>> {
  const segments = [{ t: -Infinity, model: usual }, ...(track.becomes ?? []).map((b) => ({ t: b.t, model: b.model ?? usual }))];
  const byModel = new Map<string, Set<string>>();
  const ks = track.keyframes;
  ks.forEach((k, i) => {
    const from = i === 0 ? 0 : k.t, to = ks[i + 1]?.t ?? 1;
    const own = flownFight(ks, i) ? 'fly-fire' : k.action;
    const actions = [samplePose(track, (from + to) / 2).action as string, ...own ? [own] : []];
    segments.forEach((s, j) => {
      const end = segments[j + 1]?.t ?? Infinity;
      if (from >= end || !(to > s.t || from >= s.t)) return;
      const set = byModel.get(s.model) ?? new Set<string>();
      byModel.set(s.model, set);
      for (const a of actions) set.add(a);
    });
  });
  return byModel;
}

/**
 * Report everything that keeps `event` from being `animated`. `modelOf` is a character's usual
 * model; `stale` the languages whose recording no longer matches (or can't be shown to).
 * `recordings: false` leaves the recordings unasked, for a scene finished before they are made
 * (tests/questOfErebor.finished.test.ts); the build always asks.
 */
export function checkAnimated(
  error: (msg: string) => void, event: EventDetail, modelOf: (characterId: string) => string | undefined,
  stale: ReadonlySet<Lang>, assetsDir: string, options: { recordings?: boolean } = {},
): void {
  const say = (what: string) => error(`status "animated": ${what}`);
  const needs = (what: string) => error(`status "animated" needs ${what}`);
  if (!event.set) needs('a `set`');
  if (!event.light?.length) needs('`light`');
  if (!event.camera?.length) needs('a `camera`');

  for (const track of event.tracks) {
    const model = track.model ?? modelOf(track.characterId);
    if (!model) { needs(`a model for "${track.characterId}" (the track's or the character's)`); continue; }
    for (const [url, actions] of actionsByModel(track, model)) {
      const asset = url.slice(MODELS_URL.length);
      const clips = clipNames(path.join(assetsDir, asset));
      // A rider's riding clips come from their rig's file, and are filled out from their `sit`.
      const ride = actions.has('ride') ? (event.beasts ?? []).find((b) => b.rider === track.characterId)?.ride : undefined;
      if (ride) {
        const shared = clipNames(path.join(assetsDir, ride.slice(MODELS_URL.length)));
        for (const c of ['ride', 'ride-walk']) if (!shared.has(c)) error(`status "animated": "${track.characterId}" rides, and assets/${ride.slice(MODELS_URL.length)} has no "${c}" clip`);
        actions.delete('ride');
        actions.add('sit');
      }
      for (const a of actions) {
        // Fire in flight is shown by a clip of its own, or by a `fight` made in the air (an eagle's).
        const shows = a === 'fly-fire' ? [a, 'fight'] : [a];
        if (!shows.some((c) => clips.has(c))) error(`status "animated": "${track.characterId}" does ${a}, and assets/${asset} has no ${shows.map((c) => `"${c}"`).join(' or ')} clip`);
      }
    }
  }

  // A beast stands and walks, whatever its keyframes say, and flies where they say it does.
  for (const beast of event.beasts ?? []) {
    const wanted = beast.keyframes.some((k) => k.action === 'fly') ? ['idle', 'walk', 'fly'] : ['idle', 'walk'];
    for (const url of new Set([beast.model, ...(beast.becomes ?? []).flatMap((b) => b.model ?? [])])) {
      const asset = url.slice(MODELS_URL.length);
      const clips = clipNames(path.join(assetsDir, asset));
      for (const clip of wanted) if (!clips.has(clip)) say(`beast "${beast.id}" needs a "${clip}" clip in assets/${asset}`);
    }
  }

  if (options.recordings === false) return;
  for (const lang of RECORDED) {
    if (stale.has(lang)) needs(`a current recording in ${lang} (see the warnings or notes on audio/${lang}.yaml)`);
    else if (!event.audioFiles[lang]) needs(`a recording in ${lang}`);
  }
}
