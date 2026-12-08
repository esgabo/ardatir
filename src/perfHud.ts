// The ?perf readout (#30): what a device is actually doing, in a corner, with a button that copies
// it all as one line. An instrument, not interface, so it is English only. Loaded with a dynamic
// import() from main.ts, only when asked for: never import it statically.

import type * as THREE from 'three';
import { frameStats, perfLine, shortAgent, tenth, whyText, type Readout } from './perfStats';
import type { DeviceHints } from './scene/quality';
import './perfHud.css';

export interface PerfSources {
  renderer: THREE.WebGLRenderer;
  /** Asked every time: a measurement behind a loading card may take the quality down mid-visit. */
  quality: () => Pick<Readout, 'quality' | 'why' | 'measured'>;
  device: DeviceHints;
}

export interface PerfHud {
  read(): Readout;
  remove(): void;
}

/** Frames kept: more than 5 s of them at any refresh rate we will meet. */
const KEPT = 1500;

export function mountPerfHud({ renderer, quality, device }: PerfSources): PerfHud {
  // three.js clears its counts after the shadow pass, which would leave the shadows out. We clear
  // them ourselves instead, once a frame: whichever of this loop and the app's runs first in a
  // frame, exactly one render falls between two clearings.
  renderer.info.autoReset = false;
  renderer.info.reset();

  const frames: number[] = [];
  const counts = { drawCalls: 0, triangles: 0 };
  const agent = shortAgent(navigator.userAgent);

  const read = (): Readout => ({
    ...frameStats(frames),
    ...quality(),
    pixelRatio: renderer.getPixelRatio(),
    canvas: `${renderer.domElement.width}×${renderer.domElement.height}`,
    ...counts,
    cores: device.cores,
    memory: device.memory,
    coarsePointer: !!device.coarsePointer,
    agent,
  });

  const box = document.createElement('aside');
  box.className = 'perf-hud';
  box.setAttribute('aria-label', 'Performance readout');
  const text = document.createElement('pre');
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.textContent = 'Copy';
  box.append(text, copy);
  document.body.append(box);

  const paint = () => {
    const r = read();
    text.textContent = [
      `${r.fps === null ? '–' : tenth(r.fps)} fps · ${r.longFrames} long`,
      `median ${tenth(r.median)} · p95 ${tenth(r.p95)} ms`,
      `${r.quality} (${whyText(r)})`,
      `dpr ${r.pixelRatio} · ${r.canvas}`,
      `${r.drawCalls} calls · ${r.triangles.toLocaleString('en')} tris`,
      `${r.cores ?? '?'} cores · ${r.memory ?? '?'} GB · ${r.coarsePointer ? 'coarse' : 'fine'}`,
      r.agent,
    ].join('\n');
  };

  // Where the clipboard is refused (a plain http address on the local network), the line is shown
  // selected instead, ready to be copied by hand.
  const byHand = (line: string) => {
    const field = box.querySelector('textarea') ?? box.appendChild(document.createElement('textarea'));
    field.readOnly = true;
    field.value = line;
    field.select();
  };
  copy.addEventListener('click', () => {
    const line = perfLine(read());
    const written = navigator.clipboard?.writeText(line) ?? Promise.reject(new Error('no clipboard'));
    void written.then(() => {
      copy.textContent = 'Copied';
      setTimeout(() => { copy.textContent = 'Copy'; }, 1500);
    }, () => byHand(line));
  });

  let last: number | undefined;
  let painted = 0;
  let id = requestAnimationFrame(function tick(now) {
    id = requestAnimationFrame(tick);
    if (last !== undefined) frames.push(now - last);
    last = now;
    if (frames.length > KEPT) frames.splice(0, frames.length - KEPT);
    counts.drawCalls = renderer.info.render.calls;
    counts.triangles = renderer.info.render.triangles;
    renderer.info.reset();
    if (now - painted > 500) { painted = now; paint(); }
  });
  // A hidden tab stops drawing: the gap on the way back is not a frame.
  const hidden = () => { last = undefined; };
  document.addEventListener('visibilitychange', hidden);
  paint();

  return {
    read,
    remove() {
      cancelAnimationFrame(id);
      document.removeEventListener('visibilitychange', hidden);
      renderer.info.autoReset = true;
      box.remove();
    },
  };
}
