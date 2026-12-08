// The devices `npm run perf` stands in for. Agents have no phones, so the mid-range Android is
// Chromium with Playwright's Pixel 7 descriptor on a slowed processor and a slow line, and Safari is
// Playwright's WebKit: its engine, not Safari and not iOS (#184). Everything draws in software, so
// no frame rate measured here is a device's (#30).

export type ProfileName = 'laptop' | 'android-mid' | 'laptop-firefox' | 'laptop-webkit' | 'iphone';

export interface Profile {
  name: ProfileName;
  engine: 'chromium' | 'firefox' | 'webkit';
  /** A Playwright device descriptor to start from (viewport, touch, pixel ratio, user agent). */
  device?: 'Pixel 7' | 'iPhone 13';
  viewport?: { width: number; height: number };
  deviceScaleFactor?: number;
  /** CDP `Emulation.setCPUThrottlingRate`: 1 is none. Only Chromium has it. */
  cpuThrottle: number;
  network?: { latencyMs: number; downKbps: number; upKbps: number };
  /** Whether the scenarios are measured on it; every profile runs the smoke checks. */
  measures: boolean;
  /** Whether the smoke checks read the caption: a narrow screen is where it runs out of room. */
  phone: boolean;
  /** Whether TIME_TARGETS are held against it. */
  targets: boolean;
}

const desktop = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, cpuThrottle: 1, phone: false, targets: false };

export const PROFILES: Record<ProfileName, Profile> = {
  laptop: { name: 'laptop', engine: 'chromium', ...desktop, measures: true },
  /** A mid-range Android of 2023 (Pixel 6a / Galaxy A54 class) on Slow 4G. */
  'android-mid': {
    name: 'android-mid', engine: 'chromium', device: 'Pixel 7', cpuThrottle: 4,
    network: { latencyMs: 150, downKbps: 1600, upKbps: 750 }, measures: true, phone: true, targets: true,
  },
  'laptop-firefox': { name: 'laptop-firefox', engine: 'firefox', ...desktop, measures: false },
  'laptop-webkit': { name: 'laptop-webkit', engine: 'webkit', ...desktop, measures: false },
  /** The descriptor's own viewport, 390×664: what Safari's bars leave of the 390×844 screen. */
  iphone: { name: 'iphone', engine: 'webkit', device: 'iPhone 13', cpuThrottle: 1, measures: false, phone: true, targets: false },
};

/** The goal's targets (#30), each with the profile that stands for it, or `device` where none can. */
export const MATRIX: Record<'chrome-desktop' | 'firefox-desktop' | 'safari-desktop' | 'ios-safari' | 'android-chrome', ProfileName | 'device'> = {
  'chrome-desktop': 'laptop',
  'firefox-desktop': 'laptop-firefox',
  'safari-desktop': 'laptop-webkit',
  'ios-safari': 'iphone',
  'android-chrome': 'android-mid',
};

/** Reported against, never failed on: in milliseconds from the start of the visit. */
export const TIME_TARGETS = {
  firstPaint: 1000,
  /** The front door's first canvas frame. */
  frontDoorFrame: 5000,
  /** An event's `ready()`. */
  eventReady: 15_000,
};

/** Chromium only: draw on swiftshader. Firefox and WebKit draw headless WebGL in software unasked. */
export const BROWSER_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

/** A visitor who has seen the opening and keeps the sidebar closed, as docs/ART.md reviews. */
export const STORAGE: Record<string, string> = {
  'ardatir.opening': '1',
  'ardatir.sidebar': JSON.stringify({ view: 'ages', open: false }),
};
