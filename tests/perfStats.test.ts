import { describe, expect, it } from 'vitest';
import { frameStats, perfLine, shortAgent, type Readout } from '../src/perfStats';
import { perfSearch, perfWanted } from '../src/routes';

describe('frameStats', () => {
  it('median and p95 of a known series', () => {
    // 10, 11 … 29 ms, shuffled: 20 frames.
    const series = [17, 29, 10, 22, 13, 25, 11, 28, 19, 14, 21, 26, 12, 23, 15, 27, 16, 24, 18, 20];
    const s = frameStats(series);
    expect(s.median).toBe(19.5);
    expect(s.p95).toBe(28); // nearest rank: the 19th of 20
    expect(s.fps).toBeCloseTo(1000 / 19.5, 5); // 20 frames in 390 ms
    expect(s.longFrames).toBe(0);
  });

  it('an empty window has no fps', () => {
    expect(frameStats([])).toEqual({ fps: null, median: 0, p95: 0, longFrames: 0 });
  });

  it('a frame over 50 ms counts as long, one at 50 does not', () => {
    expect(frameStats([16, 50, 50.1, 120]).longFrames).toBe(2);
    expect(frameStats([50]).longFrames).toBe(0);
  });

  it('only the last 5 s count', () => {
    const old = Array<number>(30).fill(200); // six seconds of stutter, then …
    const recent = Array<number>(250).fill(20); // … exactly five smooth ones
    expect(frameStats([...old, ...recent])).toEqual({ fps: 50, median: 20, p95: 20, longFrames: 0 });
  });

  it('can look further back, as the perf harness does', () => {
    const series = [...Array(100).fill(100), ...Array(250).fill(20)]; // 10 s slow, then 5 s fast
    expect(frameStats(series).longFrames).toBe(0);
    expect(frameStats(series, 15_000).longFrames).toBe(100);
  });

  it('keeps a frame longer than the window while it is the newest one', () => {
    expect(frameStats([16, 6000])).toMatchObject({ median: 6000, longFrames: 1 });
  });
});

describe('perfWanted', () => {
  it('is asked for by ?perf=1, before the hash or in its query', () => {
    expect(perfWanted('?perf=1', '#/event/roast-mutton', false)).toBe(true);
    expect(perfWanted('', '#/event/roast-mutton?t=0.4&perf=1', false)).toBe(true);
    expect(perfWanted('', '#/event/roast-mutton', false)).toBe(false);
  });

  it('is remembered across links that do not say it, until ?perf=0', () => {
    expect(perfWanted('', '#/lives', true)).toBe(true);
    expect(perfWanted('', '#/lives?perf=0', true)).toBe(false);
    // The hash is the newer word: the query before it stays as typed through every in-site link.
    expect(perfWanted('?perf=1', '#/lives?perf=0', true)).toBe(false);
  });
});

describe('perfSearch', () => {
  it('drops a ?perf= that the tab has since gone against, so ?perf=0 sticks', () => {
    expect(perfSearch('?perf=1', false)).toBe('');
    expect(perfSearch('?perf=1&x=2', false)).toBe('?x=2');
    expect(perfSearch('?perf=0', true)).toBe('');
    // What is left asks for nothing, so the next link and a reload both stay off.
    expect(perfWanted(perfSearch('?perf=1', false), '#/time/third-age/2941', false)).toBe(false);
  });

  it('leaves an address alone that agrees, or that does not say', () => {
    expect(perfSearch('?perf=1', true)).toBe('?perf=1');
    expect(perfSearch('?perf=0', false)).toBe('?perf=0');
    expect(perfSearch('?x=2', false)).toBe('?x=2');
    expect(perfSearch('', true)).toBe('');
  });
});

describe('shortAgent', () => {
  it('names the browser and the system', () => {
    expect(shortAgent('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'))
      .toBe('Chrome 140, Android 10');
    expect(shortAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'))
      .toBe('Safari 18.5, iOS 18.5');
    expect(shortAgent('Mozilla/5.0 (X11; Linux x86_64; rv:142.0) Gecko/20100101 Firefox/142.0')).toBe('Firefox 142, Linux');
    expect(shortAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0'))
      .toBe('Edge 140, Windows');
    expect(shortAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15'))
      .toBe('Safari 18.5, macOS');
  });

  it('cuts down what it does not recognise', () => {
    expect(shortAgent('curl/8.5.0')).toBe('curl/8.5.0');
    expect(shortAgent('x'.repeat(100))).toHaveLength(40);
  });
});

describe('perfLine', () => {
  const readout: Readout = {
    fps: 58.64, median: 16.7, p95: 22.45, longFrames: 1, quality: 'low', why: 'asked', pixelRatio: 1,
    canvas: '390×844', drawCalls: 128, triangles: 214532, cores: 8, memory: 4, coarsePointer: true,
    agent: 'Chrome 140, Android 10',
  };

  it('says everything on one line', () => {
    expect(perfLine(readout)).toBe(
      'fps 58.6 · median 16.7 ms · p95 22.4 ms · long 1 · quality low (asked) · dpr 1 · canvas 390×844'
      + ' · calls 128 · triangles 214532 · cores 8 · memory 4 GB · pointer coarse · Chrome 140, Android 10');
  });

  it('says what a browser will not tell', () => {
    const line = perfLine({ ...readout, fps: null, cores: undefined, memory: undefined, coarsePointer: false });
    expect(line).toContain('fps –');
    expect(line).toContain('cores ? · memory ? · pointer fine');
    expect(line).not.toContain('\n');
  });

  it('says what a measured quality was measured at', () => {
    const measured = { median: 61.25, frames: Array<number>(24).fill(61.25) };
    expect(perfLine({ ...readout, why: 'measured', measured })).toContain('quality low (measured at 61.3 ms over 24 frames)');
    // A level remembered from an earlier visit, not measured again yet, has no figure to give.
    expect(perfLine({ ...readout, why: 'measured' })).toContain('quality low (measured) ·');
  });
});
