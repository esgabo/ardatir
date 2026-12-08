// The recording player (src/narration.ts): nothing is requested until the visitor starts it, and
// the clock waits for the first words (#193).

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HOLD_SECONDS, Narration, type AudioLike } from '../src/narration.ts';

class FakeAudio implements AudioLike {
  paused = true;
  seeking = false;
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
  set currentTime(v: number) { this.at = v; this.seeks.push(v); }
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
