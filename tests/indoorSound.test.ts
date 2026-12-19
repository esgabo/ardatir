// What a scene of the Quest of Erebor sounds like fits where it happens (#477): a scene inside the
// Mountain does not play its outdoor slopes, and one out of doors does not play a room with a fire.
// The place says so unless the staging names its own scape (`scape`, src/sound/scape.ts), or a
// list of them over `t` where one scene goes from out of doors to the hearth (#493).

import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build';
import type { EventDetail } from '../src/data/types';
import { lightAt } from '../src/scene/lighting';
import { heard, SCAPES, scapeAt } from '../src/sound/scape';

const root = path.resolve(import.meta.dirname, '..');
const { details } = buildContent(path.join(root, 'content'));
const scene = (id: string) => details.find((d) => d.id === id) as EventDetail;

describe('the sound of a scene fits where it happens', () => {
  it.each([
    // inside the Mountain: the treasure hall and Thorin's tomb
    ['bilbo-meets-smaug', 'cave'],
    ['not-at-home', 'cave'],
    ['thorin-is-laid-to-rest', 'cave'],
    // out of doors, in places whose own sound is a room with a fire
    ['bilbo-runs-to-the-green-dragon', 'shire'],
  ])('%s sounds like %s', (id, scape) => {
    for (const t of [0, 0.5, 1]) expect(scapeAt(scene(id).place, scene(id).scape, t)).toBe(SCAPES[scape]);
  });
});

describe('the auction at Bag End ends by the lit hearth (#493)', () => {
  const auction = scene('the-auction-at-bag-end');
  const bed = (t: number) => scapeAt(auction.place, auction.scape, t);
  const at = (t: number) => heard(bed(t), lightAt(auction.light, t));

  it('sounds as it did while the sale goes on, with no fire', () => {
    for (let i = 0; i <= 820; i += 5) {
      const t = i / 1000;
      expect(bed(t), `t ${t}`).toEqual(SCAPES.shire);
      expect(at(t).fire, `t ${t}`).toBe(0);
    }
  });

  it('crackles softly indoors, the outdoor sounds lowered, as the other indoor passages do', () => {
    for (let i = 890; i <= 1000; i += 5) expect(bed(i / 1000), `t ${i / 1000}`).toEqual(SCAPES.hall);
    expect(at(1).fire).toBe(SCAPES.hall!.fire);
    for (const layer of ['wind', 'leaves', 'night', 'water'] as const) expect(at(1)[layer], layer).toBeLessThan(heard(SCAPES.shire!, lightAt(auction.light, 1))[layer]);
  });

  it('comes in with the firelight, without a jump', () => {
    for (let i = 800; i < 900; i++) {
      const [a, b] = [at(i / 1000), at((i + 1) / 1000)];
      expect(Math.abs(b.fire - a.fire), `t ${i / 1000}`).toBeLessThan(0.02);
    }
    expect(at(0.855).fire).toBeGreaterThan(0);
    expect(at(0.855).fire).toBeLessThan(at(1).fire);
  });
});

describe('no other scene’s sound changes (#493)', () => {
  it('these are the only scenes that name their own sound, and these are the names', () => {
    const named = Object.fromEntries(details.filter((d) => d.scape !== undefined && d.id !== 'the-auction-at-bag-end').map((d) => [d.id, d.scape]));
    expect(named).toEqual({
      'bilbo-meets-smaug': 'cave',
      'not-at-home': 'cave',
      'thorin-is-laid-to-rest': 'cave',
      'bilbo-runs-to-the-green-dragon': 'shire',
      'the-troll-gold': 'cold-camp',
    });
  });
});
