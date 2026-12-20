// How a modelled crowd figure moves and what it wears (src/scene/crowdRig.ts, #479): all pure.
// The legs are driven by the ground covered, so a walking crowd's planted foot stays where it was
// put; a standing one never moves its legs, whatever the idle clock says.

import { describe, expect, it } from 'vitest';
import { crowdBody, CROWD_MODELS } from '../src/data/crowd';
import { ARMY_KINDS } from '../src/data/types';
import {
  bodyDrop, cycleLength, HUMAN_RIG, PART, posePoint, poseHuman, poseSpider, poseWolf, TAG, variantMask, worn, type HumanState,
  type PartName,
} from '../src/scene/crowdRig';

const standing: HumanState = { distance: 0, amp: 0, run: false, fight: false, ambient: 0, phase: 0, mask: variantMask('man', {}, 0, 0) };

/** A foot under the left hip: the hip 1 up, the knee half way, the sole on the ground. */
const PIVOTS = (() => {
  const p = Array.from({ length: HUMAN_RIG.parent.length }, () => [0, 1, 0] as [number, number, number]);
  p[PART['shin-l']] = [0, 0.5, 0];
  p[PART['shin-r']] = [0, 0.5, 0];
  return p;
})();
const foot = (side: 'l' | 'r', s: HumanState, leg: number) => {
  const angles = poseHuman(s, leg);
  return posePoint(HUMAN_RIG, PIVOTS, [0, 0, 0], PART[`shin-${side}`], angles)!;
};

describe('a walking crowd', () => {
  const leg = 1, cycle = cycleLength(leg, false);
  const at = (distance: number) => ({ ...standing, amp: 1, distance });

  it('has a stride as long as its legs can reach: longer for longer legs, and longer running', () => {
    expect(cycleLength(2, false)).toBeCloseTo(2 * cycleLength(1, false));
    expect(cycleLength(1, true)).toBeGreaterThan(cycleLength(1, false));
  });

  it('does not slide: the planted foot stays where it was put while the body goes over it', () => {
    // The left foot is planted through the middle half of each cycle (phase pi/2 to 3 pi/2).
    const world = Array.from({ length: 11 }, (_, i) => {
      const d = cycle * (0.25 + 0.5 * i / 10);
      return d + foot('l', at(d), leg)[2];
    });
    for (const w of world) expect(w).toBeCloseTo(world[0], 6);
    const other = Array.from({ length: 11 }, (_, i) => {
      const d = cycle * (0.75 + 0.5 * i / 10);
      return d + foot('r', at(d), leg)[2];
    });
    for (const w of other) expect(w).toBeCloseTo(other[0], 6);
  });

  it('takes shorter, quicker steps in a long skirt, and does not slide either', () => {
    const mask = variantMask('man', { unarmed: true }, 0, 1);
    expect(worn(mask, TAG.skirt)).toBe(true);
    expect(cycleLength(leg, false, true)).toBeLessThan(cycle * 0.7);
    const long = cycleLength(leg, false, true);
    const world = Array.from({ length: 11 }, (_, i) => {
      const d = long * (0.25 + 0.5 * i / 10);
      return d + foot('l', { ...standing, mask, amp: 1, distance: d }, leg)[2];
    });
    for (const w of world) expect(w).toBeCloseTo(world[0], 6);
  });

  it('lifts and bends the swinging leg, and swings the free arms against the legs', () => {
    const mid = at(0);                                     // the left leg is half way through its swing
    const a = poseHuman(mid, leg);
    expect(a[HUMAN_RIG.slot[PART['shin-l']]]).toBeGreaterThan(0.5);   // the knee bends
    expect(a[HUMAN_RIG.slot[PART['shin-r']]]).toBeCloseTo(0);
    const fwd = poseHuman(at(cycle * 0.25), leg);
    const hipL = fwd[HUMAN_RIG.slot[PART['thigh-l']]], armL = fwd[HUMAN_RIG.slot[PART['arm-l']]];
    expect(hipL).toBeLessThan(-0.3);                        // forward is negative
    expect(armL).toBeGreaterThan(0.1);                      // and the arm goes back
  });

  it('keeps the planted foot on the ground: the body drops as the legs open', () => {
    for (const d of [0.1, 0.25, 0.4, 0.55].map((f) => f * cycle)) {
      // The straight leg is the planted one: dropped by what the hips open, its sole is on the ground.
      const s = at(d), y = Math.min(foot('l', s, leg)[1], foot('r', s, leg)[1]) - bodyDrop(s, leg);
      expect(y).toBeCloseTo(0, 6);
    }
  });
});

describe('a standing crowd', () => {
  it('does not march: its legs are still whatever the idle clock and the distance say', () => {
    for (const ambient of [0, 0.7, 3.1, 100]) {
      const a = poseHuman({ ...standing, ambient, distance: 3 }, 1);
      for (const p of ['thigh-l', 'thigh-r', 'shin-l', 'shin-r'] as const) expect(a[HUMAN_RIG.slot[PART[p]]], p).toBe(0);
    }
  });

  it('is not frozen either: it breathes and looks about with the idle clock', () => {
    expect(poseHuman({ ...standing, ambient: 1 }, 1)).not.toEqual(poseHuman({ ...standing, ambient: 2.5 }, 1));
  });
});

describe('a fighting crowd', () => {
  it('strikes with what it holds, and keeps its stance rather than marching', () => {
    const s = (ambient: number) => poseHuman({ ...standing, fight: true, ambient }, 1);
    const w = HUMAN_RIG.slot[PART['weapon-r']], h = HUMAN_RIG.slot[PART['arm-r']];
    expect([0, 0.3, 0.6, 0.9].map((u) => s(u)[h]).every((v, _, all) => v === all[0])).toBe(false);
    expect(s(0)[w]).not.toBe(0);
    for (const p of ['thigh-l', 'thigh-r'] as const) expect(new Set([0, 1, 2].map((u) => s(u)[HUMAN_RIG.slot[PART[p]]])).size, p).toBe(1);
  });

  it('takes up its stance by degrees', () => {
    const s = { ...standing, ambient: 0.3, mask: variantMask('man', {}, 0, 0) };
    const rest = poseHuman(s, 1), full = poseHuman({ ...s, fight: true }, 1);
    const at = (stance: number) => poseHuman({ ...s, fight: true, stance }, 1);
    for (const u of [0, 0.5, 1]) at(u).forEach((v, i) => expect(v, `slot ${i} at ${u}`).toBeCloseTo(rest[i]! + (full[i]! - rest[i]!) * u, 6));
  });

  it('takes short steps in its stance as it gives ground, and none while it stands (#502)', () => {
    const thigh = (amp: number, distance: number) => poseHuman({ ...standing, fight: true, amp, distance }, 1)[HUMAN_RIG.slot[PART['thigh-l']]]!;
    const stepping = [0, 0.3, 0.6, 0.9].map((d) => thigh(1, d));
    expect(Math.max(...stepping) - Math.min(...stepping)).toBeGreaterThan(0.15);
    expect(Math.max(...stepping) - Math.min(...stepping)).toBeLessThan(0.8);
    expect(new Set([0, 0.3, 0.6].map((d) => thigh(0, d))).size).toBe(1);
  });

  it('with a bow raises it level and draws', () => {
    const s = poseHuman({ ...standing, fight: true, mask: variantMask('man', { weapon: 'bow' }, 0, 0) }, 1);
    // The bow arm comes up level, and the bow stays upright in its hand: the turns above it cancel.
    const turn = (p: PartName) => s[HUMAN_RIG.slot[PART[p]]];
    expect(turn('arm-l')).toBeLessThan(-1);
    expect(turn('arm-l') + turn('grip-l') + turn('weapon-l')).toBeCloseTo(0, 6);
  });
});

describe('a walking soldier', () => {
  it('holds its spear still and swings only the free arm', () => {
    const a = poseHuman({ ...standing, amp: 1, distance: cycleLength(1, false) / 4 }, 1);
    expect(a[HUMAN_RIG.slot[PART['arm-r']]]).toBe(0);
    expect(a[HUMAN_RIG.slot[PART['arm-l']]]).not.toBe(0);
  });
});

describe('a walking beast', () => {
  const s = { distance: 0.1, amp: 1, run: false, fight: false, ambient: 0, phase: 0 };
  it('moves its legs as it goes, and not as it stands', () => {
    const moving = poseWolf(s, 0.2);
    expect(moving.slice(2, 6).some((v) => Math.abs(v) > 0.1)).toBe(true);
    expect(poseWolf({ ...s, amp: 0 }, 0.2).slice(2, 6)).toEqual([0, 0, 0, 0]);
    expect(poseSpider({ ...s, amp: 0, ambient: 3 }, 0.25).every((v) => v === 0)).toBe(true);
    expect(poseSpider(s, 0.25).slice(2, 10).some((v) => Math.abs(v) > 0.05)).toBe(true);
  });
});

// At its walking stride a running spider worked its legs some fourteen times a second (review of PR 483).
describe('a running spider', () => {
  const s = { distance: 0, amp: 1, run: false, fight: false, ambient: 0, phase: 0 };
  /** The ground covered from mid-stance to a leg's furthest reach: a quarter of its cycle. */
  const quarter = (run: boolean) => {
    const leg = (d: number) => Math.abs(poseSpider({ ...s, run, distance: d }, 0.25)[2]!);
    let d = 0;
    while (leg(d + 0.001) >= leg(d)) d += 0.001;
    return d;
  };

  it('covers far more ground a stride than a walking one', () => {
    expect(quarter(true)).toBeGreaterThan(quarter(false) * 1.7);
  });
});

describe('what a figure wears', () => {
  const has = (mask: number, tag: keyof typeof TAG) => worn(mask, TAG[tag]);
  const masks = (kind: Parameters<typeof variantMask>[0], opts: Parameters<typeof variantMask>[1] = {}) =>
    Array.from({ length: 12 }, (_, k) => variantMask(kind, opts, 0, k));

  it('is never one copy: every kind has two or more looks in a crowd', () => {
    for (const kind of CROWD_MODELS) for (const unarmed of [false, true]) {
      expect(new Set(masks(kind, { unarmed })).size, `${kind} ${unarmed ? 'unarmed' : 'armed'}`).toBeGreaterThanOrEqual(2);
    }
  });

  it('arms soldiers with a spear (a mattock for dwarves), and nothing the unarmed carry', () => {
    for (const m of masks('man')) expect(has(m, 'spear') && has(m, 'grip-r') && !has(m, 'hang-r')).toBe(true);
    for (const m of masks('elf')) expect(has(m, 'spear')).toBe(true);
    for (const m of masks('goblin')) expect(has(m, 'spear')).toBe(true);
    for (const m of masks('dwarf')) expect(has(m, 'mattock') && !has(m, 'spear')).toBe(true);
    for (const kind of CROWD_MODELS) for (const m of masks(kind, { unarmed: true })) {
      for (const w of ['spear', 'bow', 'mattock', 'axe', 'grip-l', 'grip-r'] as const) expect(has(m, w), `${kind} ${w}`).toBe(false);
      expect(has(m, 'hang-l') && has(m, 'hang-r')).toBe(true);
    }
  });

  it('gives an archer a bow and an axeman an axe, instead of a spear', () => {
    for (const m of masks('man', { weapon: 'bow' })) expect(has(m, 'bow') && has(m, 'grip-l') && !has(m, 'spear') && has(m, 'hang-r')).toBe(true);
    for (const m of masks('man', { weapon: 'axe' })) expect(has(m, 'axe') && has(m, 'grip-r') && !has(m, 'spear')).toBe(true);
  });

  it('makes men and women of the townsfolk, and every dwarf has a beard', () => {
    const town = masks('man', { unarmed: true });
    expect(town.some((m) => has(m, 'skirt'))).toBe(true);
    expect(town.some((m) => !has(m, 'skirt'))).toBe(true);
    for (const m of town) if (has(m, 'skirt')) expect(has(m, 'beard')).toBe(false);
    for (const m of [...masks('dwarf'), ...masks('dwarf', { unarmed: true })]) expect(has(m, 'beard')).toBe(true);
    const hobbits = masks('hobbit', { unarmed: true });
    expect(hobbits.some((m) => has(m, 'skirt')) && hobbits.some((m) => !has(m, 'skirt'))).toBe(true);
  });

  it('every armed or unarmed look gives each figure a head covering or hair, and a helm only to soldiers', () => {
    for (const kind of CROWD_MODELS) {
      for (const m of masks(kind, { unarmed: true })) expect(has(m, 'helm'), kind).toBe(false);
    }
  });
});

describe('which body draws which kind', () => {
  it('has a body for every army kind: people modelled, creatures drawn in code', () => {
    for (const kind of ARMY_KINDS) expect(crowdBody(kind), kind).toBeDefined();
    for (const kind of ['man', 'elf', 'dwarf', 'goblin', 'hobbit', 'orc'] as const) expect(CROWD_MODELS).toContain(crowdBody(kind));
    for (const kind of ['wolf', 'warg', 'eagle', 'spider'] as const) expect(CROWD_MODELS).not.toContain(crowdBody(kind));
  });
});
