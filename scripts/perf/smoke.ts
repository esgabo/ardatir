// The smoke checks every profile runs (#184): the front door draws something, the Unexpected Party
// is whole and plays to its end without a console error, and on a phone its caption stays on the
// screen. What fails and how it is said is pure, so it is tested without a browser; run.ts drives.

import { PROFILES } from './profiles.ts';

export const SMOKE = {
  frontDoor: '#/?quality=medium&audio=off',
  /** The front door opens on the Void, which is meant to be all but black: look when Arda is there. */
  frontDoorT: 0.72,
  party: 'the Unexpected Party',
  partyHash: '#/event/unexpected-party?t=0&quality=low&audio=off',
};

/** A channel this far from the background is something drawn, not a rounding. */
const SHADE = 8;
/** The least share of samples that must be something other than the background. */
const DRAWN = 0.01;
/** A rect may fall this far outside by rounding. */
const ROUNDING = 0.5;

export interface CanvasSample { sampled: number; differing: number }

/** How many of the sampled RGBA pixels differ from the background, the colour seen most. */
export function canvasSample(rgba: readonly number[]): CanvasSample {
  const pixels = Array.from({ length: rgba.length / 4 }, (_, i) => rgba.slice(i * 4, i * 4 + 4));
  const seen = new Map<string, number>();
  for (const p of pixels) seen.set(p.join(), (seen.get(p.join()) ?? 0) + 1);
  const background = [...seen].sort((a, b) => b[1] - a[1])[0]?.[0].split(',').map(Number) ?? [];
  return { sampled: pixels.length, differing: pixels.filter((p) => p.some((v, i) => Math.abs(v - background[i]) > SHADE)).length };
}

export const blank = (c: CanvasSample) => c.differing === 0 || c.differing < c.sampled * DRAWN;

/** The caption as the page had it at one passage. */
export interface CaptionSeen {
  t: number;
  text: string;
  box: { left: number; top: number; right: number; bottom: number };
  viewport: { width: number; height: number };
  /** Its words do not all fit in its own box. */
  clipped: boolean;
}

export function captionProblem({ t, text, box, viewport, clipped }: CaptionSeen): string | undefined {
  const where = `the caption at t=${t}`;
  if (!text.trim() || box.right <= box.left || box.bottom <= box.top) return `${where} is not shown`;
  const outside = box.left < -ROUNDING || box.top < -ROUNDING || box.right > viewport.width + ROUNDING || box.bottom > viewport.height + ROUNDING;
  if (outside) {
    const r = (n: number) => Math.round(n);
    return `${where} reaches past the ${viewport.width}×${viewport.height} viewport (${r(box.left)},${r(box.top)} to ${r(box.right)},${r(box.bottom)})`;
  }
  return clipped ? `${where} is cut off inside its own box` : undefined;
}

/** Just into the first, a middle and the last passage, from where each starts. */
export function captionMoments(starts: readonly number[]): number[] {
  const three = [starts[0], starts[Math.floor(starts.length / 2)], starts[starts.length - 1]];
  return three.map((t) => Math.min(1, Math.round((t + 0.01) * 1000) / 1000));
}

export interface Smoke {
  profile: string;
  /** The browser's own version. */
  version: string;
  /** Of the front door's canvas. */
  canvas?: CanvasSample;
  /** How far the Unexpected Party got. */
  playedTo?: number;
  /** On a phone profile, the caption at three passages. */
  captions: CaptionSeen[];
  errors: string[];
  /** What could not be run at all. */
  broken: string[];
}

const phone = (name: string) => PROFILES[name as keyof typeof PROFILES]?.phone ?? false;
export const reached = (t: number) => `t=${Math.round(t * 1000) / 1000}`;

export function smokeFailures(s: Smoke): string[] {
  const out = [...s.broken];
  // A check that broke has said why already; the others still speak.
  if (!s.broken.length) {
    if (!s.canvas) out.push("the front door's canvas was not read");
    if (s.playedTo === undefined) out.push(`${SMOKE.party} was not played`);
    if (phone(s.profile) && s.captions.length < 3) out.push(`the caption was read at ${s.captions.length} of 3 passages`);
  }
  if (s.canvas && blank(s.canvas)) out.push(`the front door's canvas is blank (${s.canvas.differing} of ${s.canvas.sampled} sampled pixels differ from the background)`);
  if (s.playedTo !== undefined && s.playedTo < 1) out.push(`${SMOKE.party} stopped at ${reached(s.playedTo)} instead of playing to t=1`);
  if (phone(s.profile)) out.push(...s.captions.map(captionProblem).filter((p) => p !== undefined));
  out.push(...s.errors.map((e) => `console error: ${e}`));
  return out.map((why) => `${s.profile} · smoke: ${why}`);
}
