// Walkers against what the kits built, with their sides (#365). #309's item 2 followed each figure's
// middle, so a body 0.2–0.45 wide could pass a wall, a bench or a gate post through its shoulder
// unnoticed. Here every walk in every kit scene is held to its drawn model, and whatever is left in
// the kit is named below, each looked at on the built site (docs/ART.md, "Lessons from the clip
// moments"). An allowance is a spot, a finish and a depth: something new, or deeper, fails.
//
// Not measured (tests/helpers/walls.ts): the last step onto a seat or bed and the first off it, a
// climb, flight and riding, anything below a hand's height (the ground's own tests), growing things,
// lids and doors, and crowds and ponies, which are not tracks.

import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { type Hit, loadSolids, walkContacts, type KitSolids } from './helpers/walls.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

/** As far as a walking body may go into the kit unremarked, in tile units (a dwarf is about 0.55 wide). */
const BRUSH = 0.15;
/** Moments of each event: about one in 0.1 units of a walk. */
const SAMPLES = 1000;

interface Allowance {
  event: string;
  /** The kit's finishes; all of them if absent. */
  of?: string[];
  /** The figure; anybody if absent. */
  who?: string;
  /** The spot: the walker's middle within `within` of it. Anywhere on the tile if absent. */
  at?: [x: number, z: number];
  within?: number;
  /** As deep as it may be. */
  depth: number;
  why: string;
  /** The scene is being recomposed, so the allowance need not still be used. */
  until?: string;
}

const ALLOWED: Allowance[] = [
  // Doorways narrower than who goes through them: the frame is drawn over a shoulder, as it would be.
  { event: 'unexpected-party', who: 'gandalf', of: ['soot', 'plaster'], at: [-1.1, -2.36], within: 0.2, depth: 0.8, why: 'a wizard through the round inner door of a hobbit-hole' },
  { event: 'unexpected-party', of: ['soot'], at: [-1.1, -2.36], within: 0.2, depth: 0.35, why: 'dwarves through the round inner door, hidden by its frame' },
  { event: 'welcome-at-lake-town', of: ['painted'], at: [-3.4, 0.33], within: 0.2, depth: 0.2, why: 'the doorpost of the hall, hidden by it' },
  // The gate and the table end show only zoomed in, and a longer way round would break the walkers' pace or spacing.
  { event: 'unexpected-party', who: 'gandalf', of: ['wood_light'], at: [-0.6, 2.7], within: 0.2, depth: 0.8, why: 'the wizard and his staff through the half-open garden gate, mostly behind his robe' },
  { event: 'unexpected-party', of: ['wood_light'], at: [-0.6, 2.7], within: 0.2, depth: 0.35, why: 'the half-open garden gate, under the caption as the company arrives' },

  // Furniture passed close: it covers the walker as it would if they had gone behind it.
  { event: 'unexpected-party', of: ['wood', 'wood_dark'], at: [-1.3, -5.2], within: 1, depth: 0.35, why: 'finding seats among the stools and chairs of the parlour' },
  { event: 'guests-of-beorn', who: 'bilbo', of: ['plank_b'], at: [-1.06, -4.85], within: 0.25, depth: 0.5, why: 'half a second stepping behind the table end to the back bench' },
  { event: 'guests-of-beorn', of: ['plank_a', 'plank_b'], at: [-1.08, -4.35], within: 0.75, depth: 0.3, why: 'the way between the stools and the ends of the table and bench is narrower than a dwarf: they read as walking behind them' },
  { event: 'guests-of-beorn', of: ['oak_log', 'oak_log_dark'], depth: 0.3, why: 'the log walls, which the dwarves are drawn in front of as they file along the back of the hall' },
  { event: 'guests-of-beorn', who: 'beorn', at: [2.35, -2.95], within: 1.15, depth: 0.5, why: 'Beorn, broader than the way round his high seat and woodpile, behind the front wall from the camera' },
  { event: 'welcome-at-lake-town', who: 'kili', of: ['painted'], at: [3.25, 1.82], within: 0.2, depth: 0.3, why: 'the end of the high table, which is drawn in front of him' },

  // Low or thin things, gone by in under a second and small at the scene's own framing.
  { event: 'roast-mutton', who: 'william', of: ['bark', 'wood_light'], at: [-1.98, 0.1], within: 0.45, depth: 0.5, why: "a troll's shin past a knee-high stump" },
  { event: 'roast-mutton', who: 'gandalf', of: ['bark', 'wood_light'], at: [-2.07, -0.41], within: 0.38, depth: 0.75, why: 'half a second past the stump, which he reads as passing behind' },
  { event: 'roast-mutton', who: 'bert', of: ['bark'], at: [2, -0.18], within: 0.3, depth: 0.35, why: "a troll's shin past a stump" },
  { event: 'roast-mutton', who: 'tom', of: ['bark'], at: [2.27, 1.6], within: 0.3, depth: 0.4, why: "a troll's shin past a stump" },
  { event: 'roast-mutton', who: 'william', of: ['iron', 'wood_dark', 'mutton'], at: [-1.85, 1.38], within: 0.65, depth: 0.45, why: 'the troll stands into the spit he is tending' },
  { event: 'roast-mutton', who: 'thorin', of: ['bark'], at: [-3.65, 1.85], within: 0.3, depth: 0.3, why: 'a tree trunk at the edge of the clearing, in front of him' },
  { event: 'roast-mutton', who: 'ori', of: ['wood_dark'], at: [-1.67, 2.9], within: 0.3, depth: 0.25, why: 'firewood at ankle to knee height' },
  { event: 'roast-mutton', who: 'bombur', of: ['rock_dark'], at: [-4.45, 4.6], within: 0.3, depth: 0.25, why: 'a rock at the edge of the clearing' },
  { event: 'elrond-reads-the-moon-letters', who: 'elrond', of: ['pale_stone_dark'], at: [-0.85, -1.48], within: 0.35, depth: 0.35, why: 'the cap of a pedestal, which he reads as passing behind' },
  { event: 'captured-in-goblin-town', of: ['pine'], at: [5.2, 6.4], within: 0.3, depth: 0.35, why: 'the bent pine on the lip, its boughs drawn in front of them' },
  { event: 'captured-in-goblin-town', of: ['granite_dark'], at: [6.9, 4.1], within: 0.4, depth: 0.3, why: 'a rock by the mouth of the cave, in the dark' },
  { event: 'riddles-in-the-dark', who: 'gollum', of: ['painted'], at: [-4.15, 3.6], within: 0.3, depth: 0.25, why: 'Gollum clambering about his own rock' },
  { event: 'prisoners-of-the-elvenking', who: 'gloin', of: ['hall_stone'], at: [-4.13, 6.16], within: 0.3, depth: 0.2, why: 'a threshold stone, for an instant' },
  { event: 'not-at-home', of: ['hall_carved'], at: [-5.6, 4.4], within: 1.4, depth: 0.2, why: 'the sides of the stair up to the gate' },
  { event: 'the-gathering-of-the-clouds', of: ['painted'], depth: 0.22, why: 'masons among the fallen stones and the courses they are laying' },
  { event: 'bilbo-runs-to-the-green-dragon', who: 'bilbo', of: ['painted'], at: [-5.49, -1.9], within: 0.3, depth: 0.2, why: 'his own round front door, as he runs out of it' },

  // Scenes being recomposed, held only to how deep they go today.
  { event: 'battle-of-five-armies', depth: 0.95, why: 'Bolg stands into the west crag, the bear into rock and the fallen wall', until: '#502' },
  { event: 'the-auction-at-bag-end', depth: 0.8, why: 'the same round doors as the party', until: '#503' },
  { event: 'yule-at-beorns', depth: 0.5, why: 'Beorn round his high seat and woodpile, behind the front wall', until: '#503' },
];

const built = buildContent(path.resolve(import.meta.dirname, '../content'));
const characters = new Map(built.index.characters.map((c) => [c.id, c]));
const events = built.details.filter((d) => d.set);
const kits = new Map<string, Promise<KitSolids>>();
const used = new Set<Allowance>();

const covers = (a: Allowance, event: string, h: Hit) =>
  a.event === event && h.depth <= a.depth && (!a.who || a.who === h.who) && (!a.of || a.of.includes(h.of)) &&
  (!a.at || Math.hypot(h.x - a.at[0], h.z - a.at[1]) <= a.within!);

describe('walkers keep out of what the kits built, at their full width', () => {
  it('there are kit scenes to hold', () => {
    expect(events.length).toBeGreaterThan(20);
  });

  it.each(events.map((e) => [e.id, e] as const))('%s', async (id, event) => {
    if (!kits.has(event.set!)) kits.set(event.set!, loadSolids(event.set!));
    const found = await walkContacts(event, await kits.get(event.set!)!, (who) => characters.get(who)!, {
      brush: BRUSH,
      samples: SAMPLES,
      allowed: (hit) => {
        const allowance = ALLOWED.find((a) => covers(a, id, hit));
        if (allowance) used.add(allowance);
        return !!allowance;
      },
    });
    expect(found.map((c) => `${c.who} is ${c.depth.toFixed(2)} into ${c.of} at (${c.x.toFixed(2)}, ${c.z.toFixed(2)}), t = ${c.t}`)).toEqual([]);
  }, 60_000);

  it('every allowance is still needed', () => {
    expect(ALLOWED.filter((a) => !a.until && !used.has(a)).map((a) => `${a.event}: ${a.why}`)).toEqual([]);
  });
});
