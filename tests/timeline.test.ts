import { describe, expect, it } from 'vitest';
import { footsteps } from '../src/sound/cues.ts';
import { actionMix, aloftDismounts, crowding, glintAt, headingAt, onTile, poseHeight, samplePose, strideSeconds, unseenAt } from '../src/timeline';
import type { Keyframe, Track } from '../src/data/types';

const at = (x: number, z: number, action: 'hide' | 'walk' | 'run' | 'idle', t: number) => ({ t, x, z, action });

describe('samplePose', () => {
  it('keeps a move between two hide keyframes hidden', () => {
    const track = { characterId: 'a', keyframes: [at(0, 0, 'hide', 0), at(2, 2, 'hide', 1)] };
    expect(samplePose(track, 0.5).action).toBe('hide');
  });
  it('walks or runs when moving otherwise', () => {
    const w = { characterId: 'a', keyframes: [at(0, 0, 'idle', 0), at(2, 2, 'walk', 1)] };
    const r = { characterId: 'a', keyframes: [at(0, 0, 'hide', 0), at(2, 2, 'run', 1)] };
    expect(samplePose(w, 0.5).action).toBe('walk');
    expect(samplePose(r, 0.5).action).toBe('run');
  });
});

describe('flying (#252)', () => {
  const key = (t: number, x: number, y: number, action?: Keyframe['action']): Keyframe => ({ t, x, z: 0, ...y ? { y } : {}, ...action ? { action } : {} });
  const of = (...keyframes: Keyframe[]): Track => ({ characterId: 'eagle', keyframes });
  /** Level ground but for a bump half a unit wide at x = 0, two units high. */
  const bump = (x: number) => (Math.abs(x) < 0.25 ? 2 : 0);
  const heightAt = (track: Track, t: number) => poseHeight(samplePose(track, t), bump);

  it('plays fly between keyframes, on a move whose next keyframe says so', () => {
    const takeoff = of(key(0, -2, 0, 'idle'), key(0.5, 0, 1, 'fly'), key(1, 2, 1, 'fly'));
    expect(samplePose(takeoff, 0.25)).toMatchObject({ action: 'fly', moving: true });
    expect(samplePose(takeoff, 0.75)).toMatchObject({ action: 'fly', moving: true });
  });

  it('plays fly rising straight up, and keeps the way it faced', () => {
    const up = of(key(0, -2, 0, 'idle'), key(0.25, 0, 0, 'walk'), key(0.5, 0, 0, 'idle'), key(1, 0, 2, 'fly'));
    expect(samplePose(up, 0.75)).toMatchObject({ action: 'fly', moving: true });
    expect(headingAt(up, 0.75, 10)).toBeCloseTo(Math.PI / 2);
  });

  it('flies straight over a bump between two fly keyframes, not up and over it', () => {
    const flight = of(key(0, -2, 1, 'fly'), key(1, 2, 3, 'fly'));
    for (const t of [0, 0.25, 0.5, 0.75, 1]) expect(heightAt(flight, t)).toBeCloseTo(1 + 2 * t, 6);
  });

  it('takes off and lands in a straight line from the ground it stands on to the air', () => {
    const takeoff = of(key(0, -2, 0, 'idle'), key(1, 2, 3, 'fly'));
    expect(heightAt(takeoff, 0.5)).toBeCloseTo(1.5, 6);
    const landing = of(key(0, -2, 3, 'fly'), key(1, 0, 0, 'fly'));
    expect(heightAt(landing, 0.5)).toBeCloseTo(2.5, 6); // down to the top of the bump, 2
    expect(heightAt(landing, 1)).toBe(2);
  });

  it('walks over the ground as before when nobody flies', () => {
    const walk = of(key(0, -2, 0.5), key(1, 2, 0.5, 'walk'));
    expect(heightAt(walk, 0.5)).toBe(2.5);
    expect(heightAt(walk, 0.25)).toBe(0.5);
  });

  it('keeps a carried rider seated, and as far above its carrier all the way', () => {
    const eagle = of(key(0, -2, 1, 'fly'), key(1, 2, 3, 'fly'));
    const dwarf = of(key(0, -2, 1.6, 'sit'), key(1, 2, 3.6, 'sit'));
    for (const t of [0.1, 0.5, 0.9]) {
      const rider = samplePose(dwarf, t), carrier = samplePose(eagle, t);
      expect(rider).toMatchObject({ action: 'sit', moving: true, x: carrier.x, z: carrier.z });
      expect(heightAt(dwarf, t) - heightAt(eagle, t)).toBeCloseTo(0.6, 6);
    }
  });

  it('gets a rider up with its carrier from where it stands, still seated', () => {
    const dwarf = of(key(0, 0, 0.6, 'sit'), key(1, 0, 2.6, 'sit'));
    expect(samplePose(dwarf, 0.5)).toMatchObject({ action: 'sit', moving: true });
    expect(heightAt(dwarf, 0.5)).toBeCloseTo(3.6, 6);
  });

  it('is aloft for the whole of a ride, hovering too, and not on a bench', () => {
    const rider = of(key(0, 0, 1, 'sit'), key(0.2, 0, 1, 'sit'), key(0.6, 2, 3, 'sit'), key(1, 2, 3, 'sit'));
    for (const t of [0.1, 0.2, 0.4, 0.8, 1]) expect(samplePose(rider, t).aloft, `t ${t}`).toBe(true);
    const bench = of(key(0, 0, 0.3, 'sit'), key(0.5, 0, 0.3, 'sit'), key(0.8, 2, 0, 'walk'), key(1, 2, 0, 'idle'));
    for (const t of [0.25, 0.5, 0.65, 0.9]) expect(samplePose(bench, t).aloft, `t ${t}`).toBeUndefined();
    const flier = of(key(0, 0, 1, 'fly'), key(0.5, 0, 1, 'fly'), key(1, 0, 1, 'idle'));
    expect(samplePose(flier, 0.25).aloft).toBe(true);
  });

  it('walks a rider who gets down: only sit at both ends is carried', () => {
    const down = of(key(0, -2, 1, 'sit'), key(1, 2, 0, 'idle'));
    expect(samplePose(down, 0.5)).toMatchObject({ action: 'walk', moving: true });
  });
});

describe('onTile', () => {
  it('hides figures off the tile', () => {
    expect(onTile({ x: 6, z: -6 })).toBe(true);
    expect(onTile({ x: 11, z: 11 })).toBe(false);
    expect(onTile({ x: -13, z: 0 })).toBe(false);
  });
});

describe('motion between poses', () => {
  // Stands at the origin, walks east (+x) from 0.2 to 0.4, stands, then walks north (-z) from 0.6 to 0.8.
  const k = (t: number, x: number, z: number, action?: 'idle' | 'walk' | 'run' | 'talk' | 'sit') => ({ t, x, z, ...action ? { action } : {} });
  const track = { characterId: 'a', keyframes: [k(0, 0, 0, 'idle'), k(0.2, 0, 0, 'idle'), k(0.4, 4, 0, 'talk'), k(0.6, 4, 0, 'talk'), k(0.8, 4, -4, 'walk'), k(1, 4, -4, 'idle')] };
  const S = 10; // event seconds

  it('cross-fades into a new action for a moment after it changes', () => {
    expect(actionMix(track, 0.1, S)).toEqual({ action: 'idle', w: 1 });
    const m = actionMix(track, 0.21, S, 0.25);
    expect(m.action).toBe('walk');
    expect(m.previous).toBe('idle');
    expect(m.w).toBeGreaterThan(0);
    expect(m.w).toBeLessThan(1);
    expect(actionMix(track, 0.3, S, 0.25)).toEqual({ action: 'walk', w: 1 });
    // From walking into talk at 0.4.
    expect(actionMix(track, 0.41, S, 0.25)).toMatchObject({ action: 'talk', previous: 'walk' });
  });

  it('is the same blend whatever came before (pure in t)', () => {
    actionMix(track, 0.9, S);
    expect(actionMix(track, 0.21, S)).toEqual(actionMix(track, 0.21, S));
  });

  it('faces along the latest move, keeps it while standing, and turns the short way', () => {
    expect(headingAt(track, 0.1, S)).toBe(0);
    expect(headingAt(track, 0.3, S)).toBeCloseTo(Math.PI / 2); // east, turned
    expect(headingAt(track, 0.5, S)).toBeCloseTo(Math.PI / 2); // still east while talking
    expect(headingAt(track, 0.75, S)).toBeCloseTo(Math.PI); // north (-z)
    const mid = headingAt(track, 0.6 + 0.15 / S, S, 0.35); // part way through the turn east → north
    expect(mid).toBeGreaterThan(Math.PI / 2);
    expect(mid).toBeLessThan(Math.PI);
  });

  it('turns to look at a point it is told to, standing still, and only from that keyframe on', () => {
    // Walks east to (4, 0), sits there looking at a hearth to the north-west, then at one due south.
    const seated = { characterId: 's', keyframes: [
      k(0, 0, 0), k(0.3, 4, 0, 'walk'),
      { ...k(0.4, 4, 0, 'sit'), look: { x: 2, z: -2 } },
      { ...k(0.8, 4, 0, 'sit'), look: { x: 4, z: 6 } },
    ] };
    expect(headingAt(seated, 0.35, S)).toBeCloseTo(Math.PI / 2); // still the way it walked
    const nw = headingAt(seated, 0.7, S); // north-west, however the angle is wound
    expect([Math.sin(nw), Math.cos(nw)].map((v) => +v.toFixed(3))).toEqual([-0.707, -0.707]);
    expect(Math.cos(headingAt(seated, 1, S))).toBeCloseTo(1); // due south (+z)
    // Part way through the second turn it is between the two.
    const mid = headingAt(seated, 0.8 + 0.15 / S, S, 0.35);
    expect(Math.sin(mid)).toBeLessThan(-0.9); // the short way round, through due west
  });

  it('lets a move set the heading again after a look, and ignores a look at the spot it stands on', () => {
    const t3 = { characterId: 's', keyframes: [
      { ...k(0, 0, 0), look: { x: 0, z: 5 } },
      { ...k(0.2, 0, 0), look: { x: 0, z: 0 } }, // nothing to look at: keeps its heading
      k(0.5, -3, 0, 'walk'), // walks west
    ] };
    expect(headingAt(t3, 0.15, S)).toBeCloseTo(0);
    expect(headingAt(t3, 0.9, S)).toBeCloseTo(-Math.PI / 2);
  });

  it('turns through the short side across ±π', () => {
    const t2 = { characterId: 'b', keyframes: [k(0, 0, 0), k(0.5, -1, -4, 'walk'), k(1, 1, -8, 'walk')] };
    // Headings of about -166° then +166°: the turn passes through 180°, not through 0.
    const h = headingAt(t2, 0.5 + 0.1 / S, S, 0.35);
    expect(Math.abs(Math.cos(h))).toBeGreaterThan(0.95);
    expect(Math.cos(h)).toBeLessThan(0);
  });

  it('paces a walk by the ground covered, within limits, and counts standing time as it is', () => {
    const pace = () => 1; // one unit per second
    expect(strideSeconds(track, 0.2, S, pace)).toBeCloseTo(2); // stood for 2 s
    // Walked 4 units in 2 s (2 u/s): the cycle runs twice as fast.
    expect(strideSeconds(track, 0.4, S, pace)).toBeCloseTo(2 + 4);
    expect(strideSeconds(track, 0.3, S, pace)).toBeCloseTo(2 + 2);
    // Too fast for the legs: kept to the upper limit.
    expect(strideSeconds(track, 0.4, S, () => 0.1, [0.5, 2.5])).toBeCloseTo(2 + 2 * 2.5);
    // Continuous across a keyframe.
    expect(strideSeconds(track, 0.4 - 1e-9, S, pace)).toBeCloseTo(strideSeconds(track, 0.4 + 1e-9, S, pace));
    expect(strideSeconds(track, 1, S, pace)).toBeCloseTo(2 + 4 + 2 + 4 + 2);
  });
});

describe('standing on something (Keyframe.y)', () => {
  it('is zero when the staging says nothing', () => {
    const track = { characterId: 'a', keyframes: [at(0, 0, 'idle', 0), at(2, 2, 'walk', 1)] };
    expect(samplePose(track, 0.5).y).toBe(0);
  });
  it('is interpolated like x and z, so a figure steps up and down', () => {
    const track = { characterId: 'a', keyframes: [
      { t: 0, x: 0, z: 0, y: 0, action: 'walk' as const },
      { t: 0.5, x: 1, z: 0, y: 0.5, action: 'idle' as const },
      { t: 1, x: 2, z: 0, action: 'walk' as const },
    ] };
    expect(samplePose(track, 0).y).toBe(0);
    expect(samplePose(track, 0.25).y).toBeCloseTo(0.25, 6);
    expect(samplePose(track, 0.5).y).toBeCloseTo(0.5, 6);
    expect(samplePose(track, 0.75).y).toBeCloseTo(0.25, 6);
    expect(samplePose(track, 1).y).toBe(0);
  });
});

describe('sitting', () => {
  const seated = { characterId: 'a', keyframes: [
    { t: 0, x: 1, z: 1, action: 'sit' as const },
    { t: 1, x: 1, z: 1, action: 'sit' as const },
  ] };

  it('keeps a figure where it is, sitting', () => {
    expect(samplePose(seated, 0.5)).toMatchObject({ x: 1, z: 1, action: 'sit', moving: false });
  });

  it('makes no footsteps', () => {
    for (let i = 0; i < 100; i++) {
      expect(footsteps([{ track: seated, height: 1 }], i / 100, (i + 1) / 100, 10, () => 0.8)).toEqual([]);
    }
  });
});

describe('getting down from a flier (#252)', () => {
  const key = (t: number, x: number, y: number, action: Keyframe['action']): Keyframe => ({ t, x, z: 0, y, action });
  const of = (characterId: string, ...keyframes: Keyframe[]): Track => ({ characterId, keyframes });
  /** Flies from x = 0 to x = 2, three up, and either comes down there or stays up. */
  const eagle = (end: number) => of('eagle', key(0, 0, 3, 'fly'), key(0.4, 2, 3, 'fly'), key(0.6, 2, end, 'fly'));
  /** Rides to x = 2, then walks off it at `down`. */
  const bilbo = (...down: Keyframe[]) => of('bilbo', key(0, 0, 3.6, 'sit'), key(0.4, 2, 3.6, 'sit'), ...down);

  it('lets a rider walk off a flier that has come down', () => {
    expect(aloftDismounts([eagle(0), bilbo(key(0.6, 2, 0.6, 'sit'), key(0.8, 3, 0, 'walk'))])).toEqual([]);
  });

  it('catches one who walks off while it is still in the air', () => {
    expect(aloftDismounts([eagle(3), bilbo(key(0.6, 2, 3.6, 'sit'), key(0.8, 3, 0, 'walk'))]))
      .toEqual([{ rider: 'bilbo', carrier: 'eagle', keyframe: 3 }]);
  });

  it('catches one who stands up on its back and then walks off, still in the air', () => {
    expect(aloftDismounts([eagle(3), bilbo(key(0.5, 2, 3.6, 'sit'), key(0.55, 2, 3.6, 'idle'), key(0.8, 3, 0, 'walk'))]))
      .toEqual([{ rider: 'bilbo', carrier: 'eagle', keyframe: 4 }]);
  });

  it('catches one set down before it lands, one who drops straight down and one left behind', () => {
    expect(aloftDismounts([eagle(0), bilbo(key(0.5, 2, 0, 'idle'))])).toHaveLength(1);
    expect(aloftDismounts([eagle(3), bilbo(key(0.6, 2, 3.6, 'sit'), key(0.8, 2, 0, 'idle'))])).toHaveLength(1);
    const gone = of('eagle', ...eagle(3).keyframes, key(0.65, 6, 0, 'fly'));
    expect(aloftDismounts([gone, bilbo(key(0.7, 2, 3.6, 'sit'), key(0.9, 3, 0, 'walk'))])).toHaveLength(1);
  });

  it('says nothing of one who leaves a bench, or a rider no flier carries', () => {
    const bench = of('bilbo', key(0, 0, 0.3, 'sit'), key(0.5, 0, 0.3, 'sit'), key(0.8, 2, 0, 'walk'));
    expect(aloftDismounts([eagle(3), bench])).toEqual([]);
    expect(aloftDismounts([bilbo(key(0.6, 2, 0.6, 'sit'), key(0.8, 3, 0, 'walk'))])).toEqual([]);
  });
});

describe('crowding in the air (#252)', () => {
  const key = (t: number, x: number, y: number, action: Keyframe['action']): Keyframe => ({ t, x, z: 0, y, action });
  /** A mound a unit and a half high in the middle of level ground. */
  const mound = (x: number) => (Math.abs(x) < 0.5 ? 1.5 : 0);
  const onMound: Track = { characterId: 'a', keyframes: [key(0, 0, 0, 'idle'), key(1, 0, 0, 'idle')] };
  const over = (y: number): Track => ({ characterId: 'b', keyframes: [key(0, -3, y, 'fly'), key(1, 3, y, 'fly')] });

  it('catches a flier going through one who stands on a mound', () => {
    expect(crowding([onMound, over(1.5)], undefined, 200, false, mound)).toHaveLength(1);
  });

  it('leaves alone a flier that only seems level, because the ground there is far below', () => {
    expect(crowding([onMound, over(0)], undefined, 200, false, mound)).toEqual([]);
  });

  it('takes the ground for level when it is not told of it', () => {
    expect(crowding([onMound, over(0)])).toHaveLength(1);
  });
});

describe('crowding', () => {
  const standing = (id: string, x: number, z: number, y?: number) => ({
    characterId: id,
    keyframes: [{ t: 0, x, z, ...y === undefined ? {} : { y }, action: 'idle' as const },
                { t: 1, x, z, ...y === undefined ? {} : { y }, action: 'idle' as const }],
  });

  it('says nothing when everyone has room', () => {
    expect(crowding([standing('a', 0, 0), standing('b', 3, 0)])).toEqual([]);
  });

  it('catches two figures on the same spot, and says they are still', () => {
    const [c] = crowding([standing('a', 0, 0), standing('b', 0, 0)]);
    expect(c.a).toBe('a');
    expect(c.b).toBe('b');
    expect(c.gap).toBe(0);
    expect(c.still).toBe(true);
    expect(c.share).toBe(1);
  });

  it('reports one line per pair, at their worst moment', () => {
    const walker = { characterId: 'b', keyframes: [
      { t: 0, x: -3, z: 0, action: 'walk' as const },
      { t: 1, x: 3, z: 0, action: 'walk' as const },
    ] };
    const found = crowding([standing('a', 0, 0), walker]);
    expect(found).toHaveLength(1);
    expect(found[0].t).toBeCloseTo(0.5, 1);
    expect(found[0].still).toBe(false);
    // Only the moment it passes through, not the whole walk.
    expect(found[0].share).toBeLessThan(0.3);
  });

  it('leaves alone figures on different levels: one on a bench, one beside it', () => {
    expect(crowding([standing('a', 0, 0), standing('b', 0.1, 0, 0.6)])).toEqual([]);
  });

  it('ignores figures parked off the tile, where staging stacks them on purpose', () => {
    expect(crowding([standing('a', 11, 11), standing('b', 11, 11)])).toEqual([]);
  });

  it('gives a bigger figure more room', () => {
    const pair = [standing('troll', 0, 0), standing('hobbit', 0.7, 0)];
    expect(crowding(pair)).toEqual([]);
    expect(crowding(pair, (id) => (id === 'troll' ? 2.2 : 1))).toHaveLength(1);
  });
});

describe('unseen (the Ring, #251)', () => {
  const S = 10; // event seconds, so 0.4 s of fading is 0.04 of t
  const k = (t: number, unseen?: boolean) => ({ t, x: 0, z: 0, ...unseen === undefined ? {} : { unseen } });
  // Puts the Ring on at 0.3, takes it off at 0.7; keyframes that say nothing change nothing.
  const track = { characterId: 'bilbo', keyframes: [k(0), k(0.3, true), k(0.5), k(0.7, false), k(1)] };

  it('is seen before the change, fades over 0.4 s, and holds from that keyframe on', () => {
    expect(unseenAt(track, 0, S)).toBe(0);
    expect(unseenAt(track, 0.3, S)).toBe(0);
    expect(unseenAt(track, 0.32, S)).toBeCloseTo(0.5);
    expect(unseenAt(track, 0.34, S)).toBeCloseTo(1);
    expect(unseenAt(track, 0.6, S)).toBe(1); // past a keyframe that doesn't say
    expect(unseenAt(track, 0.72, S)).toBeCloseTo(0.5);
    expect(unseenAt(track, 0.9, S)).toBe(0);
  });

  it('is the same after a scrub backwards', () => {
    const before = unseenAt(track, 0.31, S);
    unseenAt(track, 0.95, S);
    expect(unseenAt(track, 0.31, S)).toBe(before);
    expect(unseenAt(track, 0.1, S)).toBe(0);
  });

  it('starts unseen without fading when the first keyframe says so', () => {
    expect(unseenAt({ characterId: 'b', keyframes: [k(0, true), k(1)] }, 0, S)).toBe(1);
  });

  it('turns back from where it had got to when the Ring comes off mid-fade', () => {
    const quick = { characterId: 'b', keyframes: [k(0), k(0.3, true), k(0.32, false)] };
    expect(unseenAt(quick, 0.32, S)).toBeCloseTo(0.5);
    expect(unseenAt(quick, 0.34, S)).toBeCloseTo(0.25);
    expect(unseenAt(quick, 0.5, S)).toBe(0);
  });

  it('glints only while going unseen, brightest early in the fade', () => {
    expect(glintAt(track, 0.3, S)).toBe(0);
    expect(glintAt(track, 0.312, S)).toBeCloseTo(1);
    expect(glintAt(track, 0.33, S)).toBeGreaterThan(0);
    expect(glintAt(track, 0.34, S)).toBe(0);
    expect(glintAt(track, 0.712, S)).toBe(0); // coming back
    expect(glintAt({ characterId: 'b', keyframes: [k(0, true), k(1)] }, 0.012, S)).toBe(0);
    expect(glintAt({ characterId: 'b', keyframes: [k(0), k(0.3, true), k(0.5, true)] }, 0.512, S)).toBe(0); // said again
  });
});
