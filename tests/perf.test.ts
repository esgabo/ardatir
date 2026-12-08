import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, request, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { MATRIX, PROFILES } from '../scripts/perf/profiles';
import { countsMarkdown, failures, kindOf, landed, peaks, reportMarkdown, timeMarks, type Result } from '../scripts/perf/report';
import { countVisits, pickScenarios, plan, SCENARIOS } from '../scripts/perf/scenarios';
import { gzipModels } from '../scripts/perf/serve';
import { canvasSample, captionMoments, smokeFailures, SMOKE, type CaptionSeen, type Smoke } from '../scripts/perf/smoke';
import { RENDER_BUDGETS } from '../src/scene/quality';
import { parseRoute } from '../src/routes';

/** A scenario that is comfortably inside everything. */
function result(over: Partial<Result> = {}): Result {
  return {
    scenario: 'roast-mutton', profile: 'android-mid', kind: 'event', quality: 'medium',
    url: '#/event/roast-mutton?t=0&quality=medium&audio=off',
    firstPaint: 800, firstFrame: 3000, ready: 9000,
    bytes: { js: 240_000, model: 1_900_000 }, recordings: [], errors: [],
    drawCalls: { value: 200, t: 0.5 }, triangles: { value: 100_000, t: 0.25 },
    frames: { fps: 3, median: 300, p95: 450, longFrames: 30 },
    ...over,
  };
}

describe('the command', () => {
  // Node runs it as written, without a bundler: every module it reaches (the site's quality and
  // frame figures among them) has to name its imports in full. Vitest and Vite would not notice.
  it('loads under plain Node', () => {
    const run = 'await import("./scripts/perf/report.ts"); await import("./scripts/perf/scenarios.ts"); await import("./scripts/perf/serve.ts"); await import("./src/perfStats.ts")';
    expect(() => execFileSync(process.execPath, ['--input-type=module', '-e', run], { stdio: 'pipe' })).not.toThrow();
  });
});

describe('the render budgets', () => {
  it('are the ones the goal decided', () => {
    expect(RENDER_BUDGETS).toEqual({
      low: { drawCalls: 150, triangles: 300_000 },
      medium: { drawCalls: 300, triangles: 500_000 },
      high: { drawCalls: 400, triangles: 750_000 },
    });
  });

  it('a scenario over its render budget fails and names the t', () => {
    const [calls] = failures(result({ drawCalls: { value: 301, t: 0.6410256 } }));
    expect(calls).toContain('roast-mutton');
    expect(calls).toContain('301 draw calls');
    expect(calls).toContain('300');
    expect(calls).toContain('t=0.641');
    const [tris] = failures(result({ quality: 'low', drawCalls: { value: 1, t: 0 }, triangles: { value: 300_001, t: 1 } }));
    expect(tris).toContain('300,001 triangles');
    expect(tris).toContain('t=1');
  });

  it('a scenario on its budget passes', () => {
    expect(failures(result({ drawCalls: { value: 300, t: 0 }, triangles: { value: 500_000, t: 0 } }))).toEqual([]);
  });

  it('keeps the first t each count peaks at', () => {
    expect(peaks([
      { t: 0, drawCalls: 10, triangles: 900 },
      { t: 0.5, drawCalls: 30, triangles: 100 },
      { t: 1, drawCalls: 30, triangles: 900 },
    ])).toEqual({ drawCalls: { value: 30, t: 0.5 }, triangles: { value: 900, t: 0 } });
  });
});

describe('times', () => {
  it('a time over target is marked but does not fail', () => {
    const slow = result({ firstPaint: 1400, ready: 22_000 });
    expect(failures(slow)).toEqual([]);
    expect(timeMarks(slow).map((m) => [m.time, m.over])).toEqual([['firstPaint', true], ['ready', true]]);
    expect(reportMarkdown([slow], { date: '2026-12-07', commit: 'abc1234' })).toContain('1.40 s ⚠ (≤ 1 s)');
  });

  it('holds the front door to its first frame, an event to ready', () => {
    const door = result({ scenario: 'front-door', kind: 'front', firstFrame: 5001, ready: 60_000 });
    expect(timeMarks(door).map((m) => [m.time, m.over])).toEqual([['firstPaint', false], ['firstFrame', true]]);
    expect(timeMarks(result({ kind: 'world', ready: 60_000 })).map((m) => m.time)).toEqual(['firstPaint']);
  });

  it('has no targets for a laptop', () => {
    expect(timeMarks(result({ profile: 'laptop', firstPaint: 9000 }))).toEqual([]);
  });
});

describe('what else fails a run', () => {
  it('a muted scenario that fetched an mp3 fails', () => {
    const [why] = failures(result({ recordings: ['data/audio/roast-mutton/en.mp3'] }));
    expect(why).toContain('data/audio/roast-mutton/en.mp3');
  });

  it('a scene that was not whole when it was counted fails', () => {
    const [why] = failures(result({ errors: ['model for bilbo (data/models/x.glb) did not load; keeping the placeholder'] }));
    expect(why).toContain('did not load');
  });

  it('any other console error is reported, not failed', () => {
    const noisy = result({ errors: ['Failed to load resource: net::ERR_NAME_NOT_RESOLVED'] });
    expect(failures(noisy)).toEqual([]);
    expect(reportMarkdown([noisy], { date: '2026-12-07', commit: 'abc1234' })).toContain('ERR_NAME_NOT_RESOLVED');
  });

  it('a scenario that could not be measured fails', () => {
    expect(failures(result({ broken: 'never ready' }))).toEqual(['android-mid · roast-mutton: never ready']);
  });
});

describe('where a visit landed', () => {
  it('is where the scenario said, however the app rewrote the address', () => {
    expect(landed('#/?quality=medium&audio=off', '#/event/ainulindale?audio=off')).toBe(true);
    expect(landed('#/event/roast-mutton?quality=medium&audio=off', '#/event/roast-mutton?audio=off')).toBe(true);
    expect(landed('#/world/middle-earth/third-age/2941?focus=erebor', '#/world/middle-earth/third-age/2941?focus=erebor')).toBe(true);
  });

  it('is not the front door an unknown id falls back to', () => {
    expect(landed('#/arc/quest-of-erebor?audio=off', '#/event/ainulindale?audio=off')).toBe(false);
    expect(landed('#/event/mirkwood?audio=off', '#/event/ainulindale?audio=off')).toBe(false);
    expect(landed('#/world/aman', '#/event/ainulindale')).toBe(false);
  });
});

describe('the report', () => {
  const report = reportMarkdown([
    result(),
    result({ profile: 'laptop', scenario: 'unexpected-party-low', quality: 'low', drawCalls: { value: 262, t: 0.5 } }),
  ], { date: '2026-12-07', commit: 'abc1234' });

  it('says render counts per scenario and quality, against the budgets, with the t', () => {
    expect(report).toContain('| unexpected-party-low | low | **262** / 150 ✗ | 0.5 |');
    expect(report).toContain('| roast-mutton | medium | 200 / 300 | 0.5 |');
  });

  it('says bytes by type and that no recording was fetched', () => {
    expect(report).toContain('240 kB');
    expect(report).toContain('1,900 kB');
    expect(report).toContain('Recordings fetched: none');
  });

  it('never passes a software frame rate off as a device', () => {
    expect(report).toContain('software renderer — not a device measurement');
  });

  it('ends on what failed', () => {
    expect(report).toContain('- laptop · unexpected-party-low: 262 draw calls');
  });
});

describe('bytes by type', () => {
  it('goes by what the file is, not by how it was asked for', () => {
    expect(kindOf('http://x/data/models/kits/a.glb', 'Fetch')).toBe('model');
    expect(kindOf('http://x/data/index.json', 'Fetch')).toBe('json');
    expect(kindOf('http://x/assets/index-abc.js', 'Script')).toBe('js');
    expect(kindOf('http://x/assets/index-abc.css', 'Stylesheet')).toBe('css');
    expect(kindOf('https://fonts.gstatic.com/s/a.woff2', 'Font')).toBe('font');
    expect(kindOf('https://fonts.googleapis.com/css2?family=X', 'Stylesheet')).toBe('css');
    expect(kindOf('http://x/data/audio/a/en.mp3', 'Media')).toBe('audio');
    expect(kindOf('http://x/', 'Document')).toBe('html');
  });
});

describe('the scenarios', () => {
  it('every scenario URL names a quality and audio=off', () => {
    for (const s of SCENARIOS) {
      const query = new URLSearchParams(s.hash.split('?')[1]);
      expect(query.get('quality'), s.name).toBe(s.quality);
      expect(query.get('audio'), s.name).toBe('off');
    }
  });

  it('covers the front door, the three qualities of the Unexpected Party, two more events, the map and a telling', () => {
    const seen = SCENARIOS.map((s) => {
      const r = parseRoute(s.hash);
      const what = r.kind === 'event' ? r.eventId ?? 'front door' : r.kind === 'arc' ? `arc ${r.id}` : r.kind === 'world' ? `world ${r.map} ${r.where} ${r.focus}` : r.kind;
      return `${what} @${s.quality}`;
    });
    expect(seen).toEqual([
      'front door @medium',
      'unexpected-party @low', 'unexpected-party @medium', 'unexpected-party @high',
      'roast-mutton @medium', 'battle-of-five-armies @medium',
      'world middle-earth third-age/2941 erebor @medium',
      'arc the-quest-of-erebor @medium',
    ]);
    expect(new Set(SCENARIOS.map((s) => s.name)).size).toBe(SCENARIOS.length);
  });

  // An id the site does not have opens the front door without a word, and its figures would be
  // reported under the scenario's name. `npm run content` writes the data this reads.
  it('every scenario names something the site has', () => {
    const index = JSON.parse(readFileSync(new URL('../public/data/index.json', import.meta.url), 'utf8'));
    for (const s of SCENARIOS) {
      const r = parseRoute(s.hash);
      if (r.kind === 'event' && r.eventId) expect(index.events.find((e: { id: string }) => e.id === r.eventId)?.stage, s.name).toBeTruthy();
      if (r.kind === 'arc') expect(index.arcs.find((a: { id: string }) => a.id === r.id)?.map, s.name).toBeTruthy();
      if (r.kind === 'world') {
        expect(index.maps, s.name).toContain(r.map);
        expect(index.places.some((p: { id: string }) => p.id === r.focus), s.name).toBe(true);
      }
    }
  });

  it('--only picks one by name, and refuses a name it does not know', () => {
    expect(pickScenarios('roast-mutton').map((s) => s.name)).toEqual(['roast-mutton']);
    expect(pickScenarios(undefined)).toHaveLength(SCENARIOS.length);
    expect(() => pickScenarios('mirkwood')).toThrow(/front-door/);
  });

  // docs/ART.md, "Scene review checklist", item 12.
  it('--only takes any staged event, and checks it at every quality', () => {
    const events = ['unexpected-party', 'roast-mutton', 'guests-of-beorn'];
    const party = SCENARIOS.filter((s) => s.name.startsWith('unexpected-party-'));
    expect(pickScenarios('unexpected-party', events)).toEqual(party);
    expect(pickScenarios('guests-of-beorn', events).map((s) => s.hash)).toEqual(
      ['low', 'medium', 'high'].map((q) => `#/event/guests-of-beorn?t=0&quality=${q}&audio=off`));
    expect(plan('roast-mutton', 'android-mid', events).scenarios.map((s) => s.quality)).toEqual(['low', 'medium', 'high']);
    expect(pickScenarios('front-door', events).map((s) => s.name)).toEqual(['front-door']);
    expect(() => pickScenarios('mirkwood', events)).toThrow(/staged event/);
  });

  it('the phone is a Pixel 7 on a slowed processor and Slow 4G', () => {
    expect(PROFILES['android-mid']).toMatchObject({ device: 'Pixel 7', cpuThrottle: 4, network: { latencyMs: 150, downKbps: 1600, upKbps: 750 } });
    expect(PROFILES.laptop).toMatchObject({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, cpuThrottle: 1 });
    expect(PROFILES.laptop.network).toBeUndefined();
  });
});

describe('the matrix', () => {
  it('the matrix covers Chrome, Firefox, Safari, iOS Safari and Android Chrome', () => {
    expect(MATRIX).toEqual({
      'chrome-desktop': 'laptop',
      'firefox-desktop': 'laptop-firefox',
      'safari-desktop': 'laptop-webkit',
      'ios-safari': 'iphone',
      'android-chrome': 'android-mid',
    });
  });

  it('stands each target in with its own engine and shape', () => {
    expect(PROFILES.laptop.engine).toBe('chromium');
    expect(PROFILES['laptop-firefox']).toMatchObject({ engine: 'firefox', viewport: { width: 1280, height: 800 } });
    expect(PROFILES['laptop-webkit']).toMatchObject({ engine: 'webkit', viewport: { width: 1280, height: 800 } });
    expect(PROFILES.iphone).toMatchObject({ engine: 'webkit', device: 'iPhone 13', cpuThrottle: 1, phone: true });
    expect(PROFILES.iphone.network).toBeUndefined();
    expect(Object.values(PROFILES).filter((p) => p.phone).map((p) => p.name)).toEqual(['android-mid', 'iphone']);
    for (const [key, p] of Object.entries(PROFILES)) expect(p.name).toBe(key);
  });

  // Throttling, bytes on the wire and the times held against targets come from CDP.
  it('measures on Chromium only', () => {
    expect(Object.values(PROFILES).filter((p) => p.measures).map((p) => p.engine)).toEqual(['chromium', 'chromium']);
  });
});

describe('what a run visits', () => {
  const names = (p: readonly { name: string }[]) => p.map((x) => x.name);
  const all = ['laptop', 'android-mid', 'laptop-firefox', 'laptop-webkit', 'iphone'];

  it('measures on the measuring profiles and smokes every one', () => {
    const run = plan(undefined, undefined);
    expect(names(run.measure)).toEqual(['laptop', 'android-mid']);
    expect(run.scenarios).toHaveLength(SCENARIOS.length);
    expect(names(run.smoke)).toEqual(all);
  });

  it('--only smoke smokes and measures nothing', () => {
    const run = plan('smoke', undefined);
    expect(run.measure).toEqual([]);
    expect(names(run.smoke)).toEqual(all);
  });

  it('--only <scenario> measures it and smokes nothing', () => {
    const run = plan('roast-mutton', undefined);
    expect(names(run.scenarios)).toEqual(['roast-mutton']);
    expect(names(run.measure)).toEqual(['laptop', 'android-mid']);
    expect(run.smoke).toEqual([]);
  });

  it('--profile narrows both, and a smoke-only profile cannot be asked for a scenario', () => {
    expect(names(plan(undefined, 'iphone').smoke)).toEqual(['iphone']);
    expect(plan(undefined, 'iphone').measure).toEqual([]);
    expect(() => plan('roast-mutton', 'iphone')).toThrow(/--only smoke/);
    expect(() => plan(undefined, 'opera')).toThrow(/laptop-firefox/);
  });
});

/** A canvas of `n` samples of the Void, with `lit` of them showing something. */
function pixels(n: number, lit: number): number[] {
  return Array.from({ length: n }, (_, i) => (i < lit ? [200, 180, 120, 255] : [2, 3, 8, 255])).flat();
}

const caption = (over: Partial<CaptionSeen> = {}): CaptionSeen => ({
  t: 0.5, text: 'It was Gandalf.', box: { left: 12, top: 450, right: 378, bottom: 524 }, viewport: { width: 390, height: 664 }, clipped: false, ...over,
});

/** A smoke run with nothing wrong. */
function smoke(over: Partial<Smoke> = {}): Smoke {
  return {
    profile: 'iphone', version: '26.6', canvas: canvasSample(pixels(1000, 200)), playedTo: 1,
    captions: [caption({ t: 0 }), caption(), caption({ t: 1 })], errors: [], broken: [], ...over,
  };
}

describe('the smoke checks', () => {
  it('pass when all is well', () => {
    expect(smokeFailures(smoke())).toEqual([]);
  });

  it('a blank canvas fails the smoke check', () => {
    for (const blank of [pixels(1000, 0), Array<number>(4000).fill(0), []]) {
      const [why] = smokeFailures(smoke({ canvas: canvasSample(blank) }));
      expect(why).toContain('iphone');
      expect(why).toContain('blank');
    }
    // A shade either way is not a picture.
    expect(canvasSample([2, 3, 8, 255, 3, 4, 9, 255]).differing).toBe(0);
    // A few stray pixels are not one either.
    expect(smokeFailures(smoke({ canvas: canvasSample(pixels(1000, 5)) }))).toHaveLength(1);
    expect(smokeFailures(smoke({ canvas: canvasSample(pixels(1000, 10)) }))).toEqual([]);
  });

  it('takes the colour most seen as the background, wherever the first sample falls', () => {
    expect(canvasSample([...pixels(10, 1)])).toEqual({ sampled: 10, differing: 1 });
  });

  it('a canvas that was never sampled fails', () => {
    expect(smokeFailures(smoke({ canvas: undefined }))[0]).toContain('front door');
  });

  it('a party that stopped short of t = 1 fails and says where', () => {
    expect(smokeFailures(smoke({ playedTo: 0.4123 }))[0]).toContain('t=0.412');
    expect(smokeFailures(smoke({ playedTo: undefined }))[0]).toContain(SMOKE.party);
  });

  it('any console error fails', () => {
    expect(smokeFailures(smoke({ errors: ['TypeError: x is undefined'] }))).toEqual(['iphone · smoke: console error: TypeError: x is undefined']);
  });

  it('a caption reaching past the viewport fails on a phone profile', () => {
    for (const box of [
      { left: -1, top: 450, right: 378, bottom: 524 },
      { left: 12, top: -2, right: 378, bottom: 524 },
      { left: 12, top: 450, right: 392, bottom: 524 },
      { left: 12, top: 600, right: 378, bottom: 670 },
    ]) {
      const [why] = smokeFailures(smoke({ captions: [caption({ t: 0 }), caption({ t: 0.5, box }), caption({ t: 1 })] }));
      expect(why).toContain('caption');
      expect(why).toContain('t=0.5');
      expect(why).toContain('390×664');
    }
    // Half a pixel of rounding is inside.
    expect(smokeFailures(smoke({ captions: Array(3).fill(caption({ box: { left: -0.4, top: 450, right: 390.4, bottom: 524 } })) }))).toEqual([]);
  });

  it('a phone caption that is cut off, empty or not shown fails', () => {
    for (const bad of [{ clipped: true }, { text: '' }, { box: { left: 0, top: 0, right: 0, bottom: 0 } }]) {
      expect(smokeFailures(smoke({ captions: [caption(bad), caption(), caption()] }))).toHaveLength(1);
    }
    expect(smokeFailures(smoke({ captions: [] }))[0]).toContain('caption');
  });

  it('asks no caption of a laptop', () => {
    expect(smokeFailures(smoke({ profile: 'laptop-webkit', captions: [] }))).toEqual([]);
  });

  it('a browser that could not run fails', () => {
    expect(smokeFailures(smoke({ broken: ['missing libgtk-4.so.1'], canvas: undefined, playedTo: undefined, captions: [] })))
      .toEqual(['iphone · smoke: missing libgtk-4.so.1']);
  });

  it('reads the caption at three passages: the first, a middle one and the last', () => {
    expect(captionMoments([0, 0.2, 0.4, 0.6, 0.8])).toEqual([0.01, 0.41, 0.81]);
    expect(captionMoments([0, 0.5, 0.995])).toEqual([0.01, 0.51, 1]);
  });

  it('visits the front door and the Unexpected Party on low, muted', () => {
    expect(SMOKE.frontDoor).toBe('#/?quality=medium&audio=off');
    expect(SMOKE.partyHash).toBe('#/event/unexpected-party?t=0&quality=low&audio=off');
  });

  it('heads the report, one row per profile, and its failures end it', () => {
    const md = reportMarkdown([result()], { date: '2026-12-07', commit: 'abc1234' }, [
      smoke(), smoke({ profile: 'laptop-firefox', version: '155.0', captions: [], playedTo: 0.5 }),
    ]);
    expect(md).toContain('### Smoke checks');
    expect(md).toContain('| iphone | webkit 26.6 | drawn | t=1 | 3 inside | none | ✓ |');
    expect(md).toContain('| laptop-firefox | firefox 155.0 | drawn | t=0.5 | – | none | ✗ |');
    expect(md.indexOf('### Smoke checks')).toBeLessThan(md.indexOf('### android-mid'));
    expect(md).toContain('- laptop-firefox · smoke:');
  });
});

describe('the counts gate, `npm run perf -- --counts` (#199)', () => {
  const events = ['roast-mutton', 'unexpected-party', 'riddles-in-the-dark'];
  const said = (visits: ReturnType<typeof countVisits>) => visits.map((v) => `${v.profile.name} ${v.scenario.name}`);

  it('counts every staged event at every quality on a laptop, and at low on a phone', () => {
    const visits = said(countVisits(undefined, undefined, events));
    for (const id of events) {
      for (const q of ['low', 'medium', 'high']) expect(visits).toContain(`laptop ${id}-${q}`);
      expect(visits).toContain(`android-mid ${id}-low`);
    }
    expect(visits.filter((v) => v.startsWith('android-mid'))).toHaveLength(events.length);
  });

  it('counts the views that are not events too', () => {
    const visits = said(countVisits(undefined, undefined, events));
    for (const name of ['front-door', 'world-erebor', 'quest-of-erebor']) expect(visits).toContain(`laptop ${name}`);
    expect(visits).toHaveLength(events.length * 4 + 3);
  });

  it('takes --only and --profile', () => {
    expect(said(countVisits('roast-mutton', undefined, events)))
      .toEqual(['laptop roast-mutton-low', 'laptop roast-mutton-medium', 'laptop roast-mutton-high', 'android-mid roast-mutton-low']);
    expect(said(countVisits('roast-mutton', 'android-mid', events))).toEqual(['android-mid roast-mutton-low']);
    expect(said(countVisits('world-erebor', undefined, events))).toEqual(['laptop world-erebor']);
  });

  // A gate that measures nothing would be green for the wrong reason.
  it('refuses to run with nothing to count', () => {
    expect(() => countVisits(undefined, undefined, [])).toThrow(/no staged event/);
    expect(() => countVisits(undefined, 'iphone', events)).toThrow(/nothing to count/);
    expect(() => countVisits('smoke', undefined, events)).toThrow(/smoke/);
  });

  it('reports the counts and what is over, with no times or frame rates', () => {
    const report = countsMarkdown([
      result({ scenario: 'roast-mutton-low', profile: 'laptop', quality: 'low', drawCalls: { value: 151, t: 0.5 } }),
      result({ scenario: 'riddles-in-the-dark-low', profile: 'laptop', quality: 'low', broken: 'Timeout 180000ms exceeded.' }),
    ], { date: '2026-12-08', commit: 'abc1234' });
    expect(report).toContain('| roast-mutton-low | low | **151** / 150 ✗ |');
    expect(report).toContain('laptop · roast-mutton-low: 151 draw calls at t=0.5, over the low budget of 150');
    expect(report).toContain('laptop · riddles-in-the-dark-low: Timeout 180000ms exceeded.');
    expect(report).not.toMatch(/Times|fps|Bytes/);
  });
});

describe('the harness sends a model as GitHub Pages does (#209)', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'ardatir-serve-'));
  const glb = Buffer.alloc(20_000, 'ardatir');
  mkdirSync(path.join(root, 'data/models'), { recursive: true });
  writeFileSync(path.join(root, 'data/models/a b.glb'), glb);
  writeFileSync(path.join(root, 'data/models/a.mp3'), glb);

  async function get(url: string, accept: string) {
    const handle = gzipModels(root);
    const server = createServer((req, res) => handle(req, res, () => { res.statusCode = 299; res.end(); }));
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    try {
      // Not fetch: it would unpack the body, and what was on the wire is what is being checked.
      return await new Promise<{ status?: number; headers: IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
        const { port } = server.address() as AddressInfo;
        request({ port, host: '127.0.0.1', path: url, headers: { 'accept-encoding': accept } }, (res) => {
          const parts: Buffer[] = [];
          res.on('data', (d: Buffer) => parts.push(d));
          res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) }));
        }).on('error', reject).end();
      });
    } finally {
      server.close();
    }
  }

  it('gzips a .glb for a browser that takes gzip', async () => {
    const got = await get('/data/models/a%20b.glb?v=1', 'gzip, deflate, br');
    expect(got.status).toBe(200);
    expect(got.headers['content-encoding']).toBe('gzip');
    expect(got.headers['content-type']).toBe('model/gltf-binary');
    expect(got.headers['content-length']).toBe(String(got.body.length));
    expect(got.body.length).toBeLessThan(glb.length / 2);
    expect(gunzipSync(got.body).equals(glb)).toBe(true);
  });

  it.each([
    ['/data/models/a.mp3', 'gzip'],
    ['/data/models/a%20b.glb', 'identity'],
    ['/data/models/missing.glb', 'gzip'],
    ['/..%2F..%2Fetc%2Fx.glb', 'gzip'],
  ])('leaves %s (accept %s) to vite preview', async (url, accept) => {
    expect((await get(url, accept)).status).toBe(299);
  });
});
