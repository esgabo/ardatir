// Are a scene's crowds the height of their people beside the named figures (#479)? A crowd far off
// may stay a token; one that comes near somebody we know is compared with them.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { expect } from 'vitest';
import YAML from 'yaml';
import type { EventDetail, Faction } from '../../src/data/types.ts';
import { sampleArmy } from '../../src/scene/armies.ts';
import { FIGURE_HEIGHT } from '../../src/scene/seats.ts';
import { onTile, samplePose } from '../../src/timeline.ts';
import { dressedArmies, shapeOf } from './crowd.ts';

/**
 * How tall each people stands, in tile units, as the named figures are drawn (FIGURE_HEIGHT times
 * `Character.scale`): the thirteen dwarves are 1.02 to 1.08, Bard 1.52, the Elvenking 1.59,
 * Bilbo 0.82. A goblin is about a dwarf; a Warg comes to a hobbit's shoulder and more.
 */
const STATURE: Record<string, number> = {
  hobbit: 0.82, dwarf: 1.05, goblin: 0.95, orc: 1.1, man: 1.48, elf: 1.55, wizard: 1.45, warg: 0.65, wolf: 0.55,
};
/** Named figures drawn far bigger than their people on purpose: nobody is measured against them. */
const OUTSIZED = new Set(['great-goblin', 'bolg']);
/** A crowd figure within this of somebody named stands beside them. */
const NEAR = 3;
/** How far a crowd may stand from its people's height beside theirs, either way. */
const LEEWAY = 0.2;
const SAMPLES = 500;

const CHARACTERS = path.resolve(import.meta.dirname, '../../content/characters');
const read = new Map<string, { kind: string; scale: number }>();
function character(id: string) {
  let c = read.get(id);
  if (!c) {
    const y = YAML.parse(fs.readFileSync(path.join(CHARACTERS, `${id}.yaml`), 'utf8')) as { kind: string; scale?: number };
    read.set(id, (c = { kind: y.kind, scale: y.scale ?? 1 }));
  }
  return c;
}

export function expectCrowdHeights(detail: EventDetail, factions: Map<string, Faction>): void {
  const armies = detail.armies ?? [];
  if (!armies.length) return;
  const seed = [...detail.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 97;
  const made = dressedArmies(armies, factions, new THREE.Group(), seed, { banners: false });
  const worst = new Map<string, { ratio: number; off: number; t: number }>();
  for (let i = 0; i <= SAMPLES; i++) {
    const t = i / SAMPLES;
    made.update(t, 0);
    const named = detail.tracks.map((k) => ({ id: k.characterId, p: samplePose(k, t), ...character(k.characterId) }))
      .filter((n) => onTile(n.p) && STATURE[n.kind] !== undefined && !OUTSIZED.has(n.id));
    armies.forEach((a, k) => {
      const kind = factions.get(a.faction)!.kind;
      // lying down, going down or asleep is not standing, and eagles are on the wing
      if (STATURE[kind] === undefined || sampleArmy(a, t).down > 0 || a.keyframes[0]!.action === 'sleeping') return;
      for (const figure of made.figures(k)) {
        const shape = shapeOf(figure);
        if (!shape) continue;
        for (const n of named) {
          if (Math.hypot(shape.x - n.p.x, shape.z - n.p.z) > NEAR) continue;
          const ratio = shape.top / (FIGURE_HEIGHT * n.scale) / (STATURE[kind]! / STATURE[n.kind]!);
          const off = Math.abs(ratio - 1);
          const who = `${a.faction} (army ${k}) beside ${n.id}`;
          if (off > LEEWAY && off > (worst.get(who)?.off ?? 0)) worst.set(who, { ratio, off, t });
        }
      }
    });
  }
  const wrong = [...worst].map(([who, w]) => `${who}: ${w.ratio.toFixed(2)} of its people's height at t = ${w.t.toFixed(3)}`);
  expect(wrong, wrong.join('; ')).toEqual([]);
}
