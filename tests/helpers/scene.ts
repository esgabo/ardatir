// What a staged scene is reviewed for (docs/ART.md), as checks on a built `EventDetail` that any
// staging test can share (#249). Pure samplers on the real staging. A character's height is the
// one thing an EventDetail does not carry, so it is read from content/characters/.
//
// Every check fails on nothing to check (no ids, no tracks, no passages, a character nobody has
// written): a misspelt id must never pass for a figure that is where it should be.

import fs from 'node:fs';
import path from 'node:path';
import { expect } from 'vitest';
import YAML from 'yaml';
import { CROWDING_STEPS } from '../../scripts/content/build.ts';
import { passageHash, passageText, type Passage } from '../../scripts/narration/text.ts';
import type { EventDetail, Lang, Track } from '../../src/data/types.ts';
import { EventClock } from '../../src/eventClock.ts';
import { PHONE_ASPECT, PHONE_CHROME, framingAt, inFrame, onScreen } from '../../src/scene/framing.ts';
import { clipLayers, layerTime, type Action } from '../../src/scene/modelClips.ts';
import { SIT_HIP, sitY } from '../../src/scene/seats.ts';
import { lyingMix } from '../../src/scene/sleep.ts';
import { crowding, onTile, samplePose } from '../../src/timeline.ts';

/** Half a figure's width on the ground: a figure at the edge of the shot is whole, not cut. */
const MARGIN = 0.3;
/** How far a keyframe's `y` may be from the seat's. */
const SEAT_SLACK = 0.005;
/** Words a minute a muted visitor is asked to read, at most. */
const PACE = { en: 160, es: 165 } as const;

const EVENTS = path.resolve(import.meta.dirname, '../../content/events');
const CHARACTERS = path.resolve(import.meta.dirname, '../../content/characters');
const scales = new Map<string, number>();

/** `Character.scale` as the build reads it; a character nobody has written is an error, not 1. */
function scaleOf(id: string): number {
  let scale = scales.get(id);
  if (scale === undefined) {
    const file = path.join(CHARACTERS, `${id}.yaml`);
    if (!fs.existsSync(file)) throw new Error(`no character "${id}" in content/characters/`);
    scale = (YAML.parse(fs.readFileSync(file, 'utf8')) as { scale?: number }).scale ?? 1;
    scales.set(id, scale);
  }
  return scale;
}

function trackOf(detail: EventDetail, id: string): Track {
  const track = detail.tracks.find((tr) => tr.characterId === id);
  if (!track) throw new Error(`${detail.id} has no track for "${id}"`);
  return track;
}

/** Each named figure and where it is at t, in a shot that exists. */
function inShot(detail: EventDetail, t: number, ids: readonly string[]) {
  expect(ids.length, 'ids to look for').toBeGreaterThan(0);
  const shot = framingAt(detail.camera, t);
  expect(shot, `${detail.id} has a camera`).toBeDefined();
  return { shot: shot!, figures: ids.map((id) => ({ id, ...samplePose(trackOf(detail, id), t) })) };
}

const where = (id: string, t: number, p: { x: number; z: number }) => `${id} at t = ${t.toFixed(3)} (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`;

/** Each figure is in the square of ground the shot promises, `margin` inside its edge. */
export function expectInFrame(detail: EventDetail, t: number, ids: readonly string[], margin = MARGIN): void {
  const { shot, figures } = inShot(detail, t, ids);
  for (const p of figures) expect(inFrame(shot, p.x, p.z, margin), `${where(p.id, t, p)} is in frame`).toBe(true);
}

/** Each figure is whole on a 390×844 phone, clear of the title bar and the narration card. */
export function expectOnPhone(detail: EventDetail, t: number, ids: readonly string[]): void {
  const { shot, figures } = inShot(detail, t, ids);
  for (const p of figures) expect(onScreen(shot, p.x, p.z, PHONE_ASPECT, MARGIN, PHONE_CHROME), `${where(p.id, t, p)} is whole on a phone`).toBe(true);
}

/** The seat a test names: who sits (which body), and how high above the ground (or between which heights). */
export interface Seat {
  body: keyof typeof SIT_HIP;
  height: number | readonly [low: number, high: number];
}

/**
 * Every keyframe by which one of `ids` sits or plays at some moment between `from` and `to` has a
 * `look` and the seat's `y`. Each id must have one: a figure that never sits has not been seated.
 */
export function expectSeated(detail: EventDetail, ids: readonly string[], from: number, to: number, seat: Seat): void {
  expect(ids.length, 'ids to seat').toBeGreaterThan(0);
  const [low, high] = typeof seat.height === 'number' ? [seat.height, seat.height] : seat.height;
  for (const id of ids) {
    const ks = trackOf(detail, id).keyframes;
    // A pose is held until the next keyframe, and the last one for good.
    const seated = ks.filter((k, i) => (k.action === 'sit' || k.action === 'play') && k.t <= to && (ks[i + 1]?.t ?? Infinity) > from);
    expect(seated.length, `${id} sits between t = ${from} and ${to}`).toBeGreaterThan(0);
    for (const k of seated) {
      expect(k.look, `${id} at ${k.t} has a look`).toBeDefined();
      expect(k.y ?? 0, `${id} at ${k.t} is on the seat`).toBeGreaterThan(sitY(low, seat.body, scaleOf(id)) - SEAT_SLACK);
      expect(k.y ?? 0, `${id} at ${k.t} is on the seat`).toBeLessThan(sitY(high, seat.body, scaleOf(id)) + SEAT_SLACK);
    }
  }
}

/** Every passage can be read muted, on the staging's `duration`, in both languages. */
export function expectReadable(detail: EventDetail): void {
  const passages = detail.narration;
  expect(passages.length, `${detail.id} has narration`).toBeGreaterThan(0);
  passages.forEach((n, i) => {
    const seconds = ((passages[i + 1]?.t ?? 1) - n.t) * detail.durationSeconds;
    for (const lang of ['en', 'es'] as const) {
      const words = (n.text[lang] ?? n.text.en).split(/\s+/).length;
      const wpm = (words * 60) / seconds;
      expect(wpm, `${n.id} (${lang}) is ${Math.round(wpm)} words a minute`).toBeLessThan(PACE[lang]);
    }
  });
}

/**
 * No figure stands in another or runs through one: the build's own rule (`crowding`) at `steps`
 * samples, asked also of the moments when both stand, which a deeper brush on the move would hide.
 * A scene with fliers passes its kit's `ground`, so levels are compared as drawn. Its ponies are
 * counted too.
 */
export function expectNoCrowding(detail: EventDetail, steps = CROWDING_STEPS, ground?: (x: number, z: number) => number): void {
  expect(detail.tracks.length, `${detail.id} has tracks`).toBeGreaterThan(0);
  const through = crowding(detail.tracks, scaleOf, steps, false, ground, detail.beasts).filter((c) => !c.still && c.gap < c.needs * 0.5);
  const standing = crowding(detail.tracks, scaleOf, steps, true, ground, detail.beasts);
  const pairs = [...standing, ...through].map((c) => `${c.a} and ${c.b} at t = ${c.t}: ${c.gap} apart, needs ${c.needs}`);
  expect(pairs, `figures in each other: ${pairs.join('; ')}`).toEqual([]);
}

/**
 * Every length the event's clock can have, and each 10% shorter and longer: the staging's (the audio
 * off) and each take's in content/, a stale one too, since a new take of the words will be near it.
 */
export function everyClock(detail: EventDetail): [name: string, seconds: number][] {
  const dir = fs.readdirSync(EVENTS).flatMap((age) => fs.readdirSync(path.join(EVENTS, age)).map((e) => path.join(EVENTS, age, e)))
    .find((e) => e.endsWith(`-${detail.id}`));
  if (!dir) throw new Error(`no event "${detail.id}" in content/events/`);
  const audio = path.join(dir, 'audio');
  const takes = fs.existsSync(audio) ? fs.readdirSync(audio).filter((f) => f.endsWith('.yaml')) : [];
  const clocks: [string, number][] = [['audio off', detail.durationSeconds],
    ...takes.map((f): [string, number] => [f.slice(0, -5), (YAML.parse(fs.readFileSync(path.join(audio, f), 'utf8')) as { duration: number }).duration])];
  return clocks.flatMap(([name, s]): [string, number][] => [[name, s], [`${name}, 10% shorter`, s * 0.9], [`${name}, 10% longer`, s * 1.1]]);
}

/**
 * What a new take would do to an event whose recording is stale: the old take's length for every
 * passage that still reads as it did, and its reading rate for the others.
 */
export function oldTakeClock(e: EventDetail, lang: Lang): EventClock {
  const age = fs.readdirSync(EVENTS).find((a) => fs.readdirSync(path.join(EVENTS, a)).some((f) => f.endsWith(`-${e.id}`)));
  if (!age) throw new Error(`no event "${e.id}" in content/events/`);
  const dir = path.join(EVENTS, age, fs.readdirSync(path.join(EVENTS, age)).find((f) => f.endsWith(`-${e.id}`))!);
  const take = YAML.parse(fs.readFileSync(path.join(dir, 'audio', `${lang}.yaml`), 'utf8')) as {
    duration: number; starts: Record<string, number>; passages: Record<string, string>;
  };
  const written = YAML.parse(fs.readFileSync(path.join(dir, 'narration.yaml'), 'utf8')) as ({ id: string } & Passage['text'])[];
  const words = (text: string) => text.split(/\s+/).length;
  // A passage's length on the take: from its start to the next start the take has.
  const taken = (id: string) => {
    const from = take.starts[id]!;
    return Math.min(take.duration, ...Object.values(take.starts).filter((at) => at > from)) - from;
  };
  const same = new Set(written.filter((p) => take.passages[p.id] === passageHash({ id: p.id, text: p }, lang)).map((p) => p.id));
  const kept = e.narration.filter((n) => same.has(n.id));
  const rate = kept.reduce((sum, n) => sum + words(passageText({ id: n.id, text: n.text }, lang)), 0) / kept.reduce((sum, n) => sum + taken(n.id), 0);
  const starts: number[] = [];
  let duration = 0;
  for (const n of e.narration) {
    starts.push(duration);
    duration += same.has(n.id) ? taken(n.id) : words(n.text[lang]!) / rate;
  }
  return new EventClock({ ...e, audioFiles: { [lang]: { src: '', starts, duration } } }, lang);
}

/** Where in its clip of `action` (0 → 1) a figure is drawn at t on a clock of `seconds`, and how much it weighs. */
export function clipAt(track: Track, t: number, seconds: number, clipSeconds: number, action: Action = 'fight') {
  const layer = clipLayers(lyingMix(track, t, seconds), seconds, t, 0).find((l) => l.action === action);
  return layer && { phase: layerTime(layer, clipSeconds) / clipSeconds, w: layer.w };
}

/** A `fight` that stands and has no moment a clock could move: a melee, a heave, a hand turning a key. */
export interface GeneralFighting {
  who: readonly string[];
  from: number;
  to: number;
  /** Sounds heard meanwhile that are not the clip's own strokes (something else falling). */
  cues?: readonly string[];
  why: string;
}

/**
 * No moment is tied to a looping clip (#458). A `fight` that stands loops on `t` × the clock's length,
 * which is each recording's, so what happens in it moves with the language: every one is done `once`
 * (a keyframe a stroke) or listed as `general` fighting, with no sound and no flash of light in it
 * but those the entry names. An entry, a figure or a sound of one that answers to nothing fails too.
 * Flown fire (`fly-fire`) has its flame out all through and is not asked; nor is an army, whose
 * fighting is drawn on `ambient`.
 */
export function expectNoTiedLoops(detail: EventDetail, general: readonly GeneralFighting[] = []): void {
  const moments = [
    ...(detail.sound ?? []).map((s) => ({ t: s.t, name: s.cue as string })),
    ...(detail.light ?? []).filter((l) => l.preset === 'flash').map((l) => ({ t: l.t, name: 'flash' })),
  ];
  const used = general.map(() => new Set<string>());
  const problems: string[] = [];
  for (const track of detail.tracks) {
    const ks = track.keyframes;
    ks.forEach((k, i) => {
      const from = k.t, to = ks[i + 1]?.t ?? 1;
      if (to <= from || k.once || samplePose(track, (from + to) / 2).action !== 'fight') return;
      const id = track.characterId;
      const n = general.findIndex((g) => g.who.includes(id) && from >= g.from && to <= g.to);
      if (n < 0) {
        problems.push(`${id} fights on a loop from ${from} to ${to}: make each stroke \`once\`, or list it as general fighting`);
        return;
      }
      used[n]!.add(id);
      for (const m of moments.filter((m) => m.t >= from && m.t < to)) {
        if (general[n]!.cues?.includes(m.name)) used[n]!.add(`cue ${m.name}`);
        else problems.push(`${m.name} at ${m.t} falls in ${id}'s looping fight, which moves with the clock`);
      }
    });
  }
  general.forEach((g, n) => {
    for (const id of g.who) if (!used[n]!.has(id)) problems.push(`general fighting (${g.why}): ${id} from ${g.from} to ${g.to} answers to nothing`);
    for (const c of g.cues ?? []) if (!used[n]!.has(`cue ${c}`)) problems.push(`general fighting (${g.why}): no ${c} is heard in it`);
  });
  expect(problems, `${detail.id}: ${problems.join('; ')}`).toEqual([]);
}

/** Seconds a figure may stay in its step once it has stopped: a stop runs into the next pose. */
const STEP_SECONDS = 0.3;
/** Slower than this, in tile units a second, a figure is standing, whatever its keyframes say. */
const STANDING = 0.1;

/**
 * Nobody marches on the spot (#301). A figure plays the action of the keyframe it stands on, so one
 * that has arrived, or is held where it is, on a `walk` or `run` key steps in place until the next:
 * say `idle` (or `talk`) there, with an `idle` key just after a walk's last. Asked of whoever is on
 * the tile, at the longest length the event's clock can have.
 */
export function expectNoMarkingTime(detail: EventDetail): void {
  expect(detail.tracks.length, `${detail.id} has tracks`).toBeGreaterThan(0);
  const seconds = Math.max(...everyClock(detail).map(([, s]) => s));
  const problems: string[] = [];
  for (const track of detail.tracks) {
    const ks = track.keyframes;
    let from: number | undefined;
    const stops = (to: number) => {
      const s = from === undefined ? 0 : (to - from) * seconds;
      if (s > STEP_SECONDS) problems.push(`${track.characterId} marches on the spot from ${from} to ${to} (${s.toFixed(1)} s)`);
      from = undefined;
    };
    ks.forEach((k, i) => {
      const to = ks[i + 1]?.t ?? 1;
      if (to <= k.t) return;
      const next = ks[i + 1] ?? k, pose = samplePose(track, (k.t + to) / 2);
      const stands = Math.hypot(next.x - k.x, next.z - k.z) < STANDING * (to - k.t) * seconds;
      if (stands && onTile(pose) && (pose.action === 'walk' || pose.action === 'run')) from ??= k.t;
      else stops(k.t);
    });
    stops(1);
  }
  expect(problems, `${detail.id}: ${problems.join('; ')}`).toEqual([]);
}
