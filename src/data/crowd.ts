// Which figure draws which kind of army (docs/DESIGN.md §4.9, #479): the people are modelled in
// Blender (scripts/models/blender/crowd.py, all kinds in one file), the creatures are drawn in code
// (src/scene/crowd.ts). Shared by the build (what an event downloads) and the site.

import type { ArmyKind } from './types.ts';

export const CROWD_MODELS = ['man', 'elf', 'dwarf', 'goblin', 'hobbit'] as const;
export type CrowdModel = (typeof CROWD_MODELS)[number];
export const CROWD_CREATURES = ['wolf', 'eagle', 'spider'] as const;
export type CrowdCreature = (typeof CROWD_CREATURES)[number];
export type CrowdBodyName = CrowdModel | CrowdCreature;

/** The people's models, as `model:` paths go (under assets/): one file, a node a kind. */
export const CROWD_FILE = 'props/crowd/crowd.glb';

/** Every army kind has a body: a new kind fails the typecheck until it says which. */
const BODY: Record<ArmyKind, CrowdBodyName> = {
  man: 'man', elf: 'elf', dwarf: 'dwarf', goblin: 'goblin', hobbit: 'hobbit',
  orc: 'goblin', // the same crooked outline, drawn taller and in its own colours
  wolf: 'wolf', warg: 'wolf', eagle: 'eagle', spider: 'spider',
};

/** The body an army of this faction kind is drawn with; an unknown kind is drawn as men. */
export function crowdBody(kind: string | undefined): CrowdBodyName {
  return BODY[kind as ArmyKind] ?? 'man';
}

export function isModelled(body: CrowdBodyName): body is CrowdModel {
  return (CROWD_MODELS as readonly string[]).includes(body);
}
