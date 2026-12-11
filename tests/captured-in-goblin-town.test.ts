// "Captured in Goblin-town" (#288), read as the site reads it: who is where at each passage (the
// scene's order, docs/ART.md "Lessons from the Unexpected Party"), the crack that does not close on
// anyone, the swords, the fires, and a flight that ends where the passage says. Pure samplers on the
// real staging.

import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { EventDetail } from '../src/data/types.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { modelAt, onTile, samplePose } from '../src/timeline.ts';
import { expectInFrame, expectNoCrowding, expectOnPhone, expectReadable } from './helpers/scene.ts';

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'captured-in-goblin-town') as EventDetail;

const track = (id: string) => scene.tracks.find((t) => t.characterId === id)!;
const at = (id: string, t: number) => samplePose(track(id), t);
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const endOf = (id: string) => scene.narration[scene.narration.findIndex((n) => n.id === id) + 1]?.t ?? 1;

const SAMPLES = Array.from({ length: 4001 }, (_, i) => i / 4000);
const between = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t <= to);
const first = (is: (t: number) => boolean) => SAMPLES.find(is) ?? NaN;
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

const DWARVES = ['thorin', 'balin', 'dwalin', 'fili', 'kili', 'dori', 'nori', 'ori', 'oin', 'gloin', 'bifur', 'bofur', 'bombur'];
const PRISONERS = [...DWARVES, 'bilbo'];

// The kit's places (scripts/models/blender/goblin_town.py): the gap in the cave's back wall, where
// the plug `sink-crack` stands, the way the north tunnel meets the cavern, and the Great Goblin's seat.
const PLUG = { x: 1.0, z: 0.7 };
const TUNNEL_MOUTH = { x: -0.2, z: -3.9 };
const SEAT = { x: -6.1, z: -6.1 };
const inCave = (p: { x: number; z: number }) => p.x + p.z > 3 && p.x > 1.5;
const inCavern = (p: { x: number; z: number }) => p.x < -1.6 && p.z < -1.0;

/** The first moment from `from` that `is` holds for `id`. */
const when = (id: string, from: number, is: (p: ReturnType<typeof at>) => boolean) => first((t) => t >= from && is(at(id, t)));

describe('the order of the scene', () => {
  it('storm: the company and the ponies file in at the mouth and lie down in the cave, Gandalf watching', () => {
    const t = passage('crack') - 0.02;
    for (const id of DWARVES) {
      expect(inCave(at(id, t)), `${id} is in the cave`).toBe(true);
      expect(at(id, t).action, `${id} sleeps`).toBe('sleep');
    }
    expect(at('bilbo', t).action).toBe('sleep');
    expect(inCave(at('gandalf', t))).toBe(true);
    expect(at('gandalf', t).action).not.toBe('sleep');
    expect(scene.beasts).toHaveLength(3);
    // they come in from the corner: nobody is on the tile at the very start
    for (const id of [...PRISONERS, 'gandalf']) expect(onTile(at(id, 0)), `${id} at the start`).toBe(false);
  });

  it('crack: the plug is out when the goblins come, and Bilbo wakes before the others', () => {
    const open = kitAt(scene.kit, passage('crack') + 0.005).get('sink-crack')!;
    expect(open).toBeGreaterThan(0.9);
    expect(kitAt(scene.kit, passage('crack') - 0.02).get('sink-crack')).toBe(0);
    const woke = (id: string) => when(id, 0.19, (p) => p.action !== 'sleep');
    for (const id of DWARVES) expect(woke('bilbo'), id).toBeLessThan(woke(id));
    expect(woke('bilbo')).toBeLessThan(passage('crack') + 0.02);
  });

  it('crack: the ponies are dragged off first, then the dwarves, and Bilbo is the last one taken', () => {
    const goes = (id: string) => when(id, passage('crack'), (p) => p.moving && !inCave({ x: p.x, z: p.z }) === false);
    const ponies = scene.beasts!.map((b) => first((t) => t > passage('crack') && samplePose({ characterId: b.id, keyframes: b.keyframes }, t).moving));
    for (const p of ponies) for (const id of DWARVES) expect(p, id).toBeLessThan(goes(id));
    for (const id of DWARVES) expect(goes(id), id).toBeLessThan(goes('bilbo'));
  });

  it('crack: the crack shuts only once the last of them is through, and not on anyone', () => {
    const shuts = first((t) => t > passage('crack') + 0.05 && kitAt(scene.kit, t).get('sink-crack')! < 0.5);
    expect(shuts).toBeGreaterThanOrEqual(passage('flash') - 0.02);
    // while the plug is at all in the way, nobody is within a figure's width of it
    for (const t of between(passage('crack'), 1)) {
      if (kitAt(scene.kit, t).get('sink-crack')! > 0.99) continue;
      for (const id of [...PRISONERS, 'gandalf']) {
        const p = at(id, t);
        if (onTile(p)) expect(apart(p, PLUG), `${id} at ${t}`).toBeGreaterThan(0.7);
      }
    }
    // everyone is through it, down in the gallery, by the time it shuts
    for (const id of PRISONERS) expect(at(id, shuts).x + at(id, shuts).z, id).toBeLessThan(0);
  });

  it('flash: Gandalf is left in the cave, fights, and is then gone round the outside', () => {
    expect(inCave(at('gandalf', passage('flash') - 0.005))).toBe(true);
    expect(between(passage('crack'), passage('flash')).some((t) => at('gandalf', t).action === 'fight')).toBe(true);
    expect(onTile(at('gandalf', passage('hall') - 0.04))).toBe(false);
  });

  it('hall: the dwarves are brought down into the cavern, where the Great Goblin sits on his stone', () => {
    const t = passage('hall') + 0.02;
    for (const id of PRISONERS) expect(inCavern(at(id, t)), id).toBe(true);
    const gg = at('great-goblin', passage('hall'));
    expect(gg.action).toBe('sit');
    expect(apart(gg, SEAT)).toBeLessThan(0.05);
  });

  it('hall: Thorin shows Orcrist, and only then does the Great Goblin rage (lesson 3)', () => {
    const shown = first((t) => modelAt(track('thorin'), t)?.endsWith('thorin-orcrist.glb') === true);
    const thought = first((t) => /slain goblins/.test(at('great-goblin', t).thought?.en ?? ''));
    expect(shown).toBeGreaterThanOrEqual(passage('hall'));
    expect(thought).toBeGreaterThan(shown);
    expect(at('great-goblin', thought + 0.003).action).toBe('talk');
    expect(first((t) => t > shown && at('great-goblin', t).action === 'fight')).toBeGreaterThan(thought);
    expect(first((t) => /sword/.test(at('thorin', t).thought?.en ?? ''))).toBeGreaterThan(thought);
  });

  it('gandalf: every fire goes out, Glamdring blazes, and the Great Goblin falls dead', () => {
    const out = first((t) => kitAt(scene.kit, t).get('burn-fire-a')! < 0.5);
    expect(out).toBeGreaterThanOrEqual(passage('gandalf') - 0.02);
    expect(out).toBeLessThan(passage('gandalf') + 0.02);
    for (const fire of ['burn-fire-a', 'burn-fire-b', 'burn-fire-c']) {
      expect(kitAt(scene.kit, 0.3).get(fire), `${fire} burns`).toBe(1);
      expect(kitAt(scene.kit, 0.75).get(fire), `${fire} is out`).toBe(0);
    }
    const sword = first((t) => modelAt(track('gandalf'), t)?.endsWith('gandalf-glamdring.glb') === true);
    expect(sword).toBeGreaterThanOrEqual(out - 0.02);
    expect(sword).toBeLessThan(passage('lost'));
    const falls = first((t) => at('great-goblin', t).action === 'lie');
    expect(falls).toBeGreaterThan(sword);
    expect(falls).toBeLessThan(passage('lost'));
    expect(at('great-goblin', 1).action).toBe('lie');
    // Gandalf has come in by the north tunnel, from the east, as the way round the outside leads
    const came = when('gandalf', passage('hall'), (p) => onTile(p));
    expect(at('gandalf', came).x).toBeGreaterThan(5);
    expect(inCavern(at('gandalf', passage('gandalf') + 0.02))).toBe(true);
  });

  it('lost: the dwarves run back up the north tunnel behind Gandalf, goblins behind them, and Bilbo is left lying', () => {
    const end = at('bilbo', 1);
    expect(end.action).toBe('lie');
    expect(onTile(end)).toBe(true);
    for (const id of DWARVES) {
      const out = first((t) => t > passage('lost') && !onTile(at(id, t)));
      expect(out, `${id} leaves the tile`).toBeLessThanOrEqual(1);
      expect(at(id, 1).x, id).toBeGreaterThan(7);
    }
    // Bilbo lies in the tunnel, the others past him, and what is behind has not caught him up
    expect(end.x).toBeGreaterThan(TUNNEL_MOUTH.x);
    const goblins = scene.armies![0].keyframes.at(-1)!;
    expect(apart(goblins, end)).toBeGreaterThan(1);
    expect(goblins.x).toBeLessThan(end.x);
    // Bilbo falls after Dori's thought about carrying him
    const carries = first((t) => /hold tight/.test(at('dori', t).thought?.en ?? ''));
    const hurt = first((t) => /my head/i.test(at('bilbo', t).thought?.en ?? ''));
    expect(hurt).toBeGreaterThan(carries);
    expect(carries).toBeGreaterThanOrEqual(passage('lost') - 0.02);
    // nobody ran before Gandalf said run (lesson 3)
    const said = first((t) => /Run, all of you/.test(at('gandalf', t).thought?.en ?? ''));
    for (const id of DWARVES) expect(first((t) => t >= passage('gandalf') && at(id, t).action === 'run'), id).toBeGreaterThan(said);
  });

  it('the goblins pour from the crack into the cave, withdraw down it, and stand guard in the cavern', () => {
    const army = scene.armies![0];
    expect(army.faction).toBe('goblins-of-the-misty-mountains');
    const near = (t: number) => {
      const k = army.keyframes;
      const i = k.findIndex((f) => f.t > t);
      return i <= 0 ? k[Math.max(i, 0)] ?? k.at(-1)! : { x: k[i - 1].x + ((k[i].x - k[i - 1].x) * (t - k[i - 1].t)) / (k[i].t - k[i - 1].t), z: k[i - 1].z + ((k[i].z - k[i - 1].z) * (t - k[i - 1].t)) / (k[i].t - k[i - 1].t) };
    };
    expect(near(passage('crack') - 0.03).x + near(passage('crack') - 0.03).z).toBeLessThan(-2);
    expect(inCave(near(passage('crack') + 0.08))).toBe(true);
    expect(inCavern(near(passage('hall') + 0.02))).toBe(true);
  });
});

describe('what is seen', () => {
  // Who each passage names, at the moment it starts (and for the storm, once they are in).
  const NAMED: Record<string, { t: number; ids: string[] }> = {
    storm: { t: 0.19, ids: [...PRISONERS, 'gandalf'] },
    crack: { t: passage('crack'), ids: ['bilbo', 'thorin', 'gandalf'] },
    flash: { t: passage('flash') - 0.03, ids: ['gandalf'] },
    hall: { t: passage('hall') + 0.01, ids: ['thorin', 'great-goblin', 'bilbo'] },
    gandalf: { t: passage('gandalf') + 0.03, ids: ['gandalf', 'great-goblin'] },
    lost: { t: passage('lost') + 0.02, ids: ['dori', 'bilbo', 'gandalf'] },
  };

  it.each(Object.keys(NAMED))('%s: whoever it names is in the shot, and whole on a phone', (id) => {
    const { t, ids } = NAMED[id];
    expectInFrame(scene, t, ids);
    expectOnPhone(scene, t, ids);
  });

  it('at the end Bilbo is in the shot, lying where he fell', () => {
    expectInFrame(scene, 1, ['bilbo']);
    expectOnPhone(scene, 1, ['bilbo']);
  });
});

describe('read muted, and nobody in anybody', () => {
  it('every passage can be read on the staging duration', () => expectReadable(scene));
  it('has nobody standing in anybody', () => expectNoCrowding(scene));
  it('names the characters the event lists, and each is staged', () => {
    for (const id of ['bilbo', 'gandalf', 'great-goblin', ...DWARVES]) expect(track(id), id).toBeDefined();
    expect(endOf('lost')).toBe(1);
  });
});
