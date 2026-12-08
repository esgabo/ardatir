import { describe, expect, it } from 'vitest';
import {
  CHOSEN_KEY, MEASURED_KEY, QUALITIES, QUALITY, REMEMBER_MS, SLOW_KEY, chooseQuality, detectQuality, isQuality, judge,
  qualitySource, rememberVerdict, settleQuality, shouldMeasure, stepDown,
  type Quality, type QualityStore,
} from '../src/scene/quality';

describe('QUALITY', () => {
  it('turns everything down together, never up', () => {
    const order = ['low', 'medium', 'high'] as const;
    for (let i = 1; i < order.length; i++) {
      const lower = QUALITY[order[i - 1]], higher = QUALITY[order[i]];
      expect(lower.shadowMap).toBeLessThanOrEqual(higher.shadowMap);
      expect(lower.maxPixelRatio).toBeLessThanOrEqual(higher.maxPixelRatio);
      expect(lower.smokePuffs).toBeLessThanOrEqual(higher.smokePuffs);
      expect(lower.fireflies).toBeLessThanOrEqual(higher.fireflies);
      expect(lower.sprayPoints).toBeLessThanOrEqual(higher.sprayPoints);
    }
  });

  it('asks for a coarser map terrain as the device gets weaker, never a finer one', () => {
    expect(QUALITY.low.mapCell).toBeGreaterThan(QUALITY.medium.mapCell);
    expect(QUALITY.medium.mapCell).toBeGreaterThanOrEqual(QUALITY.high.mapCell);
    // A cell under one unit (ten miles) is more land than the geography describes.
    expect(QUALITY.high.mapCell).toBeGreaterThanOrEqual(1);
  });

  it('keeps contact shadows at every quality, since they are what hold figures on the ground', () => {
    for (const q of QUALITIES) expect(QUALITY[q].contactShadows).toBe(true);
  });

  it('still draws something at low: a figure is never left with no shadow at all', () => {
    expect(QUALITY.low.shadows).toBe(false);
    expect(QUALITY.low.contactShadows).toBe(true);
    expect(QUALITY.low.smokePuffs).toBeGreaterThan(0);
  });
});

describe('detectQuality', () => {
  it('drops to low on a weak device however it is pointed at', () => {
    expect(detectQuality({ cores: 2, memory: 8 })).toBe('low');
    expect(detectQuality({ cores: 8, memory: 2 })).toBe('low');
  });

  it('is cautious with touch devices', () => {
    expect(detectQuality({ cores: 4, memory: 4, coarsePointer: true })).toBe('low');
    expect(detectQuality({ cores: 8, memory: 8, coarsePointer: true })).toBe('medium');
  });

  it('gives a roomy desktop the full look', () => {
    expect(detectQuality({ cores: 8, memory: 8 })).toBe('high');
    expect(detectQuality({ cores: 6, memory: 16 })).toBe('high');
  });

  it('guesses middlingly when the browser says nothing', () => {
    expect(detectQuality()).toBe('medium');
  });
});

describe('chooseQuality', () => {
  const device = { cores: 8, memory: 8 };

  it('does what the URL asks', () => {
    expect(chooseQuality('low', 'high', device)).toBe('low');
    expect(chooseQuality('high', 'low', { cores: 2, memory: 2 })).toBe('high');
  });

  it('measures again when the URL says auto, ignoring what was remembered', () => {
    expect(chooseQuality('auto', 'low', device)).toBe('high');
  });

  it('falls back to what was remembered, then to the guess', () => {
    expect(chooseQuality(null, 'medium', device)).toBe('medium');
    expect(chooseQuality(null, null, device)).toBe('high');
    expect(chooseQuality('nonsense', 'rubbish', device)).toBe('high');
  });
});

describe('isQuality', () => {
  it('accepts only the three names', () => {
    expect(QUALITIES.every(isQuality)).toBe(true);
    expect(isQuality('auto')).toBe(false);
    expect(isQuality(null)).toBe(false);
  });
});

describe('qualitySource', () => {
  it('says why the quality is what it is, in step with chooseQuality', () => {
    expect(qualitySource('low', 'high')).toBe('asked');
    expect(qualitySource(null, 'high')).toBe('remembered');
    expect(qualitySource('auto', 'high')).toBe('guessed');
    expect(qualitySource('nonsense', null)).toBe('guessed');
    expect(qualitySource(null, null)).toBe('guessed');
    expect(qualitySource(null, null, 'low')).toBe('measured');
    expect(qualitySource('auto', null, 'low')).toBe('guessed');
  });
});

const frames = (n: number, ms: number) => Array.from({ length: n }, () => ms);

describe('stepDown', () => {
  it('a median over 33 ms steps down one level', () => {
    expect(stepDown('high', frames(24, 34))).toBe('medium');
    expect(stepDown('medium', frames(24, 90))).toBe('low');
    // The median, not the mean: a few stalls among quick frames change nothing.
    expect(stepDown('high', [...frames(20, 12), ...frames(4, 500)])).toBe('high');
    expect(stepDown('high', frames(24, 33))).toBe('high');
  });

  it('fewer than 20 frames change nothing', () => {
    expect(stepDown('high', frames(19, 200))).toBe('high');
    expect(stepDown('high', [])).toBe('high');
    expect(stepDown('high', frames(20, 200))).toBe('medium');
  });

  it('low never steps down', () => {
    expect(stepDown('low', frames(24, 900))).toBe('low');
  });
});

/** localStorage as far as the quality is concerned. */
function store(held: Record<string, string> = {}) {
  const items = new Map(Object.entries(held));
  return {
    items,
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => { items.set(k, v); },
    removeItem: (k: string) => { items.delete(k); },
  };
}

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 7);
/** A level as storage keeps it: with the moment it was found. */
const mark = (level: Quality, at = NOW) => JSON.stringify({ level, at });

/** One visit's measured loads, as main.ts runs them. */
function visit(s: QualityStore, device: { cores: number; memory: number }, now: number) {
  let { quality, slow } = settleQuality(null, s, device, now);
  return {
    get quality() { return quality; },
    load(ms: number) {
      const verdict = judge(quality, frames(24, ms), slow);
      rememberVerdict(s, quality, verdict, now);
      ({ quality, slow } = verdict);
      return quality;
    },
  };
}

describe('the quality a visit starts at', () => {
  const device = { cores: 8, memory: 8 }; // guessed high
  const settled = (asked: string | null, s: QualityStore | undefined, now = NOW) => {
    const { quality, why } = settleQuality(asked, s, device, now);
    return { quality, why };
  };

  it('an asked quality is never measured over', () => {
    const s = store({ [MEASURED_KEY]: mark('low') });
    expect(settled('high', s)).toEqual({ quality: 'high', why: 'asked' });
    expect(chooseQuality('high', null, device, 'low')).toBe('high');
    expect(shouldMeasure('asked', 'high')).toBe(false);
    // …and it is the visitor's own choice from then on, still never measured.
    expect(settled(null, s)).toEqual({ quality: 'high', why: 'remembered' });
    expect(shouldMeasure('remembered', 'high')).toBe(false);
  });

  it("the visitor's own choice beats a measured level", () => {
    expect(chooseQuality(null, 'high', device, 'low')).toBe('high');
    expect(settled(null, store({ [CHOSEN_KEY]: 'medium', [MEASURED_KEY]: mark('low') })))
      .toEqual({ quality: 'medium', why: 'remembered' });
  });

  it('takes a measured level over the guess, and measures it for a further step', () => {
    expect(settled(null, store({ [MEASURED_KEY]: mark('medium') }))).toEqual({ quality: 'medium', why: 'measured' });
    expect(shouldMeasure('measured', 'medium')).toBe(true);
    expect(shouldMeasure('guessed', 'high')).toBe(true);
    // There is nothing under low to step to, so nothing to measure for.
    expect(shouldMeasure('guessed', 'low')).toBe(false);
  });

  it('auto forgets the measured level', () => {
    const s = store({ [MEASURED_KEY]: mark('low'), [SLOW_KEY]: mark('high') });
    expect(chooseQuality('auto', null, device, 'low')).toBe('high');
    expect(settleQuality('auto', s, device, NOW)).toEqual({ quality: 'high', why: 'guessed', slow: false });
    expect(s.items.has(MEASURED_KEY)).toBe(false);
    expect(s.items.has(SLOW_KEY)).toBe(false);
  });

  it("auto forgets the visitor's own choice too, or the next visit would never measure", () => {
    const s = store({ [CHOSEN_KEY]: 'low' });
    settleQuality('auto', s, device, NOW);
    expect(settled(null, s)).toEqual({ quality: 'high', why: 'guessed' });
  });

  it('works where storage is refused', () => {
    const refused = () => { throw new Error('no storage'); };
    const s = { getItem: refused, setItem: refused, removeItem: refused };
    expect(settled(null, s)).toEqual({ quality: 'high', why: 'guessed' });
    expect(settled('low', undefined)).toEqual({ quality: 'low', why: 'asked' });
    // Nothing is remembered, but two slow loads of one visit still count.
    const v = visit(s, device, NOW);
    expect(v.load(80)).toBe('high');
    expect(v.load(80)).toBe('medium');
  });

  it('reads nothing into a record it does not understand', () => {
    for (const rubbish of ['low', '{', 'null', JSON.stringify({ level: 'huge', at: NOW }), JSON.stringify({ level: 'low' })]) {
      expect(settled(null, store({ [MEASURED_KEY]: rubbish }))).toEqual({ quality: 'high', why: 'guessed' });
    }
  });
});

// One noisy load near the line must not lower the quality, nor lower it for good (Decision on #187).
describe('two slow loads in a row', () => {
  const device = { cores: 8, memory: 8 }; // guessed high

  it('a slow load alone changes nothing; the second in a row steps down', () => {
    const v = visit(store(), device, NOW);
    expect(v.load(50)).toBe('high');
    expect(v.load(50)).toBe('medium');
    // The count starts again at the new level.
    expect(v.load(50)).toBe('medium');
    expect(v.load(50)).toBe('low');
  });

  it('a quick load between two slow ones breaks the row', () => {
    const v = visit(store(), device, NOW);
    v.load(50);
    v.load(20);
    expect(v.load(50)).toBe('high');
    expect(v.load(50)).toBe('medium');
  });

  it('a slow load is carried into the next visit, which may be its second', () => {
    const s = store();
    expect(visit(s, device, NOW).load(50)).toBe('high');
    expect(visit(s, device, NOW + DAY).load(50)).toBe('medium');
  });

  it('a slow load more than 7 days old no longer counts', () => {
    const s = store();
    visit(s, device, NOW).load(50);
    expect(visit(s, device, NOW + 8 * DAY).load(50)).toBe('high');
  });

  it('counts only slow loads at the level the visit is at', () => {
    expect(settleQuality(null, store({ [SLOW_KEY]: mark('medium') }), device, NOW).slow).toBe(false);
    expect(settleQuality(null, store({ [SLOW_KEY]: mark('high') }), device, NOW).slow).toBe(true);
  });

  it('a load with too few frames neither counts nor breaks the row', () => {
    expect(judge('high', frames(5, 200), false)).toEqual({ quality: 'high', slow: false });
    expect(judge('high', frames(5, 10), true)).toEqual({ quality: 'high', slow: true });
  });
});

describe('a step down, remembered', () => {
  const device = { cores: 8, memory: 8 }; // guessed high
  const down = () => {
    const s = store();
    const v = visit(s, device, NOW);
    v.load(50);
    v.load(50);
    return s;
  };

  it('is kept apart from the visitor\'s own choice, for 7 days', () => {
    const s = down();
    expect(s.items.has(CHOSEN_KEY)).toBe(false);
    expect(REMEMBER_MS).toBe(7 * DAY);
    expect(visit(s, device, NOW + 6 * DAY).quality).toBe('medium');
  });

  it('then lapses, and the device is measured again from the guess', () => {
    const s = down();
    expect(settleQuality(null, s, device, NOW + 7 * DAY)).toEqual({ quality: 'high', why: 'guessed', slow: false });
  });

  it('is not renewed by the quick loads that follow it', () => {
    const s = down();
    visit(s, device, NOW + 6 * DAY).load(20);
    expect(visit(s, device, NOW + 8 * DAY).quality).toBe('high');
  });

  it('is not trusted when it is dated in the future (a clock set back)', () => {
    expect(settleQuality(null, store({ [MEASURED_KEY]: mark('low', NOW + DAY) }), device, NOW).quality).toBe('high');
  });
});
