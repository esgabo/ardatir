// `npm run perf -- [--only <scenario>] [--profile <name>]`: the emulated performance run (#30).
// It builds nothing: it serves the dist/ already there with `vite preview`, visits each scenario
// as each profile in a cold Chromium, and writes out/perf/<date>/report.md, report.json and a
// screenshot of each scene once ready. It exits 1 on a render budget (src/scene/quality.ts), a
// recording on a muted visit or a scene that was not whole; times and frame rates never fail it.
// Needs Playwright's Chromium (docs/LOCAL.md, "Performance runs"); CI does not run it.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, devices, type Browser, type Page } from 'playwright';
import { preview } from 'vite';
import { frameStats } from '../../src/perfStats.ts';
import { BROWSER_ARGS, PROFILES, STORAGE, type Profile } from './profiles.ts';
import { failures, kindOf, landed, peaks, reportMarkdown, type Result, type Sample } from './report.ts';
import { pickScenarios, type Scenario } from './scenarios.ts';

/** Moments the render counts are read at, evenly spaced over t. */
const SAMPLES = 40;
const PLAY_MS = 10_000;
const WARM_UP_MS = 2_000;
/** A scene that is not whole by then is broken, not slow. */
const TIMEOUT_MS = 180_000;

/** What the page itself notes down, in milliseconds from the start of the visit. */
interface Notes { firstFrame?: number; ready?: number }
/** The site's own hooks (src/main.ts). */
interface App {
  ready(): Promise<void>;
  seek(t: number): void;
  counts(t: number): { drawCalls: number; triangles: number };
}
type Instrumented = typeof window & { ardatir: App; perfNotes: Notes };

/** Runs in the page before anything else: the visitor's storage, and the moments to note. */
function instrument(storage: Record<string, string>): void {
  try { for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v); } catch { /* about:blank */ }
  const page = window as Instrumented;
  const notes: Notes = (page.perfNotes = {});
  // The first canvas frame: the one that follows the first draw call.
  let drawn = false;
  const gl = WebGL2RenderingContext.prototype as unknown as Record<string, (...args: unknown[]) => unknown>;
  for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
    const real = gl[name];
    gl[name] = function (this: unknown, ...args: unknown[]) {
      if (!drawn) { drawn = true; requestAnimationFrame(() => { notes.firstFrame = performance.now(); }); }
      return real.apply(this, args);
    };
  }
  const wait = setInterval(() => {
    if (!page.ardatir) return;
    clearInterval(wait);
    void page.ardatir.ready().then(() => { notes.ready = performance.now(); });
  }, 20);
}

/**
 * The draw calls and triangles at each sample. They are counts of what is submitted, so nothing is
 * painted while counting: 40 frames painted by the processor would queue up and stall what is
 * measured next. The read at the end waits for whatever is still queued.
 */
function renderSamples(page: Page): Promise<Sample[]> {
  return page.evaluate((n) => {
    const gl = document.querySelector<HTMLCanvasElement>('#viewport canvas')!.getContext('webgl2')!;
    gl.enable(gl.RASTERIZER_DISCARD);
    const samples = Array.from({ length: n }, (_, i) => {
      const t = i / (n - 1);
      return { t, ...(window as Instrumented).ardatir.counts(t) };
    });
    gl.disable(gl.RASTERIZER_DISCARD);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return samples;
  }, SAMPLES);
}

/**
 * Waits until nothing lies over the scene: the first paint and the title card of #185, which holds
 * the clock until it has gone. A site without them is uncovered at once.
 */
function uncovered(page: Page): Promise<unknown> {
  return page.waitForFunction(() => !document.getElementById('first-paint') && (document.getElementById('loading')?.hidden ?? true),
    undefined, { timeout: TIMEOUT_MS, polling: 100 });
}

/** Frame times while the scene plays (or, on a map with no clock, while it is looked at). */
function frameTimes(page: Page, ms: number): Promise<number[]> {
  return page.evaluate((ms) => new Promise<number[]>((resolve) => {
    const out: number[] = [];
    let last: number | undefined, total = 0;
    const tick = (now: number) => {
      if (last !== undefined) { out.push(now - last); total += now - last; }
      last = now;
      if (total < ms) requestAnimationFrame(tick); else resolve(out);
    };
    requestAnimationFrame(tick);
  }), ms);
}

async function measure(browser: Browser, base: string, profile: Profile, scenario: Scenario, shot: string): Promise<Result> {
  const result: Result = {
    scenario: scenario.name, profile: profile.name, kind: scenario.kind, quality: scenario.quality, url: scenario.hash,
    bytes: {}, recordings: [], errors: [],
    drawCalls: { value: 0, t: 0 }, triangles: { value: 0, t: 0 }, frames: frameStats([]),
  };
  const context = await browser.newContext({
    ...profile.device && devices[profile.device],
    ...profile.viewport && { viewport: profile.viewport },
    ...profile.deviceScaleFactor && { deviceScaleFactor: profile.deviceScaleFactor },
  });
  try {
    await context.addInitScript(instrument, STORAGE);
    const page = await context.newPage();
    page.on('pageerror', (e) => result.errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' || (m.type() === 'warning' && m.text().includes('did not load'))) result.errors.push(m.text());
    });

    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    const requests = new Map<string, { url: string; type: string }>();
    cdp.on('Network.requestWillBeSent', (e) => {
      requests.set(e.requestId, { url: e.request.url, type: e.type ?? 'Other' });
      if (/\.mp3(\?|$)/.test(e.request.url)) result.recordings.push(e.request.url.replace(base, ''));
    });
    cdp.on('Network.loadingFinished', (e) => {
      const r = requests.get(e.requestId);
      if (!r || r.url.startsWith('data:')) return;
      const kind = kindOf(r.url, r.type);
      result.bytes[kind] = (result.bytes[kind] ?? 0) + e.encodedDataLength;
    });
    if (profile.network) {
      const { latencyMs, downKbps, upKbps } = profile.network;
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false, latency: latencyMs, downloadThroughput: (downKbps * 1000) / 8, uploadThroughput: (upKbps * 1000) / 8,
      });
    }
    const throttle = (rate: number) => cdp.send('Emulation.setCPUThrottlingRate', { rate });
    await throttle(profile.cpuThrottle);

    await page.goto(base + scenario.hash, { timeout: TIMEOUT_MS });
    await page.waitForFunction(() => {
      const { perfNotes } = window as Instrumented;
      return perfNotes.ready !== undefined && perfNotes.firstFrame !== undefined;
    }, undefined, { timeout: TIMEOUT_MS, polling: 200 });
    const got = new URL(page.url()).hash;
    if (!landed(scenario.hash, got)) throw new Error(`asked for ${scenario.hash} and landed on ${got}`);
    Object.assign(result, await page.evaluate(() => ({
      ...(window as Instrumented).perfNotes,
      firstPaint: performance.getEntriesByType('paint').find((e) => e.name === 'first-paint')?.startTime,
    })));
    await uncovered(page);
    // Two frames on, so what has just loaded is on the picture.
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.screenshot({ path: shot, timeout: TIMEOUT_MS });

    // What a frame costs does not depend on the processor, so count at full speed.
    await throttle(1);
    Object.assign(result, peaks(await renderSamples(page)));

    await throttle(profile.cpuThrottle);
    const play = page.locator('#play');
    if (await play.isVisible()) {
      await page.evaluate(() => (window as Instrumented).ardatir.seek(0));
      await play.click({ timeout: TIMEOUT_MS });
    }
    await frameTimes(page, WARM_UP_MS); // the first frames only fill the queue to the renderer
    result.frames = frameStats(await frameTimes(page, PLAY_MS), Infinity);
  } catch (e) {
    result.broken = (e as Error).message.split('\n')[0];
  } finally {
    await context.close();
  }
  return result;
}

function commit(): string {
  try {
    const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim();
    return git('rev-parse', '--short', 'HEAD') + (git('status', '--porcelain') ? ' with changes' : '');
  } catch { return 'unknown commit'; }
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { only: { type: 'string' }, profile: { type: 'string' } } });
  const scenarios = pickScenarios(values.only);
  const profiles: Profile[] = Object.values(PROFILES).filter((p) => !values.profile || p.name === values.profile);
  if (!profiles.length) throw new Error(`no profile "${values.profile}"; there are: ${Object.keys(PROFILES).join(', ')}`);
  if (!fs.existsSync('dist/index.html')) throw new Error('there is no dist/ to measure: run `npm run build` first');

  const date = new Date().toLocaleDateString('en-CA');
  const out = path.join('out', 'perf', date);
  fs.mkdirSync(out, { recursive: true });
  const server = await preview({ preview: { port: 0, host: '127.0.0.1' }, logLevel: 'warn' });
  const results: Result[] = [];
  try {
    const base = server.resolvedUrls!.local[0];
    const browser = await chromium.launch({ args: BROWSER_ARGS });
    try {
      for (const profile of profiles) {
        for (const scenario of scenarios) {
          console.log(`${profile.name} · ${scenario.name}`);
          results.push(await measure(browser, base, profile, scenario, path.join(out, `${profile.name}-${scenario.name}.png`)));
        }
      }
    } finally {
      await browser.close();
    }
  } finally {
    await server.close();
  }

  const meta = { date, commit: commit() };
  fs.writeFileSync(path.join(out, 'report.md'), reportMarkdown(results, meta));
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ ...meta, results }, null, 2) + '\n');
  const failed = results.flatMap(failures);
  console.log(`\n${path.join(out, 'report.md')}`);
  console.log(failed.length ? `✗ ${failed.length} failure(s):\n${failed.map((f) => `  ${f}`).join('\n')}` : '✓ within the budgets');
  process.exitCode = failed.length ? 1 : 0;
}

main().catch((e) => { console.error((e as Error).message); process.exitCode = 1; });
