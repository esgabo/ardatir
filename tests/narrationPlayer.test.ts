// The recording player (src/narration.ts): nothing is requested until the visitor starts it, and
// the clock waits for the first words (#193).

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HOLD_SECONDS, Narration, type AudioLike } from '../src/narration.ts';

class FakeAudio implements AudioLike {
  paused = true;
  seeking = false;
  ended = false;
  readyState = 0;
  plays = 0;
  loads = 0;
  src: string | null;
  seeks: number[] = [];
  private at = 0;
  private listeners = new Map<string, (() => void)[]>();
  private reject: (e: unknown) => void = () => {};

  constructor(src: string) { this.src = src; }
  get currentTime(): number { return this.at; }
  /** The recording running on by itself: not a seek. */
  runTo(v: number): void { this.at = v; }
  /** A seek: done at once unless `seeking` says it is still on its way. */
  set currentTime(v: number) { this.at = v; this.seeks.push(v); if (!this.seeking) this.emit('seeked'); }
  play(): Promise<void> {
    this.plays++;
    this.paused = false;
    return new Promise((_, reject) => { this.reject = reject; });
  }
  pause(): void { this.paused = true; }
  load(): void { this.loads++; }
  removeAttribute(): void { this.src = null; }
  addEventListener(type: string, fn: () => void): void { this.listeners.set(type, [...this.listeners.get(type) ?? [], fn]); }
  emit(type: string): void { for (const fn of this.listeners.get(type) ?? []) fn(); }
  async refuse(name: string): Promise<void> {
    this.paused = true;
    this.reject(Object.assign(new Error(name), { name }));
    await Promise.resolve();
  }
}

const EVENT = { id: 'ainulindale', narration: [], durationSeconds: 60, audioFiles: { en: { src: 'data/audio/ainulindale/en.mp3', duration: 60, starts: [] } } };

function player(lang: 'en' | null = 'en') {
  const requests: FakeAudio[] = [];
  const narration = new Narration(EVENT, lang, { duration: 60 }, (src) => {
    const a = new FakeAudio(src);
    requests.push(a);
    return a;
  });
  return { narration, requests };
}

/** A visitor pressed play and the recording has arrived. */
function playing() {
  const p = player();
  p.narration.start(0);
  const a = p.requests[0];
  a.readyState = 4;
  a.emit('loadedmetadata');
  a.emit('playing');
  return { ...p, a };
}

describe('narration player', () => {
  it('the front door requests no audio: the event opens paused', () => {
    const { narration, requests } = player();
    for (let i = 0; i < 100; i++) { narration.sync(0, false); narration.holds(0.016); }
    expect(requests).toEqual([]);
  });

  it('the front door requests no audio: the opening plays the Ainulindalë by itself', () => {
    const { narration, requests } = player();
    for (let at = 0; at < 60; at += 0.5) {
      expect(narration.holds(0.5)).toBe(false);
      narration.sync(at, true);
    }
    expect(requests).toEqual([]);
    expect(narration.started).toBe(false);
    expect(narration.available).toBe(true);
  });

  it('requests the one recording when the visitor starts it, and only once', () => {
    const { narration, requests } = player();
    narration.start(0);
    narration.start(0);
    narration.sync(0, true);
    expect(requests.map((a) => a.src)).toEqual(['data/audio/ainulindale/en.mp3']);
    expect(requests[0].plays).toBe(1);
    expect(narration.started).toBe(true);
  });

  it('requests nothing with no recording, or muted', () => {
    const silent = player(null);
    silent.narration.start(0);
    const muted = player();
    muted.narration.muted = true;
    muted.narration.start(0);
    expect([...silent.requests, ...muted.requests]).toEqual([]);
  });

  it('holds the clock until the first words can be heard', () => {
    const { narration, requests } = player();
    narration.start(0);
    expect(narration.holds(0.5)).toBe(true);
    expect(narration.holds(0.5)).toBe(true);
    requests[0].emit('playing');
    expect(narration.holds(0.016)).toBe(false);
  });

  it('lets the scene go on if the recording is slow, without seeking until it plays', () => {
    const { narration, requests } = player();
    narration.start(0);
    requests[0].readyState = 1;
    expect(narration.holds(HOLD_SECONDS - 0.1)).toBe(true);
    expect(narration.holds(0.2)).toBe(false);
    narration.sync(2, true);
    narration.sync(4, true);
    expect(requests[0].seeks.filter((s) => s !== 0)).toEqual([]);
    requests[0].emit('playing');
    narration.sync(5, true);
    expect(requests[0].currentTime).toBe(5);
  });

  it('seeks to where the scene stands once the length is known', () => {
    const { narration, requests } = player();
    narration.start(30);
    expect(requests[0].seeks).toEqual([]);
    requests[0].readyState = 1;
    requests[0].emit('loadedmetadata');
    expect(requests[0].currentTime).toBe(30);
  });

  it('a refused play does not freeze the scene or retry every frame; the next click tries again', async () => {
    const { narration, requests } = player();
    narration.start(0);
    await requests[0].refuse('NotAllowedError');
    expect(narration.holds(0.016)).toBe(false);
    narration.sync(1, true);
    narration.sync(2, true);
    expect(requests[0].plays).toBe(1);
    expect(narration.started).toBe(false);
    narration.start(2);
    expect(requests[0].plays).toBe(2);
  });

  it('a recording that fails to load releases the clock and is not available', () => {
    const { narration, requests } = player();
    narration.start(0);
    requests[0].emit('error');
    expect(narration.holds(0.016)).toBe(false);
    expect(narration.available).toBe(false);
  });

  it('follows the clock once playing: pauses, seeks and resumes', () => {
    const { narration, a } = playing();
    narration.sync(10, true);
    expect(a.currentTime).toBe(10);
    narration.sync(10, false);
    expect(a.paused).toBe(true);
    narration.sync(10, true);
    expect(a.paused).toBe(false);
  });

  it('disposing stops the download', () => {
    const { narration, a } = playing();
    narration.dispose();
    expect(a.src).toBeNull();
    expect(a.loads).toBe(1);
    expect(narration.started).toBe(false);
  });

  // The budget check replays the player, not the app: the app must not start it unasked.
  it('the opening plays without starting the recording itself (main.ts)', () => {
    const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
    const body = /\nfunction startOpening\(\)[\s\S]*?\n}\n/.exec(main)?.[0];
    expect(body).toBeDefined();
    expect(body).not.toMatch(/setPlaying\(|narration\.start\(/);
  });
});

const DT = 1 / 60;

/** The app's frame, as main.ts runs it: `elapsed` real seconds go by, and the recording with them. */
function frames(p: ReturnType<typeof playing>) {
  const scene = {
    at: 0,
    /** `voice`: how far the recording itself got in that time (all of it, unless it stalls). */
    frame(elapsed: number, voice = elapsed): number {
      if (!p.a.paused && voice) p.a.runTo(p.a.currentTime + voice);
      if (!p.narration.holds(elapsed)) scene.at = p.narration.advance(scene.at, Math.min(elapsed, 0.1), elapsed);
      p.narration.sync(scene.at, true);
      return scene.at;
    },
    run(seconds: number, voice = DT): void { for (let s = 0; s < seconds; s += DT) scene.frame(DT, voice); },
  };
  return scene;
}

// A seek in a playing recording is a break the visitor hears (#239).
describe('while the recording plays, it leads the scene', () => {
  // Measured on #239: `playing` fired, the position stood still, the scene ran on and a seek
  // forward every quarter second restarted the output each time.
  it('is not sought while its output is still starting: the scene waits for it', () => {
    const p = playing();
    const scene = frames(p);
    scene.run(1, 0);
    expect(p.a.seeks).toEqual([]);
    scene.run(1);
    expect(p.a.seeks).toEqual([]);
    expect(Math.abs(scene.at - p.a.currentTime)).toBeLessThanOrEqual(0.11);
  });

  it('a long frame never seeks the voice back: the scene catches it up', () => {
    const p = playing();
    const scene = frames(p);
    scene.run(1);
    scene.frame(0.8);
    scene.frame(0.5);
    expect(p.a.seeks).toEqual([]);
    expect(scene.at).toBeCloseTo(p.a.currentTime, 5);
  });

  it('nor do many frames just over the cap, which lose a little each', () => {
    const p = playing();
    const scene = frames(p);
    for (let i = 0; i < 40; i++) scene.frame(0.15);
    expect(p.a.seeks).toEqual([]);
    expect(Math.abs(scene.at - p.a.currentTime)).toBeLessThanOrEqual(0.1);
  });

  it('a late "playing" event, after a long task at the start, does not rewind the first words', () => {
    const { narration, requests } = player();
    narration.start(0);
    const a = requests[0];
    a.readyState = 4;
    a.emit('loadedmetadata');
    a.runTo(0.6); // heard for 0.6 s before the page could take the event
    a.emit('playing');
    const at = narration.advance(0, DT, DT);
    narration.sync(at, true);
    expect(at).toBeCloseTo(0.6, 5);
    expect(a.seeks).toEqual([]);
  });

  it('runs on its own steps while the voice is with it, however coarsely the voice reports', () => {
    const p = playing();
    const scene = frames(p);
    let last = 0;
    for (let i = 1; i <= 120; i++) {
      const at = scene.frame(DT, i % 3 ? 0 : 3 * DT); // a currentTime that moves every third frame
      expect(at - last).toBeCloseTo(DT, 5);
      last = at;
    }
    expect(p.a.seeks).toEqual([]);
  });

  it('waits for a voice that stalls, and neither skips nor repeats a word when it goes on', () => {
    const p = playing();
    const scene = frames(p);
    scene.run(2);
    scene.run(1.5, 0);
    expect(scene.at - p.a.currentTime).toBeLessThanOrEqual(0.11);
    scene.run(1);
    expect(p.a.seeks).toEqual([]);
    expect(Math.abs(scene.at - p.a.currentTime)).toBeLessThanOrEqual(0.11);
  });

  it('goes on without a voice that has stopped for good, and does not freeze again and again', () => {
    const p = playing();
    const scene = frames(p);
    scene.run(2);
    const stalled = p.a.currentTime;
    scene.run(HOLD_SECONDS + 2, 0);
    expect(scene.at).toBeGreaterThan(stalled + 1.8);
    let held = 0;
    for (let i = 0; i < 600; i++) { const before = scene.at; if (scene.frame(DT, 0) <= before) held++; }
    expect(held).toBe(0);
  });

  it('follows a scrub forward and back while playing: the voice is sent there, not the scene brought back', () => {
    const p = playing();
    const scene = frames(p);
    scene.run(2);
    for (const to of [30, 5]) {
      scene.at = to;
      scene.frame(DT);
      expect(p.a.currentTime).toBeCloseTo(to + DT, 5);
      scene.run(1);
      expect(scene.at).toBeGreaterThan(to + 0.9);
      expect(scene.at).toBeLessThan(to + 1.2);
    }
  });

  it('does not go back to where the voice still is while a seek is on its way', () => {
    const p = playing();
    const scene = frames(p);
    scene.run(20);
    p.a.seeking = true; // the browser takes its time: currentTime moves only when it is done
    scene.at = 5;
    for (let i = 0; i < 10; i++) scene.frame(DT, 0);
    expect(scene.at).toBeLessThan(5.3);
    p.a.seeking = false;
    scene.run(1);
    expect(scene.at).toBeLessThan(6.5);
  });

  it('never passes the end, and does not wait on a recording that has finished', () => {
    const p = playing();
    const scene = frames(p);
    scene.at = 59.5;
    scene.frame(DT);
    scene.frame(2);
    expect(scene.at).toBe(60);
    const short = playing();
    const s = frames(short);
    s.run(1);
    short.a.ended = true;
    const before = s.at;
    s.run(0.5, 0);
    expect(s.at).toBeCloseTo(before + 0.5, 1);
  });

  it('with no voice the scene runs on its own steps, as before', () => {
    const { narration } = player(null);
    expect(narration.advance(1, 0.1, 0.8)).toBeCloseTo(1.1, 10);
  });

  it('the frame loop moves the playhead through the player (main.ts)', () => {
    const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
    expect(main).toMatch(/playhead = narration\.advance\(playhead, dt, elapsed\)/);
  });
});
