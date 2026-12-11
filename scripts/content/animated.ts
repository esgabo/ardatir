// Status `animated`: the event is finished, so the build refuses anything a staged event may
// still leave as a placeholder (content/README.md, "Status `animated`"; docs/DESIGN.md §4.3).
// Read and checked for build.ts.

import path from 'node:path';
import type { EventDetail, Lang, Track } from '../../src/data/types.ts';
import { samplePose } from '../../src/timeline.ts';
import { clipNames, MODELS_URL } from './models.ts';

/** The audio languages a finished event is recorded in. */
const RECORDED: readonly Lang[] = ['en', 'es'];

/**
 * The actions a figure needs clips for, split between its model and the one it `becomes`:
 * what each keyframe says, and what the figure plays between keyframes (a move is a walk or a
 * run whatever the keyframe it sets off from says).
 */
function actionsByModel(track: Track): [Set<string>, Set<string>] {
  const first = new Set<string>(), second = new Set<string>();
  const turn = track.becomes?.t ?? Infinity;
  const ks = track.keyframes;
  ks.forEach((k, i) => {
    const from = i === 0 ? 0 : k.t, to = ks[i + 1]?.t ?? 1;
    const actions = [samplePose(track, (from + to) / 2).action as string, ...k.action ? [k.action] : []];
    for (const a of actions) {
      if (from < turn) first.add(a);
      if (to > turn || from >= turn) second.add(a);
    }
  });
  return [first, second];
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
  const needs = (what: string) => error(`status "animated" needs ${what}`);
  if (!event.set) needs('a `set`');
  if (!event.light?.length) needs('`light`');
  if (!event.camera?.length) needs('a `camera`');

  for (const track of event.tracks) {
    const model = track.model ?? modelOf(track.characterId);
    if (!model) { needs(`a model for "${track.characterId}" (the track's or the character's)`); continue; }
    actionsByModel(track).forEach((actions, i) => {
      const url = i === 0 ? model : track.becomes?.model;
      if (!url) return;
      const asset = url.slice(MODELS_URL.length);
      const clips = clipNames(path.join(assetsDir, asset));
      for (const a of actions) {
        if (!clips.has(a)) error(`status "animated": "${track.characterId}" does ${a}, and assets/${asset} has no "${a}" clip`);
      }
    });
  }

  if (options.recordings === false) return;
  for (const lang of RECORDED) {
    if (stale.has(lang)) needs(`a current recording in ${lang} (see the warnings or notes on audio/${lang}.yaml)`);
    else if (!event.audioFiles[lang]) needs(`a recording in ${lang}`);
  }
}
