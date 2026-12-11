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
import type { EventDetail, Track } from '../../src/data/types.ts';
import { PHONE_ASPECT, PHONE_CHROME, framingAt, inFrame, onScreen } from '../../src/scene/framing.ts';
import { SIT_HIP, sitY } from '../../src/scene/seats.ts';
import { crowding, samplePose } from '../../src/timeline.ts';

/** Half a figure's width on the ground: a figure at the edge of the shot is whole, not cut. */
const MARGIN = 0.3;
/** How far a keyframe's `y` may be from the seat's. */
const SEAT_SLACK = 0.005;
/** Words a minute a muted visitor is asked to read, at most. */
const PACE = { en: 160, es: 165 } as const;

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
