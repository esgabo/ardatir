// What a run of `npm run perf` says: which results fail, and the report. Pure, so it is tested
// without a browser (tests/perf.test.ts).

import type { FrameStats } from '../../src/perfStats.ts';
import { parseRoute } from '../../src/routes.ts';
import { RENDER_BUDGETS, type Quality } from '../../src/scene/quality.ts';
import { PROFILES, TIME_TARGETS, type Profile } from './profiles.ts';
import type { Scenario } from './scenarios.ts';
import { blank, captionProblem, reached, smokeFailures, type Smoke } from './smoke.ts';

export interface Peak { value: number; t: number }

export interface Sample { t: number; drawCalls: number; triangles: number }

export type Kind = 'html' | 'js' | 'css' | 'json' | 'model' | 'audio' | 'font' | 'other';
const KINDS: readonly Kind[] = ['html', 'js', 'css', 'json', 'model', 'audio', 'font', 'other'];

export interface Result {
  scenario: string;
  profile: string;
  kind: Scenario['kind'];
  quality: Quality;
  url: string;
  /** Milliseconds from the start of the visit; absent when it never happened. */
  firstPaint?: number;
  firstFrame?: number;
  ready?: number;
  /** Bytes on the wire, headers included, by what the file is. */
  bytes: Partial<Record<Kind, number>>;
  /** Every .mp3 asked for. A muted visit should ask for none. */
  recordings: string[];
  errors: string[];
  drawCalls: Peak;
  triangles: Peak;
  /** Of 10 s of play, on the software renderer. */
  frames: FrameStats;
  /** Why the scenario could not be measured. */
  broken?: string;
}

/** The highest of each count, and the first t it was seen at. */
export function peaks(samples: readonly Sample[]): { drawCalls: Peak; triangles: Peak } {
  const peak = (of: (s: Sample) => number): Peak =>
    samples.reduce<Peak>((best, s) => (of(s) > best.value ? { value: of(s), t: s.t } : best), { value: 0, t: 0 });
  return { drawCalls: peak((s) => s.drawCalls), triangles: peak((s) => s.triangles) };
}

export function kindOf(url: string, type: string): Kind {
  const path = url.split(/[?#]/)[0];
  const ext = /\.(\w+)$/.exec(path)?.[1];
  if (ext === 'glb') return 'model';
  if (ext === 'mp3') return 'audio';
  if (ext === 'json') return 'json';
  if (ext === 'js' || type === 'Script') return 'js';
  if (ext === 'css' || type === 'Stylesheet') return 'css';
  if (type === 'Font') return 'font';
  if (type === 'Document') return 'html';
  return 'other';
}

/**
 * Whether the page is still where the visit asked to go once ready. The app sends an id it does not
 * know to the front door without a word, and that scene's figures must not pass for the one asked.
 */
export function landed(asked: string, got: string): boolean {
  const a = parseRoute(asked), g = parseRoute(got);
  if (a.kind === 'event') return g.kind === 'event' && (!a.eventId || g.eventId === a.eventId);
  if (a.kind === 'arc') return g.kind === 'arc' && g.id === a.id;
  if (a.kind === 'world') return g.kind === 'world' && g.map === a.map;
  return g.kind === a.kind;
}

/** A count to three decimals at most: 0, 0.5, 0.641. */
const at = (t: number) => String(Math.round(t * 1000) / 1000);
const count = (n: number) => n.toLocaleString('en-US');
const kB = (n: number) => `${count(Math.round(n / 1000))} kB`;
const seconds = (ms: number | undefined) => (ms === undefined ? '–' : `${(ms / 1000).toFixed(2)} s`);

/** What fails the run: the render budgets, a recording on a muted visit, a scene that was not whole. */
export function failures(r: Result): string[] {
  const who = `${r.profile} · ${r.scenario}`;
  if (r.broken) return [`${who}: ${r.broken}`];
  const budget = RENDER_BUDGETS[r.quality];
  const out: string[] = [];
  const over = (peak: Peak, max: number, what: string) => {
    if (peak.value > max) out.push(`${who}: ${count(peak.value)} ${what} at t=${at(peak.t)}, over the ${r.quality} budget of ${count(max)}`);
  };
  over(r.drawCalls, budget.drawCalls, 'draw calls');
  over(r.triangles, budget.triangles, 'triangles');
  for (const url of r.recordings) out.push(`${who}: a muted visit fetched a recording, ${url}`);
  // A model or set that failed leaves a placeholder, which is cheaper to draw: its counts would pass falsely.
  for (const e of r.errors.filter((m) => m.includes('did not load'))) out.push(`${who}: the scene was not whole: ${e}`);
  return out;
}

export interface TimeMark { time: 'firstPaint' | 'firstFrame' | 'ready'; ms: number | undefined; target: number; over: boolean }

/** The times held against a target, on a profile that has targets. Over one is marked, never failed. */
export function timeMarks(r: Result): TimeMark[] {
  const profile = (PROFILES as Record<string, Profile | undefined>)[r.profile];
  if (!profile?.targets) return [];
  const mark = (time: TimeMark['time'], target: number): TimeMark => {
    const ms = r[time];
    return { time, ms, target, over: ms === undefined || ms > target };
  };
  return [
    mark('firstPaint', TIME_TARGETS.firstPaint),
    ...r.kind === 'front' ? [mark('firstFrame', TIME_TARGETS.frontDoorFrame)] : [],
    ...r.kind === 'event' ? [mark('ready', TIME_TARGETS.eventReady)] : [],
  ];
}

function table(head: string[], rows: string[][]): string {
  return [head, head.map(() => '---'), ...rows].map((r) => `| ${r.join(' | ')} |`).join('\n');
}

/** A peak against its quality's budget, marked when over. */
function cost(r: Result, key: 'drawCalls' | 'triangles'): string {
  const max = RENDER_BUDGETS[r.quality][key], v = r[key].value;
  return v > max ? `**${count(v)}** / ${count(max)} ✗` : `${count(v)} / ${count(max)}`;
}

function countsTable(results: readonly Result[]): string {
  return table(['Scenario', 'Quality', 'Draw calls / budget', 'at t', 'Triangles / budget', 'at t'],
    results.map((r) => [r.scenario, r.quality, cost(r, 'drawCalls'), at(r.drawCalls.t), cost(r, 'triangles'), at(r.triangles.t)]));
}

const COUNTS_HEADING = '#### Render counts (peaks over 40 moments, shadow pass included)';

const failed = (lines: readonly string[]) => lines.map((f) => `- ${f}`).join('\n') || 'None.';

/** The report of `--counts`: what gates, and nothing a slow runner could make look wrong. */
export function countsMarkdown(results: readonly Result[], meta: { date: string; commit: string }): string {
  const out = [`## Render counts, ${meta.date} (${meta.commit})`];
  for (const profile of [...new Set(results.map((r) => r.profile))]) {
    out.push(`### ${profile}`, COUNTS_HEADING, countsTable(results.filter((r) => r.profile === profile && !r.broken)));
  }
  out.push('### Failures', failed(results.flatMap(failures)));
  return out.join('\n\n') + '\n';
}

function smokeTable(smoke: readonly Smoke[]): string {
  return table(['Profile', 'Browser', 'Front door', 'Played to', 'Captions', 'Console errors', 'Result'], smoke.map((s) => {
    const inside = s.captions.filter((c) => !captionProblem(c)).length;
    return [
      s.profile,
      `${PROFILES[s.profile as keyof typeof PROFILES]?.engine ?? '?'} ${s.version}`.trim(),
      !s.canvas ? '–' : blank(s.canvas) ? 'blank' : 'drawn',
      s.playedTo === undefined ? '–' : reached(s.playedTo),
      !s.captions.length ? '–' : inside === s.captions.length ? `${inside} inside` : `${s.captions.length - inside} of ${s.captions.length} out`,
      s.errors.length ? String(s.errors.length) : 'none',
      smokeFailures(s).length ? '✗' : '✓',
    ];
  }));
}

export function reportMarkdown(results: readonly Result[], meta: { date: string; commit: string }, smoke: readonly Smoke[] = []): string {
  const out = [
    `## Performance run, ${meta.date} (${meta.commit})`,
    'Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari\'s engine, not Safari or iOS.',
  ];
  if (smoke.length) out.push('### Smoke checks', smokeTable(smoke));
  for (const profile of [...new Set(results.map((r) => r.profile))]) {
    const rows = results.filter((r) => r.profile === profile);
    const measured = rows.filter((r) => !r.broken);
    const time = (r: Result, key: TimeMark['time']) => {
      const mark = timeMarks(r).find((m) => m.time === key);
      return mark ? `${seconds(r[key])} ${mark.over ? '⚠ ' : ''}(≤ ${mark.target / 1000} s)` : seconds(r[key]);
    };
    const kinds = KINDS.filter((k) => measured.some((r) => r.bytes[k]));
    const total = (r: Result) => Object.values(r.bytes).reduce((a, b) => a + b, 0);
    out.push(
      `### ${profile}`,
      COUNTS_HEADING,
      countsTable(measured),
      '#### Times (⚠ over target)',
      table(['Scenario', 'First paint', 'First canvas frame', '`ready()`'],
        measured.map((r) => [r.scenario, time(r, 'firstPaint'), time(r, 'firstFrame'), time(r, 'ready')])),
      '#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)',
      table(['Scenario', ...kinds, 'Total'],
        measured.map((r) => [r.scenario, ...kinds.map((k) => (r.bytes[k] ? kB(r.bytes[k]!) : '–')), kB(total(r))])),
      `Recordings fetched: ${[...new Set(rows.flatMap((r) => r.recordings))].join(', ') || 'none'}`,
      '#### Frames over 10 s of play (software renderer — not a device measurement)',
      table(['Scenario', 'fps', 'Median', 'p95', 'Over 50 ms'],
        measured.map((r) => [r.scenario, r.frames.fps === null ? '–' : r.frames.fps.toFixed(1), `${Math.round(r.frames.median)} ms`, `${Math.round(r.frames.p95)} ms`, String(r.frames.longFrames)])),
    );
  }
  const errors = [
    ...smoke.flatMap((r) => r.errors.map((e) => `- ${r.profile} · smoke: ${e}`)),
    ...results.flatMap((r) => r.errors.map((e) => `- ${r.profile} · ${r.scenario}: ${e}`)),
  ];
  out.push(
    '### Console errors', errors.join('\n') || 'None.',
    '### Failures', failed([...smoke.flatMap(smokeFailures), ...results.flatMap(failures)]),
  );
  return out.join('\n\n') + '\n';
}
