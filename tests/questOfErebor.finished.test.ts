// "Finished" for the events of the Quest of Erebor (#242, #249): everything `status: animated` asks
// but the recordings, which wait for one session (#243), plus a pace a reader keeps up with muted
// and nobody standing in anybody. Each staging sub-issue adds its event to FINISHED.

import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkAnimated } from '../scripts/content/animated.ts';
import { buildContent } from '../scripts/content/build.ts';
import { expectNoCrowding, expectReadable } from './helpers/scene.ts';

const FINISHED = [
  'unexpected-party', 'bilbo-runs-to-the-green-dragon', 'roast-mutton', 'guests-of-beorn', 'yule-at-beorns',
  'elrond-reads-the-moon-letters', 'return-to-rivendell', 'meeting-in-bree', 'captured-in-goblin-town', 'riddles-in-the-dark', 'gandalf-leaves-the-company', 'rescued-by-the-eagles', 'spiders-of-mirkwood', 'prisoners-of-the-elvenking', 'barrels-out-of-bond', 'welcome-at-lake-town', 'the-secret-door', 'not-at-home', 'bilbo-meets-smaug',
  'the-gathering-of-the-clouds',
];

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const modelOf = (id: string) => built.index.characters.find((c) => c.id === id)?.model;

describe.each(FINISHED)('%s is finished but for its recordings', (id) => {
  const detail = built.details.find((d) => d.id === id)!;

  it('is a staged event of the arc', () => {
    expect(detail?.arcs).toContain('the-quest-of-erebor');
  });

  it('has everything `animated` asks but recordings', () => {
    const problems: string[] = [];
    checkAnimated((m) => problems.push(m), detail, modelOf, new Set(), path.join(root, 'assets'), { recordings: false });
    expect(problems).toEqual([]);
  });

  it('can be read muted', () => expectReadable(detail));
  it('has nobody standing in anybody', () => expectNoCrowding(detail));
});
