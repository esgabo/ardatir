import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PROFILES } from '../scripts/perf/profiles';
import { failures, kindOf, landed, peaks, reportMarkdown, timeMarks, type Result } from '../scripts/perf/report';
import { pickScenarios, SCENARIOS } from '../scripts/perf/scenarios';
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

  it('the phone is a Pixel 7 on a slowed processor and Slow 4G', () => {
    expect(PROFILES['android-mid']).toMatchObject({ device: 'Pixel 7', cpuThrottle: 4, network: { latencyMs: 150, downKbps: 1600, upKbps: 750 } });
    expect(PROFILES.laptop).toMatchObject({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, cpuThrottle: 1 });
    expect(PROFILES.laptop.network).toBeUndefined();
  });
});
