// Walkers against what the kits built, with their sides (#365). #309's item 2 followed each figure's
// middle, so a body 0.2–0.45 wide could pass a wall, a bench or a gate post through its shoulder
// unnoticed. Here every walk in every kit scene is held to its drawn model, and whatever is left in
// the kit is named below, each looked at on the built site (docs/ART.md, "Lessons from the clip
// moments"). An allowance is a spot, a finish and a depth: something new, or deeper, fails. The
// whole body counts, head and hat too, posed by the clip the move plays.
//
// Not measured (tests/helpers/walls.ts): the last step onto a seat or bed and the first off it, a
// climb, flight and riding, anything below a hand's height (the ground's own tests) or below the
// ground a figure ducks into, growing things, lids and doors, the blend from one clip to the next,
// and crowds and ponies, which are not tracks.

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
  /** The figure or figures; anybody if absent. */
  who?: string | string[];
  /** The spot: the walker's middle within `within` of `at`, or along a wall inside `box`. */
  at?: [x: number, z: number];
  within?: number;
  box?: [x0: number, x1: number, z0: number, z1: number];
  /** As deep as it may be. */
  depth: number;
  why: string;
}

const ALLOWED: Allowance[] = [
  // Doorways narrower or lower than who goes through them: the frame is drawn over a shoulder or a hat, as it would be.
  { event: 'unexpected-party', who: 'gandalf', of: ['painted', 'wood'], at: [-1.1, -0.58], within: 0.15, depth: 0.32, why: 'a wizard ducking through the round front door, his hat passing under its stones' },
  { event: 'unexpected-party', who: ['dwalin', 'thorin'], of: ['wood'], at: [-1.1, -0.63], within: 0.1, depth: 0.22, why: "a dwarf's shoulder at the round front door, hidden by its frame" },
  { event: 'unexpected-party', who: 'gandalf', of: ['soot', 'plaster', 'wood'], at: [-1.1, -2.45], within: 0.3, depth: 0.48, why: 'a wizard through the round inner door of a hobbit-hole' },
  { event: 'unexpected-party', of: ['soot'], at: [-1.1, -2.36], within: 0.2, depth: 0.32, why: 'dwarves through the round inner door, hidden by its frame' },
  // The gate and the table end show only zoomed in, and a longer way round would break the walkers' pace or spacing.
  { event: 'unexpected-party', who: 'gandalf', of: ['wood_light'], at: [-0.63, 2.6], within: 0.35, depth: 0.52, why: 'the wizard and his staff through the half-open garden gate, mostly behind his robe' },
  { event: 'unexpected-party', of: ['wood_light'], at: [-0.6, 2.66], within: 0.2, depth: 0.32, why: 'the half-open garden gate, under the caption as the company arrives' },

  // Furniture and walls passed close: they cover the walker as they would if they had gone behind them.
  { event: 'unexpected-party', of: ['wood', 'wood_dark'], at: [-1.3, -5.2], within: 1, depth: 0.26, why: 'finding seats among the stools and chairs of the parlour' },
  { event: 'guests-of-beorn', who: 'bilbo', of: ['plank_b'], at: [-1.06, -4.95], within: 0.15, depth: 0.25, why: 'stepping behind the table end to the back bench' },
  { event: 'guests-of-beorn', who: ['balin', 'bilbo', 'bofur', 'dori', 'dwalin', 'fili', 'kili', 'thorin'], of: ['plank_a', 'plank_b'], at: [-1.08, -4.35], within: 0.75, depth: 0.32, why: 'the way between the stools and the ends of the table and bench is narrower than a dwarf: they read as walking behind them' },
  { event: 'guests-of-beorn', who: ['balin', 'bofur', 'dori', 'dwalin', 'fili', 'kili', 'thorin'], of: ['oak_log', 'oak_log_dark'], box: [-2.45, 2.8, -5.22, -5.1], depth: 0.25, why: 'the back wall, which the dwarves are drawn in front of as they file along it' },
  { event: 'guests-of-beorn', who: 'beorn', of: ['wood', 'wood_dark', 'oak_cut', 'oak_log', 'oak_log_dark', 'plank_b'], box: [1.35, 3.25, -2.95, -2.6], depth: 0.28, why: 'Beorn, broader than the way round his high seat and woodpile, behind the front wall from the camera' },
  { event: 'welcome-at-lake-town', who: 'kili', of: ['painted'], at: [3.25, 1.82], within: 0.2, depth: 0.2, why: 'the end of the high table, which is drawn in front of him' },
  { event: 'the-gathering-of-the-clouds', who: 'ori', of: ['painted'], box: [-5.7, -4.8, -1.5, -0.6], depth: 0.29, why: 'a mason among the fallen stones and at the courses being laid' },
  { event: 'the-gathering-of-the-clouds', who: 'bofur', of: ['painted'], at: [-4.93, 0.23], within: 0.25, depth: 0.28, why: 'a mason among the fallen stones' },
  { event: 'the-gathering-of-the-clouds', who: 'fili', of: ['painted'], at: [-3.38, 1.85], within: 0.25, depth: 0.27, why: 'a mason among the fallen stones' },
  { event: 'the-gathering-of-the-clouds', who: 'bombur', of: ['painted'], at: [-2.03, 0.5], within: 0.25, depth: 0.22, why: 'a mason among the fallen stones' },
  { event: 'the-gathering-of-the-clouds', who: 'dori', of: ['painted'], at: [-4.38, -0.08], within: 0.25, depth: 0.2, why: 'a mason at the courses being laid' },

  // Low or thin things, gone by in under a second and small at the scene's own framing.
  { event: 'roast-mutton', who: 'william', of: ['bark', 'wood_light'], at: [-1.98, 0.1], within: 0.45, depth: 0.4, why: "a troll's shin past a knee-high stump" },
  { event: 'roast-mutton', who: 'gandalf', of: ['bark', 'wood_light'], at: [-2.05, -0.27], within: 0.5, depth: 0.52, why: 'half a second past the stump, which he reads as passing behind' },
  { event: 'roast-mutton', who: 'bert', of: ['bark'], at: [2, -0.18], within: 0.3, depth: 0.2, why: "a troll's shin past a stump" },
  { event: 'roast-mutton', who: 'tom', of: ['bark'], at: [2.27, 1.6], within: 0.3, depth: 0.26, why: "a troll's shin past a stump" },
  { event: 'roast-mutton', who: 'william', of: ['iron', 'wood_dark', 'mutton'], at: [-1.85, 1.38], within: 0.65, depth: 0.5, why: 'the troll stands into the spit he is tending' },
  { event: 'roast-mutton', who: 'thorin', of: ['bark'], at: [-3.65, 1.85], within: 0.3, depth: 0.22, why: 'a tree trunk at the edge of the clearing, in front of him' },
  { event: 'roast-mutton', who: 'bombur', of: ['rock_dark'], at: [-4.45, 4.6], within: 0.3, depth: 0.19, why: 'a rock at the edge of the clearing' },
  { event: 'elrond-reads-the-moon-letters', who: 'elrond', of: ['pale_stone_dark'], at: [-0.85, -1.48], within: 0.35, depth: 0.26, why: 'the cap of a pedestal, which he reads as passing behind' },
  { event: 'captured-in-goblin-town', who: ['dori', 'ori'], of: ['pine'], at: [5.2, 6.4], within: 0.3, depth: 0.25, why: 'the bent pine on the lip, its boughs drawn in front of them' },
  { event: 'captured-in-goblin-town', who: 'bofur', of: ['granite_dark'], at: [6.96, 4.07], within: 0.25, depth: 0.23, why: 'a rock by the mouth of the cave, in the dark' },
  { event: 'riddles-in-the-dark', who: 'gollum', of: ['painted'], at: [-4.15, 3.6], within: 0.3, depth: 0.18, why: 'Gollum clambering about his own rock' },
  { event: 'rescued-by-the-eagles', who: 'gandalf', of: ['painted'], at: [2.87, 0.37], within: 0.65, depth: 0.48, why: 'in among the lower boughs of a fir, which hide him as he goes' },
  { event: 'rescued-by-the-eagles', who: 'gandalf', of: ['fir_lit'], at: [-6.65, 2.45], within: 0.2, depth: 0.21, why: 'a bough of a lit fir, drawn in front of him' },
  { event: 'prisoners-of-the-elvenking', who: 'gloin', of: ['hall_stone'], at: [-4.13, 6.16], within: 0.3, depth: 0.22, why: 'a threshold stone, for an instant' },
  { event: 'bilbo-meets-smaug', who: 'smaug', of: ['hoard_gold', 'painted'], at: [-0.95, -0.1], within: 0.35, depth: 0.8, why: 'Smaug wading through the heaps of his own hoard' },
  { event: 'not-at-home', who: 'gloin', of: ['hall_carved'], at: [-4.4, 4.24], within: 0.3, depth: 0.2, why: 'the side of the stair up to the gate' },
  { event: 'the-troll-gold', who: 'bilbo', of: ['painted'], at: [0.3, 3.35], within: 0.25, depth: 0.27, why: 'the heap of stones, which he passes behind Gandalf' },
  { event: 'bilbo-runs-to-the-green-dragon', who: 'bilbo', of: ['painted'], at: [-5.49, -1.9], within: 0.3, depth: 0.21, why: 'his own round front door, as he runs out of it' },
  { event: 'battle-of-five-armies', who: 'beorn', of: ['crag'], at: [0.25, 1.93], within: 0.25, depth: 0.6, why: "low rocks at the river, under the bear's paws as he wades in" },
  { event: 'battle-of-five-armies', who: 'beorn', of: ['painted'], at: [-2.36, -1.06], within: 0.15, depth: 0.6, why: 'the foot of the eastern spur, a low ridge over his forelegs as he goes by with Thorin' },
  { event: 'battle-of-five-armies', who: 'beorn', of: ['painted'], at: [-1.72, -1.0], within: 0.12, depth: 0.4, why: 'the same ridge over a hind paw as he turns back' },
  { event: 'battle-of-five-armies', who: 'thranduil', of: ['crag'], at: [-0.83, 2.34], within: 0.25, depth: 0.35, why: 'a low rock by the river, under the hem of his cloak as he runs' },
  { event: 'battle-of-five-armies', who: 'thranduil', of: ['gate_path'], at: [-3, 4.13], within: 0.25, depth: 0.2, why: 'the edge of the path as he runs along it' },

  // The auction's doors, the party's again. Gandalf stays upright there for now (#242), open to the look review.
  { event: 'the-auction-at-bag-end', who: 'gandalf', of: ['painted', 'wood', 'stone_warm', 'rock'], at: [-1.12, -0.62], within: 0.15, depth: 0.32, why: 'his hat meets the arch of the round front door: it can be seen, and stays as staged' },
  { event: 'the-auction-at-bag-end', who: 'gandalf', of: ['soot', 'plaster', 'wood'], at: [-1.12, -2.45], within: 0.3, depth: 0.52, why: 'his hat passes the top of the inner door for under half a second, small at the framing' },
  { event: 'the-auction-at-bag-end', who: ['bilbo', 'lobelia-sackville-baggins', 'otho-sackville-baggins'], of: ['soot'], at: [-1.12, -2.38], within: 0.2, depth: 0.28, why: "the inner door, where its frame and the Hill's edge cover them" },
  { event: 'the-auction-at-bag-end', who: 'gandalf', of: ['glow-lamp'], at: [-2.09, -5.8], within: 0.15, depth: 0.21, why: 'the parlour lamp, not seen to touch at the framing' },
  { event: 'yule-at-beorns', who: 'beorn', of: ['wood', 'wood_dark', 'oak_cut', 'oak_log', 'oak_log_dark', 'plank_b'], box: [1.35, 3.25, -2.95, -2.6], depth: 0.28, why: 'Beorn round his high seat and woodpile, which cover his legs, as at the guests' },
];

const built = buildContent(path.resolve(import.meta.dirname, '../content'));
const characters = new Map(built.index.characters.map((c) => [c.id, c]));
const events = built.details.filter((d) => d.set);
const kits = new Map<string, Promise<KitSolids>>();
const used = new Set<Allowance>();

const covers = (a: Allowance, event: string, h: Hit) =>
  a.event === event && h.depth <= a.depth && (!a.who || [a.who].flat().includes(h.who)) && (!a.of || a.of.includes(h.of)) &&
  (!a.at || Math.hypot(h.x - a.at[0], h.z - a.at[1]) <= a.within!) &&
  (!a.box || (h.x >= a.box[0] && h.x <= a.box[1] && h.z >= a.box[2] && h.z <= a.box[3]));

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

  it('every allowance names a finish and a spot', () => {
    expect(ALLOWED.filter((a) => !(a.of && (a.at || a.box))).map((a) => `${a.event}: ${a.why}`)).toEqual([]);
  });

  it('every allowance is still needed', () => {
    expect(ALLOWED.filter((a) => !used.has(a)).map((a) => `${a.event}: ${a.why}`)).toEqual([]);
  });
});
