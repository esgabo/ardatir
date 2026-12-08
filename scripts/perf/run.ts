// `npm run perf -- [--only <event>|<scenario>|smoke] [--profile <name>] [--counts]`: the emulated performance run (#30).
// It builds nothing: it serves the dist/ already there with `vite preview`, runs the smoke checks
// (smoke.ts) on every profile and visits each scenario cold on the Chromium ones, and writes
// out/perf/<date>/report.md, report.json and screenshots. It exits 1 on a smoke check, a render
// budget (src/scene/quality.ts), a recording on a muted visit or a scene that was not whole; times
// and frame rates never fail it. Needs Playwright's three browsers (docs/LOCAL.md, "Performance
// runs"). `--counts` is the part that gates and nothing else, on Chromium: the render counts of
// every staged event (`countVisits`), which CI runs (.github/workflows/render-budgets.yml, #199).

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, devices, firefox, webkit, type Browser, type BrowserContext, type Page } from 'playwright';
import { preview } from 'vite';
import { frameStats } from '../../src/perfStats.ts';
import { BROWSER_ARGS, STORAGE, type Profile } from './profiles.ts';
import { countsMarkdown, failures, kindOf, landed, peaks, reportMarkdown, type Result, type Sample } from './report.ts';
import { countVisits, plan, type Scenario } from './scenarios.ts';
import { gzipModels } from './serve.ts';
import { canvasSample, captionMoments, SMOKE, smokeFailures, type CaptionSeen, type Smoke } from './smoke.ts';

/** Moments the render counts are read at, evenly spaced over t. */
const SAMPLES = 40;
const PLAY_MS = 10_000;
const WARM_UP_MS = 2_000;
/** A scene that is not whole by then is broken, not slow. */
const TIMEOUT_MS = 180_000;
/** The Unexpected Party is 78 s, and a slow renderer plays it slower: dt is capped at 0.1 s. */
const PLAY_TIMEOUT_MS = 600_000;

/** What the page itself notes down, in milliseconds from the start of the visit. */
interface Notes { firstFrame?: number; ready?: number }
/** The site's own hooks (src/main.ts). */
interface App {
  ready(): Promise<void>;
  seek(t: number): void;
  counts(t: number): { drawCalls: number; triangles: number };
  state: { t: number; playing: boolean; event?: { narration: { t: number }[] } };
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

/** Runs in the page before anything else: nothing is ever painted, only submitted and counted. */
function paintNothing(): void {
  const real = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, ...args: unknown[]) => unknown;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: unknown[]) {
    const context = real.apply(this, args);
    if (args[0] === 'webgl2' && context) (context as WebGL2RenderingContext).enable((context as WebGL2RenderingContext).RASTERIZER_DISCARD);
    return context;
  } as typeof HTMLCanvasElement.prototype.getContext;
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

/** A fresh visitor on this profile. */
function newContext(browser: Browser, profile: Profile): Promise<BrowserContext> {
  return browser.newContext({
    ...profile.device && devices[profile.device],
    ...profile.viewport && { viewport: profile.viewport },
    ...profile.deviceScaleFactor && { deviceScaleFactor: profile.deviceScaleFactor },
  });
}

/** Resolves once what the URL names is on screen, whole and uncovered, and still the thing asked for. */
async function visit(page: Page, base: string, hash: string): Promise<void> {
  await page.goto(base + hash, { timeout: TIMEOUT_MS });
  await page.waitForFunction(() => {
    const { perfNotes } = window as Instrumented;
    return perfNotes.ready !== undefined && perfNotes.firstFrame !== undefined;
  }, undefined, { timeout: TIMEOUT_MS, polling: 200 });
  const got = new URL(page.url()).hash;
  if (!landed(hash, got)) throw new Error(`asked for ${hash} and landed on ${got}`);
  await uncovered(page);
  await settle(page);
}

/** Two frames on, so what has just changed is on the picture. */
function settle(page: Page): Promise<unknown> {
  return page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/** A grid of the canvas's own pixels, read in the same task as the frame is drawn. */
function canvasPixels(page: Page, t: number): Promise<number[]> {
  return page.evaluate((t) => {
    const gl = document.querySelector<HTMLCanvasElement>('#viewport canvas')!.getContext('webgl2')!;
    (window as Instrumented).ardatir.counts(t); // draws the frame at t now
    const { drawingBufferWidth: w, drawingBufferHeight: h } = gl;
    const all = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, all);
    const SIDE = 64, out: number[] = [];
    for (let j = 0; j < SIDE; j++) {
      for (let i = 0; i < SIDE; i++) {
        const at = (Math.floor(((j + 0.5) * h) / SIDE) * w + Math.floor(((i + 0.5) * w) / SIDE)) * 4;
        out.push(all[at], all[at + 1], all[at + 2], all[at + 3]);
      }
    }
    return out;
  }, t);
}

async function captionAt(page: Page, t: number): Promise<CaptionSeen> {
  await page.evaluate((t) => (window as Instrumented).ardatir.seek(t), t);
  await settle(page);
  return page.evaluate((t) => {
    const el = document.getElementById('caption')!;
    const { left, top, right, bottom } = el.getBoundingClientRect();
    return {
      t, text: el.textContent ?? '', box: { left, top, right, bottom },
      viewport: { width: window.innerWidth, height: window.innerHeight },
      clipped: el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1,
    };
  }, t);
}

/**
 * Presses play and waits for the end; returns how far it got. Nothing is painted meanwhile: the
 * clock, the stage and every draw call still run, but a software renderer painting 78 s of frames
 * takes many minutes.
 */
async function playThrough(page: Page): Promise<number> {
  const discard = (on: boolean) => page.evaluate((on) => {
    const gl = document.querySelector<HTMLCanvasElement>('#viewport canvas')!.getContext('webgl2')!;
    if (on) gl.enable(gl.RASTERIZER_DISCARD); else gl.disable(gl.RASTERIZER_DISCARD);
  }, on);
  await discard(true);
  await page.locator('#play').click({ timeout: TIMEOUT_MS });
  await page.waitForFunction(() => {
    const { state } = (window as Instrumented).ardatir;
    return state.t >= 1 && !state.playing;
  }, undefined, { timeout: PLAY_TIMEOUT_MS, polling: 500 }).catch(() => {}); // short of the end: the t says so
  await discard(false);
  return page.evaluate(() => (window as Instrumented).ardatir.state.t);
}

/** The smoke checks on one profile; `shot` names its screenshots. */
async function smokeCheck(browser: Browser, base: string, profile: Profile, shot: (name: string) => string): Promise<Smoke> {
  const result: Smoke = { profile: profile.name, version: browser.version(), captions: [], errors: [], broken: [] };
  const check = async (what: string, run: (page: Page) => Promise<void>) => {
    const context = await newContext(browser, profile);
    try {
      await context.addInitScript(instrument, STORAGE);
      const page = await context.newPage();
      listen(page, result.errors);
      await run(page);
    } catch (e) {
      result.broken.push(`${what}: ${(e as Error).message.split('\n')[0]}`);
    } finally {
      await context.close();
    }
  };
  await check('the front door', async (page) => {
    await visit(page, base, SMOKE.frontDoor);
    result.canvas = canvasSample(await canvasPixels(page, SMOKE.frontDoorT));
    await settle(page);
    await page.screenshot({ path: shot('smoke-front-door'), timeout: TIMEOUT_MS });
  });
  await check(SMOKE.party, async (page) => {
    await visit(page, base, SMOKE.partyHash);
    await page.screenshot({ path: shot('smoke-ready'), timeout: TIMEOUT_MS });
    result.playedTo = await playThrough(page);
    if (!profile.phone) return;
    const starts = await page.evaluate(() => (window as Instrumented).ardatir.state.event!.narration.map((p) => p.t));
    for (const t of captionMoments(starts)) result.captions.push(await captionAt(page, t));
    await page.screenshot({ path: shot('smoke-caption'), timeout: TIMEOUT_MS });
  });
  return result;
}

/** Console errors, and the warning a model or set that failed leaves behind. */
function listen(page: Page, errors: string[]): void {
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || (m.type() === 'warning' && m.text().includes('did not load'))) errors.push(m.text());
  });
}

/** One cold visit. With no `shot` only what gates is read: no slow line, screenshot or frame rate. */
async function measure(browser: Browser, base: string, profile: Profile, scenario: Scenario, shot?: string): Promise<Result> {
  const result: Result = {
    scenario: scenario.name, profile: profile.name, kind: scenario.kind, quality: scenario.quality, url: scenario.hash,
    bytes: {}, recordings: [], errors: [],
    drawCalls: { value: 0, t: 0 }, triangles: { value: 0, t: 0 }, frames: frameStats([]),
  };
  const context = await newContext(browser, profile);
  try {
    await context.addInitScript(instrument, STORAGE);
    if (!shot) await context.addInitScript(paintNothing);
    const page = await context.newPage();
    listen(page, result.errors);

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
    if (shot && profile.network) {
      const { latencyMs, downKbps, upKbps } = profile.network;
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false, latency: latencyMs, downloadThroughput: (downKbps * 1000) / 8, uploadThroughput: (upKbps * 1000) / 8,
      });
    }
    const throttle = (rate: number) => cdp.send('Emulation.setCPUThrottlingRate', { rate });
    const slow = shot ? profile.cpuThrottle : 1;
    await throttle(slow);

    await visit(page, base, scenario.hash);
    Object.assign(result, await page.evaluate(() => ({
      ...(window as Instrumented).perfNotes,
      firstPaint: performance.getEntriesByType('paint').find((e) => e.name === 'first-paint')?.startTime,
    })));
    if (shot) await page.screenshot({ path: shot, timeout: TIMEOUT_MS });

    // What a frame costs does not depend on the processor, so count at full speed.
    await throttle(1);
    Object.assign(result, peaks(await renderSamples(page)));
    if (!shot) return result;

    await throttle(slow);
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

const ENGINES = { chromium, firefox, webkit };

/** The ids of the events the built site can play. */
function watchable(): string[] {
  const { events } = JSON.parse(fs.readFileSync('dist/data/index.json', 'utf8')) as { events: { id: string; stage?: string }[] };
  return events.filter((e) => e.stage).map((e) => e.id);
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { only: { type: 'string' }, profile: { type: 'string' }, counts: { type: 'boolean' } } });
  if (!fs.existsSync('dist/index.html')) throw new Error('there is no dist/ to measure: run `npm run build` first');
  const visits = values.counts ? countVisits(values.only, values.profile, watchable()) : [];
  const run = values.counts ? { measure: [], scenarios: [], smoke: [] } : plan(values.only, values.profile, watchable());

  const date = new Date().toLocaleDateString('en-CA');
  const out = path.join('out', 'perf', date);
  fs.mkdirSync(out, { recursive: true });
  const server = await preview({
    preview: { port: 0, host: '127.0.0.1' }, logLevel: 'warn',
    plugins: [{ name: 'as-github-pages', configurePreviewServer: (s) => { s.middlewares.use(gzipModels('dist')); } }],
  });
  const results: Result[] = [];
  const smoke: Smoke[] = [];
  const browsers = new Map<Profile['engine'], Promise<Browser>>();
  const browserFor = ({ engine }: Profile) => {
    if (!browsers.has(engine)) browsers.set(engine, ENGINES[engine].launch(engine === 'chromium' ? { args: BROWSER_ARGS } : {}));
    return browsers.get(engine)!;
  };
  try {
    const base = server.resolvedUrls!.local[0];
    for (const profile of run.smoke) {
      console.log(`${profile.name} · smoke`);
      try {
        const browser = await browserFor(profile);
        smoke.push(await smokeCheck(browser, base, profile, (name) => path.join(out, `${profile.name}-${name}.png`)));
      } catch (e) {
        // A browser that is not installed, or lacks a system library: the others still run.
        smoke.push({ profile: profile.name, version: '', captions: [], errors: [], broken: [(e as Error).message.replace(/\s*[╔║╚═╗╝]+\s*/g, ' ').trim()] });
      }
    }
    for (const { profile, scenario } of visits) {
      console.log(`${profile.name} · ${scenario.name}`);
      results.push(await measure(await browserFor(profile), base, profile, scenario));
    }
    for (const profile of run.measure) {
      for (const scenario of run.scenarios) {
        console.log(`${profile.name} · ${scenario.name}`);
        results.push(await measure(await browserFor(profile), base, profile, scenario, path.join(out, `${profile.name}-${scenario.name}.png`)));
      }
    }
  } finally {
    for (const browser of browsers.values()) await browser.then((b) => b.close(), () => {});
    await server.close();
  }

  const meta = { date, commit: commit() };
  fs.writeFileSync(path.join(out, 'report.md'), values.counts ? countsMarkdown(results, meta) : reportMarkdown(results, meta, smoke));
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ ...meta, smoke, results }, null, 2) + '\n');
  const failed = [...smoke.flatMap(smokeFailures), ...results.flatMap(failures)];
  console.log(`\n${path.join(out, 'report.md')}`);
  console.log(failed.length ? `✗ ${failed.length} failure(s):\n${failed.map((f) => `  ${f}`).join('\n')}` : `✓ ${[...smoke.length ? ['the smoke checks pass'] : [], ...results.length ? ['the scenarios are within the budgets'] : []].join(' and ')}`);
  process.exitCode = failed.length ? 1 : 0;
}

main().catch((e) => { console.error((e as Error).message); process.exitCode = 1; });
