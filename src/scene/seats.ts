// Where a seated figure meets its seat (docs/DESIGN.md §9.2, docs/MODELS.md "Seats"): what a
// staging keyframe's `y` is worked out from for `sit` and `play`. Pure; tests/seats.test.ts
// measures the packed models against it. The content build reads it (scripts/content/beasts.ts),
// so it imports nothing of the browser's.

/** Height of a figure at `Character.scale` 1: the placeholder's, and a glTF model is scaled to match. */
export const FIGURE_HEIGHT = 0.82;

/**
 * How high the underside of a seated figure's hips and thighs is above its feet, as a fraction
 * of its height, per body type. The surface that touches the seat, not the hip joint above it.
 * Made by `SIT_HIP` in scripts/models/blender/hobbit_rig.py, dwarf_rig.py and tallfolk_rig.py (metres),
 * troll_rig.py (a fraction: a troll sits low for his size, on a stump), gollum_rig.py and
 * goblin_rig.py (a fraction).
 */
export const SIT_HIP = { hobbit: 0.2, dwarf: 0.2, tallfolk: 0.25, troll: 0.14, gollum: 0.2, goblin: 0.17 } as const;

/**
 * The `y` that seats a figure: the seat's height above the walkable ground, less its seated hip
 * height. `scale` is the character's (`Character.scale`); everything is in tile units.
 */
export function sitY(seat: number, body: keyof typeof SIT_HIP, scale: number): number {
  return seat - SIT_HIP[body] * FIGURE_HEIGHT * scale;
}
