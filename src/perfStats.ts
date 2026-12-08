// The sums behind the ?perf readout (perfHud.ts): pure, so they can be tested without a browser.

import type { DeviceHints, Quality, QualitySource } from './scene/quality.ts';

/** How much of the recent past the frame figures describe. */
const WINDOW_MS = 5000;
/** A frame slower than this is one the eye catches as a stutter. */
const LONG_MS = 50;

export interface FrameStats {
  /** Null when there are no frames to speak of. */
  fps: number | null;
  median: number;
  p95: number;
  longFrames: number;
}

/** Figures over the last 5 s (or `windowMs`) of a series of frame times in milliseconds, oldest first. */
export function frameStats(frameMs: readonly number[], windowMs = WINDOW_MS): FrameStats {
  // Back from the newest frame, take every frame that ended inside the window.
  let from = frameMs.length, since = 0;
  while (from > 0 && since < windowMs) since += frameMs[--from];
  const recent = frameMs.slice(from).sort((a, b) => a - b);
  const n = recent.length;
  if (!n) return { fps: null, median: 0, p95: 0, longFrames: 0 };
  return {
    fps: (n * 1000) / since,
    median: (recent[(n - 1) >> 1] + recent[n >> 1]) / 2,
    p95: recent[Math.ceil(n * 0.95) - 1], // nearest rank: a frame that happened, not an average of two
    longFrames: recent.filter((ms) => ms > LONG_MS).length,
  };
}

/** Everything the readout says, and what `window.ardatir.perf()` returns. */
export interface Readout extends FrameStats, DeviceHints {
  quality: Quality;
  why: QualitySource;
  /** The last measurement behind a loading card this visit (measure.ts): each frame's drawing time. */
  measured?: { median: number; frames: number[] };
  pixelRatio: number;
  /** The drawing buffer, in device pixels. */
  canvas: string;
  /** Of one frame, the shadow pass included. */
  drawCalls: number;
  triangles: number;
  /** The user agent, cut down to browser and system. */
  agent: string;
}

/** One decimal, which is as much as a frame time is worth. */
export const tenth = (v: number): string => String(Math.round(Number(v.toFixed(1)) * 10) / 10);

/** Why the quality is what it is, with the figure it was measured at when there is one. */
export function whyText({ why, measured }: Pick<Readout, 'why' | 'measured'>): string {
  return why === 'measured' && measured ? `measured at ${tenth(measured.median)} ms over ${measured.frames.length} frames` : why;
}

/** The whole readout on one line, for pasting into an issue. */
export function perfLine(r: Readout): string {
  return [
    `fps ${r.fps === null ? '–' : tenth(r.fps)}`,
    `median ${tenth(r.median)} ms`,
    `p95 ${tenth(r.p95)} ms`,
    `long ${r.longFrames}`,
    `quality ${r.quality} (${whyText(r)})`,
    `dpr ${r.pixelRatio}`,
    `canvas ${r.canvas}`,
    `calls ${r.drawCalls}`,
    `triangles ${r.triangles}`,
    `cores ${r.cores ?? '?'}`,
    `memory ${r.memory === undefined ? '?' : `${r.memory} GB`}`,
    `pointer ${r.coarsePointer ? 'coarse' : 'fine'}`,
    r.agent,
  ].join(' · ');
}

/** "Chrome 140, Android 10" from a user agent: enough to know which device a pasted line is from. */
export function shortAgent(ua: string): string {
  // In this order: Edge also says Chrome, and Chrome also says Safari.
  const browser = [
    ['Edge', /Edg(?:A|iOS)?\/(\d+)/], ['Samsung Internet', /SamsungBrowser\/(\d+)/], ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/],
    ['Chrome', /(?:Chrome|CriOS)\/(\d+)/], ['Safari', /Version\/([\d.]+).*Safari/],
  ] as const;
  const system = [
    ['iOS', /(?:iPhone|CPU) OS ([\d_]+)/], ['Android', /Android ([\d.]+)/], ['Windows', /Windows/], ['macOS', /Mac OS X/],
    ['ChromeOS', /CrOS/], ['Linux', /Linux/],
  ] as const;
  const named = (list: readonly (readonly [string, RegExp])[]) => {
    for (const [name, re] of list) {
      const m = re.exec(ua);
      if (m) return m[1] ? `${name} ${m[1].replaceAll('_', '.')}` : name;
    }
    return undefined;
  };
  return [named(browser), named(system)].filter(Boolean).join(', ') || ua.slice(0, 40);
}
