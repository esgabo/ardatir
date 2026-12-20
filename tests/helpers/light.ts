// How much of a light reaches a figure, to hold "it can be seen" in a number (docs/ART.md).

import type { Light } from '../../src/scene/lighting.ts';

export const rgb = (c: string): [number, number, number] => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const linear = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
const lum = (c: string) => { const [r, g, b] = rgb(c); return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b); };

/** What reaches a figure from the sky, the fill and the sun's share, in the colour it arrives in. */
export const onFigure = (l: Light) => l.hemiIntensity * lum(l.sky) + l.fillIntensity * lum(l.fill) + 0.5 * l.sunIntensity * lum(l.sun);
