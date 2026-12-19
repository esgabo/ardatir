// A fire is heard only where one burns (#486). A place's sound is decided once for the place
// (src/sound/scape.ts), and a place with a fire in it crackles whatever its kit shows; where a
// kit's fire is out (the trolls' camp a year on) the staging names a scape without it. Read from
// every staged event and the nodes of the kit it stands on, so a later cold kit is caught too.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { KIT_PART, type EventDetail } from '../src/data/types.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { lightAt } from '../src/scene/lighting.ts';
import { heard, scapeAt, SCAPES } from '../src/sound/scape.ts';

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const dioramas = built.details.filter((d) => d.stage === 'diorama');
const event = (id: string) => built.details.find((d) => d.id === id)!;
const SAMPLES = Array.from({ length: 201 }, (_, i) => i / 200);

/** A fire marker of a kit (`fx-fire*`), with the `burn-` and `sink-` parts it hangs under. */
interface Mark { name: string; burn: string[]; sink: string[] }

/** The markers a set lights its fire from (scene/sets.ts), read from the packed kit. */
function marks(set: string): Mark[] {
  const glb = fs.readFileSync(path.join(root, 'assets', set.replace(/^data\/models\//, '')));
  const { nodes } = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()) as { nodes: { name?: string; children?: number[] }[] };
  const parent = new Map(nodes.flatMap((n, i) => (n.children ?? []).map((c) => [c, i] as const)));
  return nodes.flatMap((n, i) => {
    const name = n.name ?? '';
    if (!name.startsWith('fx-fire') || /^fx-fire(flies|-reach)/.test(name)) return [];
    const mark: Mark = { name, burn: [], sink: [] };
    for (let p = parent.get(i); p !== undefined; p = parent.get(p)) {
      const kind = KIT_PART.exec(nodes[p]!.name ?? '')?.[1];
      if (kind === 'burn' || kind === 'sink') mark[kind].push(nodes[p]!.name!);
    }
    return [mark];
  });
}

/** Is a fire alight on the event's set at t: its hearth, or a part that has caught. */
function alight(detail: EventDetail, fires: readonly Mark[], t: number): boolean {
  const state = kitAt(detail.kit, t);
  return fires.some((f) => {
    if (f.sink.some((part) => (state.get(part) ?? 0) >= 1)) return false;
    return f.burn.length ? f.burn.some((part) => (state.get(part) ?? 0) > 0) : f.name === 'fx-fire' && !f.sink.length;
  });
}

const crackle = (detail: EventDetail, t: number) => heard(scapeAt(detail.place, detail.scape, t), lightAt(detail.light, t)).fire;

describe('a fire is heard only where one burns', () => {
  it('has staged events to look at', () => expect(dioramas.length).toBeGreaterThan(20));

  it.each(dioramas.map((d) => [d.id, d] as const))('%s', (_, detail) => {
    const fires = detail.set ? marks(detail.set) : [];
    const cold = SAMPLES.filter((t) => crackle(detail, t) > 0 && !alight(detail, fires, t));
    expect(cold, 'moments that crackle with no fire alight').toEqual([]);
  });

  it('keeps the trolls’ fire crackling on the night they are caught', () => {
    const mutton = event('roast-mutton');
    for (const t of SAMPLES) expect(crackle(mutton, t), `t ${t}`).toBeGreaterThan(0);
  });

  it('takes nothing but the fire from the cold camp', () => {
    const gold = event('the-troll-gold');
    expect({ ...scapeAt(gold.place, gold.scape, 0.5), fire: SCAPES.camp!.fire }).toEqual(SCAPES.camp);
  });
});
