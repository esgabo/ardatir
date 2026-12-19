// "Captured in Goblin-town" (#288), read as the site reads it: who is where at each passage (the
// scene's order, docs/ART.md "Lessons from the Unexpected Party"), the crack that does not close on
// anyone, the swords, the fires, and a flight that ends where the passage says. Pure samplers on the
// real staging.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { EventDetail } from '../src/data/types.ts';
import { sampleArmy } from '../src/scene/armies.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { GRADES, gradeFor, graded } from '../src/scene/grade.ts';
import { lightAt } from '../src/scene/lighting.ts';
import { rainAt, rainDrops, stormLit } from '../src/scene/storm.ts';
import { modelAt, onTile, samplePose } from '../src/timeline.ts';
import * as THREE from 'three';
import { FIGURE_HEIGHT } from '../src/scene/seats.ts';
import { dressedArmies, everyone, shapeOf } from './helpers/crowd.ts';
import { loadCharacter, posedBy } from './helpers/model.ts';
import { clipAt, everyClock, expectInFrame, expectNoCrowding, expectOnPhone, expectReadable } from './helpers/scene.ts';

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'captured-in-goblin-town') as EventDetail;

const track = (id: string) => scene.tracks.find((t) => t.characterId === id)!;
vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));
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
    const goes = (id: string) => when(id, passage('crack'), (p) => p.moving && inCave({ x: p.x, z: p.z }));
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

  it('flash: his staff flashes once, the light taking one bright instant as the cave is graded, and the flash is in the shot', () => {
    // the light as the stage shows it: graded for the place, which halves the sun underground
    const lit = (t: number) => { const l = graded(lightAt(scene.light, t), gradeFor('goblin-town')); return l.sunIntensity + l.hemiIntensity + l.fillIntensity; };
    const night = lit(0.2);
    const flash = SAMPLES.filter((t) => t >= passage('crack') && t <= passage('hall')).reduce((best, t) => (lit(t) > lit(best) ? t : best));
    expect(flash).toBeGreaterThanOrEqual(passage('flash'));
    expect(flash).toBeLessThan(passage('flash') + 0.03);
    expect(lit(flash)).toBeGreaterThan(2.5 * night);
    // it is a flash: a moment before and after, the night is back
    expect(lit(flash - 0.012)).toBeCloseTo(night, 1);
    expect(lit(flash + 0.04)).toBeCloseTo(night, 1);
    // and it is Gandalf's: in the cave with his staff up, the shot on him
    expect(inCave(at('gandalf', flash))).toBe(true);
    expect(at('gandalf', flash).action).toBe('fight');
    expectInFrame(scene, flash, ['gandalf']);
    expectOnPhone(scene, flash, ['gandalf']);
  });

  // The stroke is one `once` (#458): a loop on the recording's length would bring the staff down when it
  // liked. The flash is the light's own key, so the staff has to be at the bottom of its blow there.
  it('flash: the staff is brought down as the light flashes, on every clock the scene can have', async () => {
    const model = await loadCharacter('gandalf');
    const clip = model.clips.find((c) => c.name === 'fight')!;
    /** How far the staff hand is thrust out before him at `phase`: fractions of his height. */
    const reach = (phase: number) => Math.max(...posedBy(model, 'fight', phase).all.filter((v) => v.bone === 'handR').map((v) => v.p.z));
    const far = Math.max(...Array.from({ length: 40 }, (_, i) => reach(i / 40)));
    const flashes = scene.light!.filter((l) => l.preset === 'flash').map((l) => l.t);
    expect(flashes.length).toBe(1);
    for (const t of flashes) {
      for (const [name, seconds] of everyClock(scene)) {
        const drawn = clipAt(track('gandalf'), t, seconds, clip.duration)!;
        expect(drawn.w, name).toBe(1);
        expect(reach(drawn.phase), `${name}: struck at the flash`).toBeGreaterThan(far - 0.03);
        expect(reach(drawn.phase - 0.2), `${name}: still coming down just before`).toBeLessThan(far - 0.05);
      }
    }
  });

  it('flash: Gandalf fights in the cave, then slips down through the crack after them (ch. 6), before it shuts', () => {
    expect(inCave(at('gandalf', passage('flash') - 0.005))).toBe(true);
    expect(between(passage('crack'), passage('flash')).some((t) => at('gandalf', t).action === 'fight')).toBe(true);
    const shuts = first((t) => t > passage('crack') + 0.05 && kitAt(scene.kit, t).get('sink-crack')! < 0.99);
    const through = first((t) => t > passage('flash') && at('gandalf', t).x + at('gandalf', t).z < 0);
    expect(through).toBeLessThan(shuts);
    // he is the last through, and in the gallery, not on the other side of the mountain, when it shuts
    for (const id of PRISONERS) expect(when(id, passage('crack'), (p) => p.x + p.z < 0), id).toBeLessThan(through);
    expect(at('gandalf', shuts).x + at('gandalf', shuts).z).toBeLessThan(0);
    // and he stays on the tile the whole time: nothing is said of a way round the outside
    for (const t of between(passage('flash'), passage('gandalf'))) expect(onTile(at('gandalf', t)), `t = ${t}`).toBe(true);
    // he creeps round the hall, hidden, to where the Great Goblin sits
    expect(between(passage('hall'), passage('gandalf')).some((t) => at('gandalf', t).action === 'hide')).toBe(true);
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
    const sword = first((t) => modelAt(track('gandalf'), t)?.endsWith('gandalf-glamdring-blazing.glb') === true);
    expect(sword).toBeGreaterThanOrEqual(out - 0.02);
    expect(sword).toBeLessThan(passage('lost'));
    const falls = first((t) => at('great-goblin', t).action === 'lie');
    expect(falls).toBeGreaterThan(sword);
    expect(falls).toBeLessThan(passage('lost'));
    expect(at('great-goblin', 1).action).toBe('lie');
    expect(inCavern(at('gandalf', passage('gandalf') + 0.02))).toBe(true);
  });

  it('gandalf: the blade shines by itself (the variant has an emissive blade, the plain Glamdring has none)', () => {
    const materials = (file: string) => {
      const b = fs.readFileSync(path.join(root, 'assets', 'characters', 'gandalf', file));
      return (JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()).materials as { name: string; emissiveFactor?: number[] }[]);
    };
    const shine = (m: { emissiveFactor?: number[] }) => Math.max(0, ...(m.emissiveFactor ?? [0]));
    const blazing = materials('gandalf-glamdring-blazing.glb').filter((m) => shine(m) > 0);
    expect(blazing.map((m) => m.name)).toEqual(['blade_blaze']);
    expect(materials('gandalf-glamdring.glb').filter((m) => shine(m) > 0)).toEqual([]);
    // and it is the blazing one that is drawn at the blaze, and the usual model before it and after
    const shown = first((t) => modelAt(track('gandalf'), t)?.endsWith('-blazing.glb') === true);
    expect(modelAt(track('gandalf'), shown - 0.01)).toBeUndefined();
    expect(modelAt(track('gandalf'), passage('lost') - 0.01)).toBeUndefined();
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

  it('lost: Dori takes Bilbo up on his back, carries him into the tunnel, and he falls from it (ch. 6)', () => {
    // (while Dori stands and hoists him over, Bilbo is already seated but is not yet on his back)
    const rides = SAMPLES.filter((t) => t > passage('lost') && at('bilbo', t).action === 'sit' && at('bilbo', t).moving && at('dori', t).moving);
    expect(rides.length).toBeGreaterThan(30);
    for (const t of rides) {
      const bilbo = at('bilbo', t);
      expect(apart(bilbo, at('dori', t)), `Bilbo on Dori's back at ${t}`).toBeLessThan(0.25);
      expect(bilbo.y, `Bilbo is up at ${t}`).toBeGreaterThan(0.4);
      // on his back, not at his middle (inside him): behind him, against the way he is going
      const d = at('dori', t), ahead = at('dori', t + 0.002);
      expect(apart(bilbo, d), `Bilbo is not inside Dori at ${t}`).toBeGreaterThan(0.12);
      expect((bilbo.x - d.x) * (ahead.x - d.x) + (bilbo.z - d.z) * (ahead.z - d.z), `Bilbo is behind Dori at ${t}`).toBeLessThan(0);
    }
    // up in the hall, set down in the tunnel, and Dori has said so first
    expect(at('bilbo', rides[0]).x).toBeLessThan(-1.5);
    expect(apart(at('bilbo', rides[0] - 0.012), at('dori', rides[0] - 0.012)), 'hoisted over from beside him').toBeGreaterThan(0.5);
    expect(at('bilbo', rides.at(-1)!).x).toBeGreaterThan(1);
    expect(first((t) => /hold tight/.test(at('dori', t).thought?.en ?? ''))).toBeLessThan(rides[0]);
    // he is carried by no one before or after: he stands to be lifted, and lies where he fell, apart from Dori
    expect(between(passage('lost'), rides[0]).every((t) => at('bilbo', t).y < 0.5)).toBe(true);
    expect(at('bilbo', 1).y).toBeLessThan(0.05);
    expect(apart(at('bilbo', 1), at('dori', rides.at(-1)! + 0.03))).toBeGreaterThan(0.6);
  });

  it('flash: Gandalf stops fighting as the goblins leave the cave', () => {
    const army = scene.armies![0];
    // the goblins are in the cave from their fight (0.25) until they have gone down into the gallery after the prisoners
    const gone = first((t) => t > 0.3 && sampleArmy(army, t).x + sampleArmy(army, t).z < 0);
    expect(gone).toBeLessThan(passage('hall'));
    const fights = between(passage('crack'), passage('hall')).filter((t) => at('gandalf', t).action === 'fight');
    expect(fights.length).toBeGreaterThan(0);
    for (const t of fights) expect(t, `Gandalf fights at ${t}`).toBeLessThanOrEqual(gone);
  });

  it('lost: the goblins come after the company, never ahead of it and never in it', () => {
    const army = scene.armies![0];
    // how far along the way out a point is: the line through the tunnel's mouth (back into the cavern too), then the tunnel
    const ROUTE = [TUNNEL_MOUTH, { x: 2.5, z: -4.15 }, { x: 5.5, z: -4.5 }, { x: 6.0, z: -4.8 }];
    const along = (p: { x: number; z: number }) => {
      let best = { off: Infinity, s: 0 }, from = 0;
      ROUTE.slice(1).forEach((b, i) => {
        const a = ROUTE[i], len = apart(a, b);
        const u = Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / (len * len));
        const lo = i === 0 ? u : Math.max(0, u);
        const off = apart(p, { x: a.x + (b.x - a.x) * lo, z: a.z + (b.z - a.z) * lo });
        if (off < best.off) best = { off, s: from + lo * len };
        from += len;
      });
      return best.s;
    };
    // a medium army of foot is some 2.4 wide and 0.9 deep: its centre is never nearer a figure than this
    const WIDTH = 1.2;
    const goes = first((t) => t > passage('lost') && sampleArmy(army, t).moving);
    expect(goes).toBeGreaterThan(passage('lost') + 0.05);
    // they set off only when nobody is left in the cavern
    for (const id of PRISONERS) expect(onTile(at(id, goes)) ? at(id, goes).x : 99, `${id} has left the cavern`).toBeGreaterThan(-1.7);
    for (const t of between(passage('lost'), 1)) {
      const c = sampleArmy(army, t);
      for (const id of PRISONERS) {
        const p = at(id, t);
        if (!onTile(p)) continue;
        expect(apart(c, p), `${id} and the goblins at ${t}`).toBeGreaterThan(WIDTH);
        if (t >= goes) expect(along(p), `${id} is ahead of the goblins at ${t}`).toBeGreaterThan(along(c) + 1);
      }
    }
    // and they are on the move for some time, not a step: they run the length of the cavern and into the tunnel
    expect(sampleArmy(army, 1).x).toBeGreaterThan(TUNNEL_MOUTH.x);
  });

  it('crack: the goblins go down behind the last prisoner as an escort, and are in the cavern before the hall is shown', () => {
    const army = scene.armies![0];
    const atPlug = (is: (t: number) => { x: number; z: number }) => first((t) => t > passage('crack') + 0.02 && apart(is(t), PLUG) < 0.15);
    const bilbo = atPlug((t) => at('bilbo', t));
    const goblins = atPlug((t) => sampleArmy(army, t));
    expect(goblins).toBeGreaterThan(bilbo);
    expect(goblins - bilbo, 'the goblins follow on Bilbo’s heels').toBeLessThan(0.04);
    expect(inCavern(sampleArmy(army, passage('hall')))).toBe(true);
  });

  it('no goblin stands in anybody, asleep or on their feet (review of PR 483)', () => {
    const factions = new Map(built.index.factions.map((f) => [f.id, f]));
    const seed = [...scene.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 97;
    const made = dressedArmies(scene.armies!, factions, new THREE.Group(), seed, { banners: false });
    const scale = (id: string) => built.index.characters.find((c) => c.id === id)!.scale ?? 1;
    const worst = new Map<string, string>();
    for (const t of between(0, 1).filter((_, i) => i % 4 === 0)) {
      made.update(t, 0);
      const goblins = everyone(made, scene.armies!.length).flatMap((f) => shapeOf(f) ?? []);
      for (const id of [...PRISONERS, 'gandalf', 'great-goblin']) {
        const p = at(id, t);
        if (!onTile(p)) continue;
        // somebody lying down takes a strip of floor as long as they are, along the line to what they look at
        const look = track(id).keyframes.filter((k) => k.t <= t && k.look).at(-1)?.look;
        const half = (p.action === 'sleep' || p.action === 'lie') && look ? (FIGURE_HEIGHT * scale(id)) / 2 - 0.15 : 0;
        const len = half ? Math.hypot(look!.x - p.x, look!.z - p.z) : 1;
        const [ux, uz] = half ? [(look!.x - p.x) / len, (look!.z - p.z) / len] : [0, 0];
        for (const g of goblins) {
          const u = Math.max(-half, Math.min(half, (g.x - p.x) * ux + (g.z - p.z) * uz));
          const d = Math.hypot(g.x - p.x - ux * u, g.z - p.z - uz * u);
          if (d < 0.35 && !worst.has(id)) worst.set(id, `a goblin in ${id}: ${d.toFixed(2)} at ${t}`);
        }
      }
    }
    expect([...worst.values()]).toEqual([]);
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

  // the batch 2 review (#310): the camera ran on to the tunnel's mouth while Dori still waited for Bilbo, so
  // his "Up on my back" thought, and Bilbo on a phone, were out of the shot
  it('Dori and Bilbo are in the shot, on a monitor and a phone, from the flight until Dori sets off with him', () => {
    for (const t of between(passage('lost'), 0.98)) {
      expectInFrame(scene, t, ['dori', 'bilbo']);
      expectOnPhone(scene, t, ['dori', 'bilbo']);
    }
  });

  it('at the end Bilbo is in the shot, lying where he fell', () => {
    expectInFrame(scene, 1, ['bilbo']);
    expectOnPhone(scene, 1, ['bilbo']);
  });
});

describe('the storm on the pass', () => {
  const storm = () => scene.storm!;
  const PALE = 0.35 / Math.PI;
  const lin = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  const lum = (c: string) => { const n = parseInt(c.slice(1), 16); return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); };
  /** Pale stone as the stage lights it at t, on a clock of this length. */
  const stone = (t: number, seconds: number, calm: boolean) => {
    const l = stormLit(graded(lightAt(scene.light, t, calm), GRADES.cave), scene.storm, t, (u) => u * seconds, calm);
    return PALE * (l.hemiIntensity * lum(l.sky) + l.fillIntensity * lum(l.fill) + l.sunIntensity * lum(l.sun));
  };
  const night = (seconds: number) => stone(0.01, seconds, false);

  it('pours while the company comes to the cave and shelters, and is gone once the view goes underground', () => {
    for (const t of between(0, passage('flash'))) expect(rainAt(storm(), t), `${t}`).toBeGreaterThan(0.99);
    for (const t of between(passage('hall'), 1)) expect(rainAt(storm(), t), `${t}`).toBe(0);
  });

  it('falls on the way in and on the mountain, never on the cave floor or down in the tunnels', () => {
    const drops = rainDrops(storm(), 900);
    const near = (p: { x: number; z: number }, r: number) => drops.filter((d) => apart(d, p) < r).length;
    expect(near({ x: 6.3, z: 6.3 }, 1.2)).toBeGreaterThan(10); // the lip the company comes in over
    for (const id of PRISONERS) expect(near(at(id, passage('crack') - 0.02), 0.5), `${id} sleeps dry`).toBe(0);
    for (const d of drops) {
      expect(inCavern(d), `no rain in the cavern (${d.x.toFixed(1)}, ${d.z.toFixed(1)})`).toBe(false);
      expect(apart(d, PLUG), 'nor in the gap').toBeGreaterThan(1);
    }
  });

  it('lightning strikes while the shot is out on the pass, the first as they come in', () => {
    const strikes = storm().lightning!;
    expect(strikes.length).toBeGreaterThanOrEqual(3);
    expect(strikes[0]).toBeLessThan(passage('crack') / 2);
    for (const t of strikes) expect(t).toBeLessThan(passage('flash'));
  });

  it('on every clock no second holds more than one flash, the staff and the lightning together', () => {
    for (const [name, seconds] of everyClock(scene)) {
      const flashes: number[] = [];
      let lit = false;
      for (let s = 0; s <= seconds; s += 0.02) {
        const now = stone(s / seconds, seconds, false) - night(seconds) > 0.02 && s / seconds < passage('hall');
        if (now && !lit) flashes.push(s);
        lit = now;
      }
      expect(flashes.length, `${name}: the strikes and the staff are seen`).toBe(storm().lightning!.length + 1);
      for (let i = 1; i < flashes.length; i++) expect(flashes[i] - flashes[i - 1], `${name}: at ${flashes[i].toFixed(1)} s`).toBeGreaterThan(1);
    }
  });

  it('under reduced motion nothing flashes by as much as a general flash', () => {
    for (const t of between(0, passage('hall') - 0.02)) expect(stone(t, scene.durationSeconds, true) - night(scene.durationSeconds), `${t}`).toBeLessThan(0.1);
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
