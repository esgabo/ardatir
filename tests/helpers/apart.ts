// Does anybody in one crowd stand inside somebody in another (#479)? A band is spaced only within
// itself, so two that halt side by side can overlap, and nothing else compares them.

import * as THREE from 'three';
import { expect } from 'vitest';
import type { EventDetail, Faction } from '../../src/data/types.ts';
import { sampleArmy } from '../../src/scene/armies.ts';
import { dressedArmies, shapeOf } from './crowd.ts';

/** Nearer than this share of their two half-widths, two figures are in each other, not shoulder to shoulder. */
export const TOUCH = 0.75;
/**
 * A melee's reach (#502), as the same share: two foes whose centres are no further apart than this
 * fight hand to hand. About a unit for a goblin and a dwarf or a man, their weapons' length; it
 * stands beside `TOUCH`, not instead of it, so a melee is close and nobody is inside anybody.
 */
export const REACH = 1.7;

/** How many of `mine` have one of `theirs` at arm's reach. */
export function atArmsReach(mine: readonly { x: number; z: number; radius: number }[], theirs: readonly { x: number; z: number; radius: number }[]): number {
  return mine.filter((p) => theirs.some((q) => Math.hypot(p.x - q.x, p.z - q.z) <= REACH * (p.radius + q.radius))).length;
}
/** Seconds of the muted scene: a brush as two walk past each other is over sooner. */
const BRUSH = 0.5;

/**
 * Every figure of every army against every figure of the others, as drawn, all through the scene,
 * on the move or standing. Left out: whoever lies, falls or is asleep at a table (their middle is
 * not where their feet are), and eagles on the wing, who are over the others' heads.
 */
export function expectCrowdsApart(detail: EventDetail, factions: Map<string, Faction>): void {
  const armies = detail.armies ?? [];
  if (armies.length < 2) return;
  const seed = [...detail.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 97;
  const made = dressedArmies(armies, factions, new THREE.Group(), seed, { banners: !!detail.sides?.length, seconds: detail.durationSeconds });
  const steps = Math.ceil(detail.durationSeconds * 5);
  const since = new Map<string, number>();
  const worst = new Map<string, { seconds: number; from: number; apart: number; x: number; z: number }>();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    made.update(t, 0);
    const crowds = armies.map((a, k) => {
      const p = sampleArmy(a, t);
      if (p.down > 0 || p.action === 'sleeping' || factions.get(a.faction)!.kind === 'eagle') return [];
      return made.figures(k).map(shapeOf);
    });
    const now = new Set<string>();
    for (let a = 0; a < crowds.length; a++) for (let b = a + 1; b < crowds.length; b++) {
      crowds[a]!.forEach((p, m) => crowds[b]!.forEach((q, n) => {
        if (!p || !q) return;
        const apart = Math.hypot(p.x - q.x, p.z - q.z);
        if (apart >= TOUCH * (p.radius + q.radius)) return;
        const who = `${armies[a]!.faction} ${a}.${m} and ${armies[b]!.faction} ${b}.${n}`;
        now.add(who);
        if (!since.has(who)) since.set(who, t);
        const from = since.get(who)!, seconds = (t - from) * detail.durationSeconds;
        if (seconds > BRUSH && seconds > (worst.get(who)?.seconds ?? 0)) worst.set(who, { seconds, from, apart, x: p.x, z: p.z });
      }));
    }
    for (const who of since.keys()) if (!now.has(who)) since.delete(who);
  }
  const wrong = [...worst].map(([who, w]) =>
    `${who}: ${w.apart.toFixed(2)} apart near (${w.x.toFixed(2)}, ${w.z.toFixed(2)}) for ${w.seconds.toFixed(1)} s from t = ${w.from.toFixed(3)}`);
  expect(wrong, wrong.join('; ')).toEqual([]);
}
