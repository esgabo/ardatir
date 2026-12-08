// The devices `npm run perf` stands in for. Agents have no phones, so the mid-range Android is
// Chromium with Playwright's Pixel 7 descriptor on a slowed processor and a slow line. Everything
// draws on swiftshader (the processor), so no frame rate measured here is a device's (#30).

export interface Profile {
  name: string;
  /** A Playwright device descriptor to start from (touch, pixel ratio, user agent). */
  device?: 'Pixel 7';
  viewport?: { width: number; height: number };
  deviceScaleFactor?: number;
  /** CDP `Emulation.setCPUThrottlingRate`: 1 is none. */
  cpuThrottle: number;
  network?: { latencyMs: number; downKbps: number; upKbps: number };
  /** Whether TIME_TARGETS are held against it. */
  targets: boolean;
}

export const PROFILES: Record<'laptop' | 'android-mid', Profile> = {
  laptop: { name: 'laptop', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, cpuThrottle: 1, targets: false },
  /** A mid-range Android of 2023 (Pixel 6a / Galaxy A54 class) on Slow 4G. */
  'android-mid': { name: 'android-mid', device: 'Pixel 7', cpuThrottle: 4, network: { latencyMs: 150, downKbps: 1600, upKbps: 750 }, targets: true },
};

/** Reported against, never failed on: in milliseconds from the start of the visit. */
export const TIME_TARGETS = {
  firstPaint: 1000,
  /** The front door's first canvas frame. */
  frontDoorFrame: 5000,
  /** An event's `ready()`. */
  eventReady: 15_000,
};

export const BROWSER_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

/** A visitor who has seen the opening and keeps the sidebar closed, as docs/ART.md reviews. */
export const STORAGE: Record<string, string> = {
  'ardatir.opening': '1',
  'ardatir.sidebar': JSON.stringify({ view: 'ages', open: false }),
};
