// "Finished" for the events of the Quest of Erebor (#242, #249): everything `status: animated` asks
// but the recordings, which wait for one session (#243), plus a pace a reader keeps up with muted
// and nobody standing in anybody. Each staging sub-issue adds its event to FINISHED.

import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkAnimated } from '../scripts/content/animated.ts';
import { buildContent } from '../scripts/content/build.ts';
import { expectCrowdsApart } from './helpers/apart.ts';
import { expectCrowdHeights } from './helpers/heights.ts';
import { expectNoCrowding, expectNoMarkingTime, expectNoTiedLoops, expectReadable, type GeneralFighting } from './helpers/scene.ts';

const FINISHED = [
  'unexpected-party', 'bilbo-runs-to-the-green-dragon', 'roast-mutton', 'guests-of-beorn', 'yule-at-beorns',
  'elrond-reads-the-moon-letters', 'return-to-rivendell', 'meeting-in-bree', 'captured-in-goblin-town', 'riddles-in-the-dark', 'gandalf-leaves-the-company', 'rescued-by-the-eagles', 'spiders-of-mirkwood', 'prisoners-of-the-elvenking', 'barrels-out-of-bond', 'welcome-at-lake-town', 'the-secret-door', 'not-at-home', 'bilbo-meets-smaug', 'death-of-smaug',
  'the-gathering-of-the-clouds', 'the-parley-at-the-gate', 'after-the-fire', 'the-arkenstone', 'thorin-is-laid-to-rest', 'thorins-farewell',
  'the-troll-gold', 'battle-of-five-armies', 'the-auction-at-bag-end',
];

/**
 * The standing `fight`s with no moment in them, which may loop (#458). Everything else that strikes
 * is `once`, a keyframe a stroke: see docs/ART.md, "A moment in a clip is done `once`".
 */
const GENERAL: Record<string, GeneralFighting[]> = {
  'roast-mutton': [{ who: ['william', 'bert', 'tom', 'thorin'], from: 0.45, to: 0.84, cues: ['thud'],
    why: 'the trolls grab and bag the dwarves and Thorin lays about with his branch; the thuds are sacks coming down' }],
  'captured-in-goblin-town': [
    { who: ['gandalf'], from: 0.272, to: 0.395, why: 'he keeps goblins off at the cave mouth' },
    { who: ['great-goblin'], from: 0.645, to: 0.705, why: 'he rages' },
  ],
  'spiders-of-mirkwood': [
    { who: ['bilbo'], from: 0.338, to: 0.393, why: 'he keeps the spider off; the stroke that kills it is its own, `once`' },
    { who: ['bilbo'], from: 0.77, to: 0.772, why: 'he waves his arm to call the spiders after him' },
    { who: ['bilbo'], from: 0.882, to: 0.891, why: 'he cuts at the webs when the last cocoon is down' },
    { who: ['balin', 'dwalin', 'fili', 'kili', 'dori', 'nori', 'ori', 'oin', 'gloin', 'bifur', 'bofur', 'bombur'], from: 0.93, to: 0.945,
      why: 'the freed dwarves lay about them' },
  ],
  'the-secret-door': [{ who: ['thorin', 'gloin'], from: 0.87, to: 0.962, cues: ['door', 'rumble'],
    why: 'the key turned in the lock and the long heave at the leaf; the sounds are the leaf giving way' }],
  'death-of-smaug': [{ who: ['bard'], from: 0.33, to: 0.47, cues: ['whoosh', 'splash'],
    why: 'he shoots arrow after arrow; what is heard is the dragon passing and people leaping into the lake' }],
  'the-gathering-of-the-clouds': [{ who: ['dwalin', 'gloin'], from: 0.566, to: 0.639, cues: ['thud', 'crack', 'rumble'],
    why: 'their picks dress stone for the wall, no stroke timed to anything; what is heard is each course going up' }],
  'battle-of-five-armies': [{ who: ['thorin', 'fili', 'kili', 'dwalin', 'balin', 'gloin', 'dori', 'nori', 'bofur', 'bifur', 'ori', 'oin', 'bombur',
    'dain', 'bard', 'thranduil', 'bolg'], from: 0.36, to: 0.834, cues: ['rumble', 'splash', 'clang', 'wings', 'thud'],
    why: 'hours of battle, no blow timed to anything; what is heard is the hosts coming, the wading, the din, the Eagles and the stone that fells Bilbo' }],
};

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const factions = new Map(built.index.factions.map((f) => [f.id, f]));
const modelOf = (id: string) => built.index.characters.find((c) => c.id === id)?.model;

it('lists general fighting only for finished events', () => {
  for (const id of Object.keys(GENERAL)) expect(FINISHED).toContain(id);
});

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
  it('has nobody marching on the spot', () => expectNoMarkingTime(detail));
  it('ties no moment to a looping clip', () => expectNoTiedLoops(detail, GENERAL[id]));
  it('stands its crowds at their people’s height beside whoever is named', () => expectCrowdHeights(detail, factions));
  it('has no two crowds standing in each other', () => expectCrowdsApart(detail, factions));
});
