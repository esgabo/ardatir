// The light of a diorama, from `t` (staging.yaml `light`): a few looks (dawn to night), blended
// between the keys. Pure, so a scrub or a deep link lands on exactly the same light.

import type { LightKey, LightPreset } from '../data/types';

/** Everything the stage sets from the light: one value per t. */
export interface Light {
  /** Sun (or moon) colour, intensity and direction it shines from. */
  sun: string;
  sunIntensity: number;
  sunFrom: [number, number, number];
  sky: string;
  ground: string;
  hemiIntensity: number;
  background: string;
  /**
   * A soft second light from the viewer's side, which comes up as the sun goes down.
   *
   * A night diorama lit only by a weak moon and a hearth is atmospheric and unreadable: the
   * faces, the gestures and half the set disappear. This is the lamp a model-maker puts beside
   * the case. It never casts a shadow and it never touches story state, so what it lifts is how
   * well the scene can be seen, not what is happening in it.
   */
  fill: string;
  fillIntensity: number;
  /** How lit the lamps and windows are: 0 by day, 1 at night. With `hearth`, the hour for sound. */
  lamps: number;
  /**
   * How high the fire burns (`fx-fire`, `glow-fire*`, the crackle): 0 banked low for the day, 1
   * the light of the room. Apart from `lamps`, so a scene can sit in the dark by a fire.
   */
  hearth: number;
  /** Fireflies, from 0 (none) to 1. */
  fireflies: number;
  /**
   * The colour of the air between the front of the tile and the back.
   *
   * Close to `background`, never a bright sky-grey: a diorama is a lit object on a dark field,
   * and air the colour of daylight makes its far edge glow and dissolve instead of receding.
   * Haze here darkens toward the void, which is what reads as depth.
   */
  fog: string;
  /** How much of that air there is: 0 is clear, 1 is a thick morning mist. */
  fogDepth: number;
}

export const LIGHTS: Record<LightPreset, Light> = {
  dawn: { sun: '#ffb37a', sunIntensity: 1.3, sunFrom: [12, 5, 7], sky: '#ffd9c0', ground: '#4a3a50', hemiIntensity: 0.75, background: '#2a2433', fill: '#c9b0c6', fillIntensity: 0.5, lamps: 0.45, hearth: 0.45, fireflies: 0, fog: '#3d3242', fogDepth: 0.62 },
  morning: { sun: '#fff0d0', sunIntensity: 2.3, sunFrom: [10, 12, 8], sky: '#fff4e0', ground: '#3a3040', hemiIntensity: 1.1, background: '#1d2029', fill: '#dfe8ff', fillIntensity: 0, lamps: 0, hearth: 0, fireflies: 0, fog: '#2c313b', fogDepth: 0.3 },
  // The look every diorama had before it had a light: the default.
  day: { sun: '#fff0d0', sunIntensity: 2.2, sunFrom: [8, 14, 5], sky: '#fff4e0', ground: '#3a3040', hemiIntensity: 1.1, background: '#1b1e26', fill: '#dfe8ff', fillIntensity: 0, lamps: 0, hearth: 0, fireflies: 0, fog: '#282d36', fogDepth: 0.22 },
  evening: { sun: '#ffc283', sunIntensity: 1.9, sunFrom: [-5, 7, 10], sky: '#ffd6a8', ground: '#3a2c3a', hemiIntensity: 0.8, background: '#231d26', fill: '#cfae92', fillIntensity: 0.34, lamps: 0.55, hearth: 0.55, fireflies: 0.2, fog: '#33262f', fogDepth: 0.34 },
  dusk: { sun: '#ff9468', sunIntensity: 1.0, sunFrom: [-9, 3.5, 7], sky: '#9a90c8', ground: '#2e2638', hemiIntensity: 0.75, background: '#17151f', fill: '#a9aee0', fillIntensity: 0.68, lamps: 1, hearth: 1, fireflies: 1, fog: '#232030', fogDepth: 0.46 },
  night: { sun: '#a8bcff', sunIntensity: 0.5, sunFrom: [-4, 12, -6], sky: '#6a7ab0', ground: '#181826', hemiIntensity: 0.5, background: '#0c0e16', fill: '#a8bdea', fillIntensity: 1.3, lamps: 1, hearth: 1, fireflies: 0.7, fog: '#151827', fogDepth: 0.5 },
  // One bright instant (lightning, a wizard's staff): night's air and lamps with the sun, sky and fill pushed
  // far up and gone white. Under a place's grade (the underground halves the sun and ambient) it is still
  // several times night's light, which the other hours, being dimmer by design, never are. Keyed between two
  // keys of the hour it falls in, so it reads as a flash and is gone; `hearth == lamps`, so the fire is as night.
  flash: { sun: '#f4f6ff', sunIntensity: 3.4, sunFrom: [6, 12, 8], sky: '#ffffff', ground: '#4a4a62', hemiIntensity: 1.6, background: '#14172a', fill: '#ffffff', fillIntensity: 2.6, lamps: 1, hearth: 1, fireflies: 0.7, fog: '#151827', fogDepth: 0.5 },
  // The dawn of a place whose grade takes the light away (the underground halves the sun and the ambient): `dawn` under it
  // lights a figure less than `night` does, so a morning after a night reads as more night. Dawn's colours, brighter, with a
  // lifted sky behind, so the change is seen.
  daybreak: { sun: '#ffc094', sunIntensity: 2.4, sunFrom: [12, 5, 7], sky: '#ffe2d0', ground: '#5a4a5e', hemiIntensity: 1.3, background: '#4a3c54', fill: '#e0ccd8', fillIntensity: 1.1, lamps: 0.3, hearth: 0.3, fireflies: 0, fog: '#5e4c66', fogDepth: 0.55 },
  // Dark but for the fire: no sun or moon, the lamps nearly out, and a low warm second light
  // where night has its blue one, so faces away from the hearth can still be read.
  firelight: { sun: '#ff9a52', sunIntensity: 0, sunFrom: [-4, 12, -6], sky: '#9a5c3c', ground: '#221614', hemiIntensity: 0.42, background: '#0f0b0d', fill: '#e8a474', fillIntensity: 0.75, lamps: 0.15, hearth: 1, fireflies: 0, fog: '#1d1416', fogDepth: 0.42 },
  // A feast by firelight: the fire's own colours and no sun, with the fill and the sky well up, so that
  // a whole hall at table can be seen and not only those nearest the hearth (#295). The lamps burn too.
  feast: { sun: '#ff9a52', sunIntensity: 0, sunFrom: [-4, 12, -6], sky: '#b4704a', ground: '#2e1e1a', hemiIntensity: 0.75, background: '#140e10', fill: '#f2b484', fillIntensity: 1.2, lamps: 0.6, hearth: 1, fireflies: 0, fog: '#241a1b', fogDepth: 0.36 },
};

function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: number[]): string {
  return '#' + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
}

const lerp = (a: number, b: number, f: number) => a + (b - a) * f;

/** Two colours mixed: `f` = 0 is `a`, 1 is `b`. Channel by channel, which is enough at these strengths. */
export const lerpColour = (a: string, b: string, f: number) => toHex(hex(a).map((v, i) => lerp(v, hex(b)[i], f)));

/** A colour pulled toward its own brightness: `s` = 1 leaves it, 0 makes it grey. */
export function desaturate(c: string, s: number): string {
  const [r, g, b] = hex(c);
  const grey = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return toHex([r, g, b].map((v) => lerp(grey, v, s)));
}

/**
 * Where the haze begins and where it is total, in world units from the camera.
 *
 * The isometric camera sits about 35 units from the middle of a 14-unit tile, so its near corner
 * is about 26 away and its far corner about 43. The haze starts just in front of the near corner
 * and runs far past the back of the tile, which keeps the ramp gentle across it: at its thinnest
 * the far corner is about a fifth hazed and the near corner not at all, at its thickest about
 * half and a twentieth. Air in front of the tile would fog the thing being looked at, and a far
 * corner much past half would lose the back of the scene rather than set it back.
 */
/**
 * Where the soft second light comes from: the viewer's side of the tile and a little above, far
 * enough off the camera's own corner that faces still shade from one side to the other. Fixed, so
 * it cannot turn with the orbit and make the scene swim.
 */
export const FILL_FROM: readonly [number, number, number] = [10, 9, 14];

export function fogRange(depth: number): [number, number] {
  const d = Math.min(1, Math.max(0, depth));
  return [26 - 2 * d, 104 - 44 * d];
}

/**
 * The fire in a set at this light: its point light's strength and reach, and how bright its
 * flames glow (before flicker, and times the material's own strength).
 *
 * Where the fire only keeps pace with the lamps it is a hearth in a lit room. Where it outshines
 * them it is the light of the room, so it is stronger and reaches across it. Every preset but
 * `firelight` has `hearth == lamps`, so a scene without it looks exactly as it did.
 *
 * `room` is how far the kit says the fire's own room goes, from the fire to its farthest corner.
 * A point light does not stop at a wall, and a fire that fills a room should not light the next
 * one through the plaster, so the reach never passes it.
 */
export function fireAt(light: Light, room?: number): { intensity: number; emissive: number; reach: number } {
  const alone = Math.max(0, light.hearth - light.lamps);
  return {
    intensity: 1.5 + 4 * light.hearth + 4 * alone,
    emissive: 0.6 + 1.4 * light.hearth,
    reach: Math.min(3.2 + 3.8 * alone, room ?? Infinity),
  };
}

/** Two lights mixed: `f` = 0 is `a`, 1 is `b`. */
export function mixLights(a: Light, b: Light, f: number): Light {
  return {
    sun: lerpColour(a.sun, b.sun, f),
    sunIntensity: lerp(a.sunIntensity, b.sunIntensity, f),
    sunFrom: [0, 1, 2].map((i) => lerp(a.sunFrom[i], b.sunFrom[i], f)) as [number, number, number],
    sky: lerpColour(a.sky, b.sky, f),
    ground: lerpColour(a.ground, b.ground, f),
    hemiIntensity: lerp(a.hemiIntensity, b.hemiIntensity, f),
    background: lerpColour(a.background, b.background, f),
    fill: lerpColour(a.fill, b.fill, f),
    fillIntensity: lerp(a.fillIntensity, b.fillIntensity, f),
    lamps: lerp(a.lamps, b.lamps, f),
    hearth: lerp(a.hearth, b.hearth, f),
    fireflies: lerp(a.fireflies, b.fireflies, f),
    fog: lerpColour(a.fog, b.fog, f),
    fogDepth: lerp(a.fogDepth, b.fogDepth, f),
  };
}

/**
 * How much of a `flash` is left of night for a visitor who has asked for less motion: enough to see
 * a staff flash, and under the general-flash threshold (a tenth of white) even in a cave.
 */
const CALM_FLASH = 0.1;

/**
 * The light at t: each key's look at its own t, eased between keys, held before the first and
 * after the last. Without keys, the default day. `calm` is reduced motion: a `flash` is damped.
 */
export function lightAt(keys: readonly LightKey[] | undefined, t: number, calm = false): Light {
  if (!keys?.length) return LIGHTS.day;
  const look = (p: LightPreset) => (calm && p === 'flash' ? mixLights(LIGHTS.night, LIGHTS.flash, CALM_FLASH) : LIGHTS[p]);
  if (t <= keys[0].t) return look(keys[0].preset);
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t < b.t) {
      const u = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1;
      return mixLights(look(a.preset), look(b.preset), u * u * (3 - 2 * u));
    }
  }
  return look(keys[keys.length - 1].preset);
}

/** How far the sun has gone: 0 in evening light or brighter, 1 by night. What a dark coat needs to be seen. */
export const dimness = (light: Light): number => Math.min(1, Math.max(0, 1.5 - light.sunIntensity));
