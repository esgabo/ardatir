// A whole telling played on an emulated phone (Pixel 7, 4x CPU, Slow 4G): every seek of the
// recording after it started (each one a break the visitor hears), every time its position stood
// still or went back against the wall clock, and how far the scene stood from the voice.
// usage: node telling.mjs [#/event/<id>] [--paint] [--block]
//   --paint: software painting, so frames run long as on a busy phone
//   --block: three 600 ms main-thread tasks in the first seconds, as a phone's late shader or upload
const R = process.env.SITE ?? '/home/prox/orca/workspaces/ardatir/sub-239';
const { chromium, devices } = await import(R + '/node_modules/playwright/index.mjs');
const { preview } = await import(R + '/node_modules/vite/dist/node/index.js');
const paint = process.argv.includes('--paint'), block = process.argv.includes('--block');
const hash = process.argv.find((a) => a.startsWith('#')) ?? '#/event/roast-mutton';
process.chdir(R);
const server = await preview({ root: R, preview: { port: 0, host: '127.0.0.1' }, logLevel: 'warn' });
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ ...devices['Pixel 7'] });
await ctx.addInitScript(({ paint }) => {
  localStorage.setItem('ardatir.opening', '1');
  const log = (window.__log = { seeks: [], samples: [], sets: [], events: [] });
  const A = window.Audio;
  window.Audio = function (src) {
    const a = new A(src); window.__a = a;
    a.addEventListener('seeking', () => log.seeks.push([performance.now(), a.currentTime]));
    // every seek the page itself asks for, and what it was asked from
    const own = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime');
    Object.defineProperty(a, 'currentTime', { get: () => own.get.call(a), set: (v) => { log.sets.push([performance.now(), +own.get.call(a).toFixed(3), +v.toFixed(3)]); own.set.call(a, v); } });
    for (const n of ['play', 'playing', 'waiting', 'pause', 'seeked']) a.addEventListener(n, () => log.events.push([performance.now(), n, +own.get.call(a).toFixed(3)]));
    return a;
  };
  const C = window.AudioContext;
  window.AudioContext = class extends C { constructor(...x) { super(...x); window.__c = this; } };
  if (!paint) {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (...args) { const c = real.apply(this, args); if (args[0] === 'webgl2' && c) c.enable(c.RASTERIZER_DISCARD); return c; };
  }
  const tick = () => {
    const a = window.__a, c = window.__c, s = window.ardatir?.state;
    if (s) log.samples.push([performance.now(), a && !a.paused && a.currentTime > 0 ? a.currentTime : null, s.t, c?.state === 'running' ? c.currentTime : null, s.playing]);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}, { paint });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.enable');
await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 93750 });
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await page.goto(base + hash, { timeout: 180000 });
const press = process.argv.find((x) => x.startsWith('--press='))?.slice(8) ?? '#play';
if (process.argv.includes('--card')) await page.waitForFunction(() => document.body.classList.contains('loading-card'), undefined, { timeout: 180000, polling: 30 });
else {
await page.evaluate(async () => { while (!window.ardatir) await new Promise((r) => setTimeout(r, 20)); await window.ardatir.ready(); });
await page.waitForFunction(() => !document.getElementById('first-paint') && document.getElementById('loading')?.hidden !== false, undefined, { timeout: 180000, polling: 100 });
await page.waitForTimeout(1000);
}
await page.locator(press).click({ timeout: 180000 });
if (block) await page.evaluate(() => { for (const at of [1500, 3000, 5000]) setTimeout(() => { const end = performance.now() + 600; while (performance.now() < end); }, at); });
await page.waitForFunction(() => { const { state } = window.ardatir; return state.t >= 1 && !state.playing; }, undefined, { timeout: 600000, polling: 500 });
const r = await page.evaluate(() => {
  const { event } = window.ardatir.state;
  return { log: window.__log, underruns: window.__c?.playbackStats?.underrunEvents ?? null, audio: event.audioFiles.en ?? null, ts: event.narration.map((p) => p.t) };
});
// the clock's own map between t and seconds (src/eventClock.ts)
const secondsAt = r.audio && (() => {
  const knots = [{ t: 0, s: 0 }, ...r.ts.map((t, i) => ({ t, s: r.audio.starts[i] })), { t: 1, s: r.audio.duration }];
  return (t) => { for (let i = 1; i < knots.length; i++) if (t <= knots[i].t) { const a = knots[i - 1], b = knots[i]; return b.t === a.t ? a.s : a.s + ((t - a.t) / (b.t - a.t)) * (b.s - a.s); } return r.audio.duration; };
})();
const s = r.log.samples.filter((x) => x[4]);
// how far a position has fallen behind the wall clock since it was last level with it, at worst (ms)
const lost = (col) => { let min = Infinity, worst = 0; for (const x of s) { if (x[col] === null) continue; const o = x[0] / 1000 - x[col]; min = Math.min(min, o); worst = Math.max(worst, o - min); } return Math.round(worst * 1000); };
// when it fell behind by more than 50 ms between two frames: seconds after the press, ms lost
const when = (col) => s.slice(1).flatMap((x, i) => { if (x[col] === null || s[i][col] === null) return []; const l = (x[0] - s[i][0]) - (x[col] - s[i][col]) * 1000; return l > 50 ? [[+((x[0] - s[0][0]) / 1000).toFixed(2), Math.round(l)]] : []; });
// the same, once the output is under way (the first 3 s of playing left out)
const after = (col) => { let min = Infinity, worst = 0; const t0 = s.find((x) => x[col] !== null)?.[0]; for (const x of s) { if (x[col] === null || x[0] - t0 < 3000) continue; const o = x[0] / 1000 - x[col]; min = Math.min(min, o); worst = Math.max(worst, o - min); } return Math.round(worst * 1000); };
if (process.argv.includes('--when')) console.log('recording', JSON.stringify(when(1).slice(0, 40)), '\nsynth', JSON.stringify(when(3).slice(0, 40)));
const gaps = s.slice(1).map((x, i) => x[0] - s[i][0]).sort((a, b) => a - b);
const first = s.find((x) => x[1] !== null)?.[0];
const drift = secondsAt ? s.filter((x) => x[1] !== null && x[1] > r.audio.starts[0] && x[1] < r.audio.duration - 0.1 && !(x[2] >= 1)).map((x) => Math.abs(secondsAt(x[2]) - x[1])).sort((a, b) => a - b) : [];
const backs = s.slice(1).filter((x, i) => x[2] < s[i][2] - 1e-9).length;
if (process.argv.includes('--trace')) console.log(s.slice(0, 140).filter((_, i) => i % 3 === 0).map((x) => `${Math.round(x[0] - s[0][0])} a=${x[1]?.toFixed(3)} h=${secondsAt(x[2]).toFixed(3)}`).join('\n'));
if (process.argv.includes('--trace')) { const t0 = s[0][0]; console.log('sets', JSON.stringify(r.log.sets.slice(0, 20).map(([n, f, to]) => [Math.round(n - t0), f, to]))); console.log('events', JSON.stringify(r.log.events.slice(0, 40).map(([n, e, c]) => [Math.round(n - t0), e, c]))); }
console.log(JSON.stringify({
  hash, paint, block, frames: gaps.length, p50ms: Math.round(gaps[gaps.length >> 1]), maxMs: Math.round(gaps.at(-1)),
  recording: !!r.audio,
  seeks: r.log.seeks.map(([n, c]) => `${((n - s[0][0]) / 1000).toFixed(1)}s->${c.toFixed(2)}`),
  recordingLostMs: r.audio ? lost(1) : 'no recording',
  synthLostMs: lost(3), synthUnderruns: r.underruns,
  sceneToVoiceS: drift.length ? { median: +drift[drift.length >> 1].toFixed(3), p99: +drift[Math.floor(drift.length * 0.99)].toFixed(3), max: +drift.at(-1).toFixed(3) } : null,
  sceneWentBack: backs, recordingLostAfter3sMs: r.audio ? after(1) : 'no recording', synthLostAfter3sMs: after(3),
}));
await browser.close(); await server.close();
