// Roast Mutton (#284, goal #242): the scene in the order The Hobbit ch. 2 gives it. Who is where at
// each passage, who goes in which sack and when, and that everything a passage names is on screen.

import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { Track } from '../src/data/types.ts';
import { LIE_SECONDS } from '../src/scene/sleep.ts';
import { framingAt } from '../src/scene/framing.ts';
import { headingAt, modelAt, onTile, samplePose } from '../src/timeline.ts';
import { loadCharacter, vertices } from './helpers/model.ts';
import { expectInFrame, expectOnPhone, expectSeated } from './helpers/scene.ts';

const built = buildContent(path.resolve(import.meta.dirname, '../content'));
const detail = built.details.find((d) => d.id === 'roast-mutton')!;

const track = (id: string): Track => detail.tracks.find((k) => k.characterId === id)!;
const pose = (id: string, t: number) => samplePose(track(id), t);
const passage = (id: string) => detail.narration.find((n) => n.id === id)!.t;
const SAMPLES = Array.from({ length: 1001 }, (_, i) => i / 1000);
const FIRE = { x: 0.2, z: 0.5 };
const THORN = { x: -3.05, z: -0.25 };
const near = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
/** The first moment `test` holds. */
const first = (test: (t: number) => boolean) => SAMPLES.find(test);

const TROLLS = ['william', 'bert', 'tom'];
/** The dwarves in the order the book has them sacked; a group goes in together. */
const CAUGHT = [['balin'], ['dwalin'], ['fili', 'kili'], ['dori', 'nori', 'ori'], ['oin', 'gloin', 'bifur', 'bofur', 'bombur'], ['thorin']];
const DWARVES = CAUGHT.flat();
/** Kíli, Nori and Bofur wear the same hood colour as another, and share that sack. */
const SACK: Record<string, string> = { kili: 'fili', nori: 'dori', bofur: 'bifur' };

const sacked = (id: string, t: number) => modelAt(track(id), t)?.endsWith('-sack.glb') === true;
const caughtAt = (id: string) => first((t) => sacked(id, t))!;
const freedAt = (id: string) => first((t) => t > caughtAt(id) && !sacked(id, t))!;
const stoneAt = (id: string) => first((t) => modelAt(track(id), t)?.endsWith('-stone.glb') === true)!;

/** Is `who` turned toward `at` at t (within 30°)? */
const faces = (who: string, at: { x: number; z: number }, t: number) => {
  const p = pose(who, t);
  const off = headingAt(track(who), t, detail.durationSeconds) - Math.atan2(at.x - p.x, at.z - p.z);
  return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < Math.PI / 6;
};
/** The trolls close enough to pop a sack over `id` at t, turned to it and at work. */
const catchers = (id: string, t: number) => TROLLS.filter((tr) =>
  near(pose(tr, t), pose(id, t)) <= 1.3 && pose(tr, t).action === 'fight' && faces(tr, pose(id, t), t));

const company = (t: number, ids: readonly string[]) => {
  expectInFrame(detail, t, ids);
  expectOnPhone(detail, t, ids);
};

describe('roast mutton', () => {
  it('is a staged scene of the Quest with the five passages in order', () => {
    expect(detail.status).toBe('staged');
    expect(detail.narration.map((n) => n.id)).toEqual(['fire', 'trolls', 'caught', 'voices', 'dawn']);
  });

  describe('fire: the company halts at the road, and Bilbo is sent up alone', () => {
    it('begins with all fourteen on the road, and no wizard', () => {
      for (const id of [...DWARVES, 'bilbo']) {
        const p = pose(id, 0);
        expect(onTile(p), id).toBe(true);
        expect(p.z, `${id} is on the road`).toBeGreaterThan(3.6);
        expect(p.x, `${id} comes from the west`).toBeLessThan(-1);
      }
      expect(onTile(pose('gandalf', 0))).toBe(false);
      company(0, [...DWARVES, 'bilbo']);
    });

    it('sends Bilbo up while the dwarves wait', () => {
      const t = passage('trolls') - 0.01;
      expect(pose('bilbo', t).z).toBeLessThan(3);
      for (const id of DWARVES) expect(pose(id, t).z, id).toBeGreaterThan(3.6);
    });
  });

  describe('trolls: three at the fire, and a pocket picked', () => {
    it('seats the trolls round the fire', () => {
      expectSeated(detail, ['william'], 0, passage('caught') - 0.03, { body: 'troll', height: 0.32 });
      expectSeated(detail, ['bert', 'tom'], 0, passage('caught') - 0.03, { body: 'troll', height: 0.31 });
      for (const id of TROLLS) expect(pose(id, passage('trolls')).action, id).toBe('sit');
      company(passage('trolls'), [...TROLLS, 'bilbo']);
    });

    it('brings Bilbo to William’s purse before he is caught', () => {
      const t = passage('caught') - 0.025;
      expect(near(pose('bilbo', t), pose('william', t))).toBeLessThan(1.4);
      expect(pose('william', t).action, 'not yet caught').toBe('sit');
      company(t, ['bilbo', 'william']);
    });
  });

  describe('caught: Bilbo is held up, drops into the thorns, and the dwarves go into sacks', () => {
    const held = () => first((t) => pose('bilbo', t).y > 0.9)!;

    it('lifts him off the ground', () => {
      expect(held()).toBeGreaterThan(passage('caught'));
      expect(held()).toBeLessThan(passage('caught') + 0.05);
      company(held() + 0.01, ['bilbo', ...TROLLS]);
    });

    it('hides him by the thorn bush until dawn', () => {
      for (const t of [0.58, 0.7, passage('dawn')]) {
        expect(near(pose('bilbo', t), THORN), `at ${t}`).toBeLessThan(0.9);
        expect(pose('bilbo', t).action, `at ${t}`).toBe('hide');
      }
    });

    it('sacks them in the book’s order, all before the voice', () => {
      const times = CAUGHT.map((group) => group.map(caughtAt));
      for (const group of times) for (const t of group) {
        expect(t).toBeGreaterThan(held());
        expect(t).toBeLessThan(passage('voices'));
      }
      for (let i = 1; i < times.length; i++) {
        expect(Math.min(...times[i]), CAUGHT[i].join()).toBeGreaterThan(Math.max(...times[i - 1]));
      }
    });

    it.each(DWARVES)('%s goes into a sack in a hood of the right colour, and topples', (id) => {
      const t = caughtAt(id);
      const of = SACK[id] ?? id;
      expect(modelAt(track(id), t)).toMatch(new RegExp(`characters/${of}/${of}-sack\\.glb$`));
      expect(onTile(pose(id, t))).toBe(true);
      expect(pose(id, t + 0.015).action).toBe('sleep');
      company(t, [id]);
    });

    it('has Thorin fight with a branch by the fire first', () => {
      const t = caughtAt('thorin') - 0.012;
      expect(pose('thorin', t).action).toBe('fight');
      expect(modelAt(track('thorin'), t) ?? track('thorin').model).toMatch(/characters\/thorin\/thorin-branch\.glb$/);
      expect(near(pose('thorin', t), FIRE)).toBeLessThan(1.7);
      company(t, ['thorin']);
    });

    it.each(DWARVES)('%s is sacked by a troll within reach, turned to them and at work', (id) => {
      const t = caughtAt(id);
      const by = catchers(id, t);
      expect(by, `a catcher for ${id} at ${t}`).not.toEqual([]);
      company(t, [id, by[0]]);
    });

    it('shows Thorin’s fight close enough to read on a phone, Bilbo by the thorns with it', () => {
      const t = caughtAt('thorin') - 0.012;
      const by = catchers('thorin', caughtAt('thorin'));
      expect(framingAt(detail.camera, t)!.portrait).toBeLessThanOrEqual(4);
      company(t, ['thorin', 'bilbo', ...by]);
    });
  });

  describe('voices: a voice from the dark sets them quarrelling', () => {
    const t = () => passage('voices') + 0.08;

    it('has every dwarf in a sack on the ground and every troll on their feet', () => {
      for (const id of DWARVES) {
        expect(sacked(id, t()), id).toBe(true);
        expect(pose(id, t()).action, id).toBe('sleep');
      }
      for (const id of TROLLS) expect(pose(id, t()).action, id).not.toBe('sit');
      company(t(), [...TROLLS, ...DWARVES]);
    });

    it('turns the trolls on each other to quarrel', () => {
      for (let q = passage('voices') + 0.03; q < passage('dawn') - 0.01; q += 0.02) {
        expect(faces('bert', pose('tom', q), q), `Bert at ${q}`).toBe(true);
        expect(faces('tom', pose('bert', q), q), `Tom at ${q}`).toBe(true);
        expect(faces('william', pose('bert', q), q) || faces('william', pose('tom', q), q), `William at ${q}`).toBe(true);
      }
    });

    it('hides Gandalf among the trees, away from the fire, where we can see him', () => {
      expect(pose('gandalf', t()).action).toBe('hide');
      expect(near(pose('gandalf', t()), FIRE)).toBeGreaterThan(2.5);
      company(t(), ['gandalf']);
    });
  });

  describe('dawn: the sun turns them to stone, and the sacks are untied', () => {
    it('shows Gandalf as the light comes', () => {
      const t = passage('dawn') + 0.02;
      expect(pose('gandalf', t).action).not.toBe('hide');
      company(t, ['gandalf', ...TROLLS]);
    });

    it('turns all three to stone where they stand, in the dawn', () => {
      const dawn = detail.light!.find((k) => k.preset === 'dawn')!.t;
      for (const id of TROLLS) {
        const t = stoneAt(id);
        expect(t, id).toBeGreaterThan(passage('dawn'));
        expect(t, id).toBeLessThanOrEqual(dawn);
        expect(pose(id, 1)).toMatchObject({ x: pose(id, t).x, z: pose(id, t).z, action: 'idle' });
        company(t, [id]);
      }
    });

    it('unties every sack after the trolls are stone', () => {
      const stone = Math.max(...TROLLS.map(stoneAt));
      for (const id of DWARVES) {
        expect(freedAt(id), id).toBeGreaterThan(stone);
        expect(pose(id, 1).action, `${id} is up`).not.toBe('sleep');
        company(1, [id]);
      }
    });

    it('has Gandalf and Bilbo at the sacks as the first is untied', () => {
      const t = Math.min(...DWARVES.map(freedAt));
      for (const id of ['gandalf', 'bilbo']) {
        expect(Math.min(...DWARVES.map((d) => near(pose(id, t), pose(d, t)))), id).toBeLessThan(1.7);
      }
    });
  });
});

describe('what is thought and heard goes with what is seen (docs/ART.md, lessons 2 and 3)', () => {
  const thought = (id: string, t: number) => pose(id, t).thought?.en ?? '';

  it('nobody is still asking to be untied once out of the sack', () => {
    for (const id of DWARVES) expect(thought(id, 1), id).not.toMatch(/get us out|untie/i);
  });

  it('Gandalf no longer wants them quarrelling once they are stone', () => {
    const stone = Math.max(...TROLLS.map(stoneAt));
    expect(thought('gandalf', passage('voices') + 0.05)).toMatch(/quarrel/i);
    expect(thought('gandalf', stone + 0.02)).not.toMatch(/Keep them/);
  });

  it('a troll turned to stone thinks nothing more', () => {
    for (const id of TROLLS) {
      for (const t of [stoneAt(id) + 0.005, 1]) expect(thought(id, t), `${id} at ${t}`).toBe('…');
      expect(thought(id, passage('voices') + 0.1), id).not.toMatch(/little thing|mutton again/i);
    }
  });

  it('nobody with a sack over their head tells what they see', () => {
    for (const id of DWARVES) {
      for (const t of SAMPLES.filter((s) => sacked(id, s))) expect(thought(id, t), `${id} at ${t}`).not.toMatch(/\blook\b|\bsee\b/i);
    }
  });

  // A sack is heard as it lands: its dwarf has just gone down, in the shot.
  it('every thud is a sack coming down where it can be seen', () => {
    const thuds = detail.sound!.filter((c) => c.cue === 'thud');
    expect(thuds.length).toBeGreaterThan(0);
    const down = DWARVES.map((id) => ({ id, t: first((t) => pose(id, t).action === 'sleep')! }));
    for (const cue of thuds) {
      const lands = down.filter((d) => cue.t >= d.t && cue.t - d.t <= LIE_SECONDS / detail.durationSeconds + 0.004);
      expect(lands.map((d) => d.id), `a sack lands at ${cue.t}`).not.toEqual([]);
      company(cue.t, [lands[0].id]);
    }
  });
});

describe('the sacks', () => {
  it.each(DWARVES.filter((id) => !SACK[id]))('%s: legs out of a sack as tall as a dwarf, idle and kicking', async (id) => {
    const [dwarf, sack] = await Promise.all([loadCharacter(id), loadCharacter(id, `${id}-sack`)]);
    expect(sack.clips.map((c) => c.name).sort()).toEqual(['idle', 'sleep']);
    const heights = (m: typeof dwarf) => vertices(m.scene).map((v) => v.p.y);
    expect(Math.max(...heights(sack))).toBeCloseTo(Math.max(...heights(dwarf)), 1);
  });
});
