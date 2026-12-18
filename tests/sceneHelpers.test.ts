// The scene-review helper (tests/helpers/scene.ts, #249): each of its checks passes a fixture that
// holds and fails one that breaks it, so a staging test that leans on it is leaning on something.
// Also `checkAnimated`'s `recordings: false`, which the Quest of Erebor's own test uses.

import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkAnimated } from '../scripts/content/animated.ts';
import type { CameraKey, EventDetail, Keyframe, Track } from '../src/data/types.ts';
import { sitY } from '../src/scene/seats.ts';
import { clipAt, everyClock, expectInFrame, expectNoCrowding, expectNoMarkingTime, expectNoTiedLoops, expectOnPhone, expectReadable, expectSeated } from './helpers/scene.ts';

const track = (characterId: string, ...keyframes: Keyframe[]): Track => ({ characterId, keyframes });
const at = (x: number, z: number): Keyframe => ({ t: 0, x, z });
/** Only what the helper reads; the rest of an EventDetail is nothing to it. */
const detail = (over: Partial<EventDetail>): EventDetail => ({ id: 'fixture', durationSeconds: 60, narration: [], tracks: [], ...over }) as EventDetail;
const camera: CameraKey[] = [{ t: 0, x: 0, z: 0, width: 4, portrait: 2 }];

describe('expectInFrame', () => {
  const d = detail({ camera, tracks: [track('bilbo', at(0, 0)), track('dwalin', at(1.9, 0))] });

  it('passes a figure inside the shot', () => expectInFrame(d, 0, ['bilbo']));
  it('fails a figure within the margin of the edge', () => {
    expect(() => expectInFrame(d, 0, ['bilbo', 'dwalin'])).toThrow(/dwalin/);
    expectInFrame(d, 0, ['dwalin'], 0);
  });
  it('fails a figure with no track, an empty list, and an event with no camera', () => {
    expect(() => expectInFrame(d, 0, ['thorin'])).toThrow(/thorin/);
    expect(() => expectInFrame(d, 0, [])).toThrow();
    expect(() => expectInFrame(detail({ tracks: d.tracks }), 0, ['bilbo'])).toThrow();
  });
});

describe('expectOnPhone', () => {
  // inside the 4-wide square of a monitor, but off the side of the 2-wide column of a phone
  const d = detail({ camera, tracks: [track('bilbo', at(0, 0)), track('dwalin', at(1.5, -1.5))] });

  it('passes a figure whole on the phone', () => expectOnPhone(d, 0, ['bilbo']));
  it('fails a figure a monitor shows and a phone does not', () => {
    expectInFrame(d, 0, ['dwalin']);
    expect(() => expectOnPhone(d, 0, ['dwalin'])).toThrow(/dwalin/);
  });
});

describe('expectSeated', () => {
  const seat = { body: 'dwarf', height: 0.21 } as const;
  const y = sitY(0.21, 'dwarf', 1.32); // Dwalin's own scale, which the helper has to look up
  const sit: Keyframe = { t: 0.5, x: 0, z: 0, y, action: 'sit', look: { x: 0, z: 1 } };
  const seated = (k: Partial<Keyframe>) => detail({ tracks: [track('dwalin', at(0, 0), { ...sit, ...k })] });

  it('passes a figure on its seat, looking', () => expectSeated(seated({}), ['dwalin'], 0.6, 1, seat));
  it('takes a range of seat heights', () => {
    expectSeated(seated({ y: sitY(0.22, 'dwarf', 1.32) }), ['dwalin'], 0, 1, { body: 'dwarf', height: [0.21, 0.23] });
  });
  it('fails a y that is not the seat\'s', () => {
    expect(() => expectSeated(seated({ y: y + 0.02 }), ['dwalin'], 0, 1, seat)).toThrow(/dwalin/);
    expect(() => expectSeated(seated({ y: undefined, action: 'play' }), ['dwalin'], 0, 1, { body: 'dwarf', height: 0.4 })).toThrow(/dwalin/);
  });
  it('fails a seated figure with no look', () => {
    expect(() => expectSeated(seated({ look: undefined }), ['dwalin'], 0, 1, seat)).toThrow(/look/);
  });
  it('fails a figure that never sits in the window', () => {
    expect(() => expectSeated(seated({}), ['dwalin'], 0, 0.4, seat)).toThrow(/dwalin/);
  });
  it('checks a seat taken before the window and held into it', () => {
    expect(() => expectSeated(seated({ y: y + 0.02 }), ['dwalin'], 0.8, 0.9, seat)).toThrow(/dwalin/);
  });
});

describe('expectReadable', () => {
  const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ');
  // 60 s: one passage of the whole event, so its words are its words a minute
  const passage = (en: number, es?: number) => detail({ narration: [{ id: 'p', t: 0, text: { en: words(en), ...es ? { es: words(es) } : {} } }] });

  it('passes a calm pace in both languages', () => expectReadable(passage(159, 164)));
  it('fails English at 160 words a minute', () => expect(() => expectReadable(passage(160, 100))).toThrow(/en/));
  it('fails Spanish at 165', () => expect(() => expectReadable(passage(100, 165))).toThrow(/es/));
  it('times a passage up to the next one', () => {
    const two = detail({ narration: [{ id: 'a', t: 0, text: { en: words(80) } }, { id: 'b', t: 0.25, text: { en: 'word' } }] });
    expect(() => expectReadable(two)).toThrow(/a \(en\)/);
  });
  it('fails an event with no narration', () => expect(() => expectReadable(detail({}))).toThrow());
});

describe('expectNoCrowding', () => {
  it('passes figures standing apart', () => expectNoCrowding(detail({ tracks: [track('bilbo', at(0, 0)), track('dwalin', at(2, 0))] })));
  it('fails two figures in one spot', () => {
    expect(() => expectNoCrowding(detail({ tracks: [track('bilbo', at(0, 0)), track('dwalin', at(0.1, 0))] }))).toThrow(/bilbo and dwalin/);
  });
  it('measures each figure at its own scale: trolls need more room than hobbits', () => {
    const pair = (a: string, b: string) => detail({ tracks: [track(a, at(0, 0)), track(b, at(0.7, 0))] });
    expectNoCrowding(pair('bilbo', 'frodo'));
    expect(() => expectNoCrowding(pair('bert', 'tom'))).toThrow(/bert and tom/);
  });
  it('sees a run through one another that falls between coarse samples', () => {
    const run = detail({ tracks: [track('bilbo', at(0, 0)), track('dwalin', at(-6, 0), { t: 0.5025, x: -6, z: 0 }, { t: 0.5075, x: 6, z: 0 })] });
    expectNoCrowding(run, 100);
    expect(() => expectNoCrowding(run)).toThrow(/bilbo and dwalin/);
  });
  it('sees figures standing in each other when they brush deeper while moving', () => {
    // two hobbits need 0.492: they stand at 0.9 of it, and once step in to 0.6 of it and back
    const run = detail({ tracks: [
      track('bilbo', at(0, 0)),
      track('frodo', at(0.443, 0), { t: 0.5, x: 0.443, z: 0 }, { t: 0.6, x: 0.295, z: 0 }, { t: 0.7, x: 0.443, z: 0 }),
    ] });
    expect(() => expectNoCrowding(run)).toThrow(/bilbo and frodo at t = 0: 0\.443/);
  });
  it('compares levels as drawn on the ground it is given: a hoverer over a hollow is not in one on a mound', () => {
    const mound = (x: number) => (x < 0.2 ? 1.5 : 0);
    const scene = detail({ tracks: [track('bilbo', at(0, 0)), track('dwalin', { ...at(0.4, 0), action: 'fly' })] });
    expect(() => expectNoCrowding(scene)).toThrow(/bilbo and dwalin/);
    expectNoCrowding(scene, 100, mound);
  });
  it('fails a character it does not know, rather than taking it for one of scale 1', () => {
    expect(() => expectNoCrowding(detail({ tracks: [track('nobody-at-all', at(0, 0))] }))).toThrow(/nobody-at-all/);
  });
});

describe('checkAnimated without recordings', () => {
  const problems = (options?: { recordings?: boolean }) => {
    const found: string[] = [];
    const bare = detail({ audioFiles: {}, tracks: [] });
    checkAnimated((m) => found.push(m), bare, () => undefined, new Set(['en']), path.resolve(import.meta.dirname, '../assets'), options);
    return found;
  };

  it('asks for both recordings unless told not to', () => {
    expect(problems().filter((m) => /recording/.test(m))).toHaveLength(2);
    expect(problems({ recordings: true })).toEqual(problems());
  });
  it('skips the recordings and nothing else', () => {
    expect(problems({ recordings: false })).toEqual(problems().filter((m) => !/recording/.test(m)));
    expect(problems({ recordings: false })).toHaveLength(3); // set, light, camera
  });
});

describe('expectNoTiedLoops', () => {
  const still = (t: number, over: Partial<Keyframe> = {}): Keyframe => ({ t, x: 0, z: 0, ...over });
  const striking = (once: boolean) => track('thorin', still(0), still(0.2, { action: 'fight', ...once ? { once } : {} }), still(0.4), still(1));
  const general = [{ who: ['thorin'], from: 0.2, to: 0.4, why: 'a melee' }];

  it('passes a stroke done once, sound and all', () => {
    expectNoTiedLoops(detail({ tracks: [striking(true)], sound: [{ t: 0.3, cue: 'crack' }] }));
  });
  it('fails a looping fight nobody has said has no moment in it', () => {
    expect(() => expectNoTiedLoops(detail({ tracks: [striking(false)] }))).toThrow(/thorin fights on a loop from 0.2 to 0.4/);
  });
  it('passes it listed as general fighting, and fails a window that does not hold it', () => {
    expectNoTiedLoops(detail({ tracks: [striking(false)] }), general);
    expect(() => expectNoTiedLoops(detail({ tracks: [striking(false)] }), [{ ...general[0]!, to: 0.3 }])).toThrow(/fights on a loop/);
  });
  it('fails a sound or a flash inside general fighting, unless the entry names the sound', () => {
    const heard = detail({ tracks: [striking(false)], sound: [{ t: 0.3, cue: 'crack' }] });
    expect(() => expectNoTiedLoops(heard, general)).toThrow(/crack at 0.3/);
    expectNoTiedLoops(heard, [{ ...general[0]!, cues: ['crack'] }]);
    const lit = detail({ tracks: [striking(false)], light: [{ t: 0.3, preset: 'flash' }] });
    expect(() => expectNoTiedLoops(lit, general)).toThrow(/flash at 0.3/);
  });
  it('fails an entry, a figure or a cue in it that answers to nothing', () => {
    const d = detail({ tracks: [striking(false)] });
    expect(() => expectNoTiedLoops(detail({ tracks: [striking(true)] }), general)).toThrow(/thorin.*nothing/);
    expect(() => expectNoTiedLoops(d, [{ ...general[0]!, who: ['thorin', 'balin'] }])).toThrow(/balin.*nothing/);
    expect(() => expectNoTiedLoops(d, [{ ...general[0]!, cues: ['clang'] }])).toThrow(/clang/);
  });
  it('leaves alone what moves, and fire breathed in flight', () => {
    expectNoTiedLoops(detail({ tracks: [track('thorin', still(0, { action: 'fight' }), still(1, { x: 3 }))] }));
    const air = (t: number, x: number, action: Keyframe['action']) => still(t, { x, y: 2, action });
    expectNoTiedLoops(detail({ tracks: [track('smaug', air(0, 0, 'idle'), air(0.3, 3, 'fly'), air(0.5, 3, 'fight'), air(1, 6, 'fight'))] }));
  });
});

describe('expectNoMarkingTime', () => {
  // a real id, for its clocks: 90 s muted, 97.9 s at the longest
  const scene = (...ks: Keyframe[]) => detail({ id: 'bilbo-meets-smaug', durationSeconds: 90, tracks: [track('balin', ...ks)] });
  const key = (t: number, x: number, action: Keyframe['action']): Keyframe => ({ t, x, z: 0, action });

  it('passes a walk that ends on an idle key', () => {
    expectNoMarkingTime(scene(key(0, 0, 'idle'), key(0.1, 2, 'walk'), key(0.102, 2, 'idle'), key(1, 2, 'idle')));
  });
  it('fails a figure held in place on walk keys, and adds up the keys', () => {
    expect(() => expectNoMarkingTime(scene(key(0, 0, 'idle'), key(0.1, 0, 'walk'), key(0.102, 0, 'walk'), key(0.104, 0, 'run'), key(0.106, 0, 'idle'))))
      .toThrow(/balin marches on the spot from 0.1 to 0.106/);
  });
  it('fails one left on its last walk key to the end, and one that creeps too slowly to be walking', () => {
    expect(() => expectNoMarkingTime(scene(key(0, 0, 'idle'), key(0.1, 2, 'walk')))).toThrow(/from 0.1 to 1/);
    expect(() => expectNoMarkingTime(scene(key(0, 0, 'walk'), key(1, 0.5, 'walk')))).toThrow(/from 0 to 1/);
  });
  it('leaves alone whoever is off the tile, sits, or fights', () => {
    expectNoMarkingTime(scene(key(0, 0, 'idle'), key(0.1, 8, 'walk')));
    expectNoMarkingTime(scene(key(0, 0, 'sit'), key(0.5, 0, 'fight')));
  });
});

describe('a clip on every clock', () => {
  it('reads each length the clock can have: the staging, each take, stale ones too, and 10% either way', () => {
    const clocks = everyClock({ id: 'bilbo-meets-smaug', durationSeconds: 90 } as EventDetail).map(([, s]) => s);
    for (const s of [90, 80.66, 88.96]) expect(clocks).toEqual(expect.arrayContaining([s, s * 0.9, s * 1.1]));
    expect(clocks).toHaveLength(9);
  });
  it('is where the diorama draws it: a loop on the clock, a stroke done once on its keyframes', () => {
    const d = track('thorin', { t: 0, x: 0, z: 0, action: 'fight' }, { t: 1, x: 0, z: 0 });
    expect(clipAt(d, 0.5, 10, 2)).toEqual({ phase: 0.5, w: 1 }); // 5 s into a 2 s clip
    d.keyframes[0]!.once = true;
    expect(clipAt(d, 0.25, 10, 2)).toEqual({ phase: 0.25, w: 1 });
  });
});
