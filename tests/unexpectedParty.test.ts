// The Unexpected Party's staging, read as the site reads it (#108): the arrivals in the knots
// The Hobbit gives, each seen at its bell and going in; the whole company in frame, seated or
// playing, through the song; the light at the song; and the passages at a pace a reader keeps
// up with. Pure samplers on the real staging (framingAt, samplePose, headingAt, lightAt).

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { EventDetail } from '../src/data/types.ts';
import { HALF_HEIGHT, PHONE_ASPECT, PHONE_CHROME, framingAt, inFrame, onScreen, zoomForShot } from '../src/scene/framing.ts';
import { LIGHTS, fireAt, lightAt } from '../src/scene/lighting.ts';
import { parseModel } from '../src/scene/models.ts';
import { liftOf, revealAt } from '../src/scene/reveal.ts';
import { sitY } from '../src/scene/seats.ts';
import { doorOpen } from '../src/scene/sets.ts';
import { crowding, headingAt, onTile, samplePose } from '../src/timeline.ts';

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const party = built.details.find((d) => d.id === 'unexpected-party') as EventDetail;
const scale = new Map(built.index.characters.map((c) => [c.id, c.scale ?? 1]));
const track = (id: string) => party.tracks!.find((t) => t.characterId === id)!;
const at = (id: string, t: number) => samplePose(track(id), t);

/**
 * The five summonses the book brings the company in (ch. 1): four rings and a knock. Dwalin;
 * Balin; Fili and Kili; Dori, Nori, Ori, Oin and Gloin together in one ring; and then Gandalf's
 * knock, with Bifur, Bofur, Bombur and Thorin tumbling in on one another and Gandalf behind.
 */
const KNOTS = [
  ['dwalin'], ['balin'], ['fili', 'kili'], ['dori', 'nori', 'ori', 'oin', 'gloin'], ['bifur', 'bofur', 'bombur', 'thorin', 'gandalf'],
];
const DWARVES = KNOTS.flat().filter((id) => id !== 'gandalf');
/** Half a figure's width on the ground: a figure at the edge of the shot is whole, not cut. */
const MARGIN = 0.3;
/** The round door, and where the bell is. */
const DOOR = { x: -1.1, z: -0.7 };

/** The step in front of the round door, where the bell is, with the company waiting on it. */
const onTheStep = (p: { x: number; z: number; moving: boolean }) => !p.moving && Math.abs(p.x + 1.1) <= 1.2 && p.z >= -0.2 && p.z <= 0.9;
/** The moments the bell rings: a chime for each ring, and Gandalf's knock. */
const bells = (party.sound ?? []).filter((s) => s.cue === 'chime' || s.cue === 'knock').map((s) => s.t).sort((a, b) => a - b);
const doors = (party.sound ?? []).filter((s) => s.cue === 'door' && s.t > bells[0]).map((s) => s.t).sort((a, b) => a - b);
const frame = (t: number) => framingAt(party.camera, t);
/** Who is standing on the step, still, at t. */
const onStepAt = (t: number) => party.tracks!.filter((tr) => onTheStep(samplePose(tr, t))).map((tr) => tr.characterId);
/**
 * When each of a knot first stands on the step, still, between the door opened to the knot before
 * it and the door opened to this one: their arrival, which may come before or after the bell.
 */
const waiting = (k: number) => {
  const from = k === 0 ? bells[0] - 0.08 : doors[k - 1], to = doors[k];
  const found = new Map<string, number>();
  for (let t = from; t <= to; t += 0.001) {
    for (const id of KNOTS[k]) if (!found.has(id) && onTheStep(samplePose(track(id), t))) found.set(id, t);
  }
  return found;
};
const firstSit = (id: string) => track(id).keyframes.find((k) => k.action === 'sit')!.t;

describe('the arrivals', () => {
  it('come in five summonses, as the book has them: four rings and a knock', () => {
    expect(bells).toHaveLength(5);
    expect((party.sound ?? []).filter((s) => s.cue === 'chime')).toHaveLength(4);
    expect((party.sound ?? []).filter((s) => s.cue === 'knock').map((s) => s.t)).toEqual([bells[4]]);
    expect(doors, 'the door is opened to each').toHaveLength(5);
  });

  it('have each knot on the step together when the door opens to it, in the order of the book, and no one else', () => {
    KNOTS.forEach((knot, k) => {
      expect(onStepAt(doors[k]).sort(), `the door at t = ${doors[k]}`).toEqual([...knot].sort());
    });
  });

  it('bring the ring of five up the path together: three are on the step at its chime, and all five at the door', () => {
    const chime = bells[3];
    expect(KNOTS[3].filter((id) => onTheStep(at(id, chime))).length, 'on the step at the chime').toBeGreaterThanOrEqual(3);
    for (const id of KNOTS[3]) {
      const p = at(id, doors[3]);
      expect(onTheStep(p), `${id} at the door (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`).toBe(true);
    }
    // ...so nobody is still 2 units up the path when the door opens, and the five arrive within a beat of each other
    const arrived = [...waiting(3).values()];
    expect(Math.max(...arrived) - Math.min(...arrived)).toBeLessThan(0.016);
  });

  it('have the whole knot on the step for the knock, Thorin and Gandalf standing behind the three who came up first, and the knock is Gandalf\'s', () => {
    for (const id of KNOTS[4]) {
      const p = at(id, bells[4]);
      expect(onTheStep(p), `${id} at the knock (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`).toBe(true);
    }
    // ...the three come up first and Thorin and Gandalf stand behind them (further from the door), and the door is opened to the whole knot
    for (const back of ['thorin', 'gandalf']) for (const front of ['bifur', 'bofur', 'bombur']) {
      expect(at(back, bells[4]).z, `${back} stands behind ${front}`).toBeGreaterThan(at(front, bells[4]).z + 0.3);
    }
    expect(onStepAt(doors[4]).sort()).toEqual([...KNOTS[4]].sort());
    for (const id of KNOTS[4]) expect(waiting(4).get(id), `${id} is on the step before the door opens`).toBeLessThan(doors[4]);
  });

  it('put Dori, Nori, Ori, Oin and Gloin in one ring, and Bifur, Bofur, Bombur and Thorin in the knock', () => {
    expect(KNOTS[3]).toHaveLength(5);
    expect(KNOTS[4].filter((id) => id !== 'gandalf').sort()).toEqual(['bifur', 'bofur', 'bombur', 'thorin']);
    // Thorin is not alone at the last door: nobody comes through it without a summons
    for (const id of DWARVES) expect(waiting(KNOTS.findIndex((knot) => knot.includes(id))).has(id), id).toBe(true);
  });

  it('have each knot in frame on the step, and again as it goes into the hall', () => {
    KNOTS.forEach((knot, k) => {
      const w = waiting(k);
      for (const id of knot) {
        const t = w.get(id)!;
        const p = at(id, t);
        expect(inFrame(frame(t), p.x, p.z, MARGIN), `${id} on the step at t = ${t.toFixed(3)} (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`).toBe(true);
        // the first moment it is past the door, inside the hall
        let inside = t;
        while (at(id, inside).z > -1.2 && inside < 1) inside += 0.001;
        const q = at(id, inside);
        expect(inFrame(frame(inside), q.x, q.z, MARGIN), `${id} inside at t = ${inside.toFixed(3)} (${q.x.toFixed(2)}, ${q.z.toFixed(2)})`).toBe(true);
      }
    });
  });

  it('open the door to each summons just after it rings, with some of the knot on the step', () => {
    bells.forEach((bell, k) => {
      expect(doors[k] - bell, 'the door opens just after the bell').toBeGreaterThan(0);
      expect(doors[k] - bell).toBeLessThan(0.03);
      expect(KNOTS[k].some((id) => onTheStep(at(id, doors[k]))), `somebody on the step as the door opens at t = ${doors[k]}`).toBe(true);
    });
  });

  it('keep the Hill open before the first bell, so the rooms they go into can be seen', () => {
    const open = revealAt(party.reveal, bells[0]);
    expect(liftOf(open, 'hill')).toBe(1);
    expect(liftOf(open, 'vaults')).toBe(1);
  });

  it('have everyone in before the song, Thorin the last of the dwarves', () => {
    const quest = party.narration.find((n) => n.id === 'quest')!.t;
    const song = party.narration.find((n) => n.id === 'song')!.t;
    const seats = DWARVES.map(firstSit);
    expect(Math.max(...seats), 'at a walking pace the last are still finding their seats as the quest is put (#223)').toBeLessThan(song - 0.03);
    expect(firstSit('thorin')).toBe(Math.max(...seats));
    expect(bells[4], 'the knock comes before the quest is put').toBeLessThan(quest);
    expect(quest - bells[4]).toBeLessThan(0.06);
  });
});

describe('Bilbo and the door', () => {
  it('goes to the door at every summons and is there when it opens', () => {
    doors.forEach((d, k) => {
      const p = at('bilbo', d);
      expect(['sit', 'play'], `bilbo at the door ${k + 1} (t = ${d})`).not.toContain(p.action);
      expect(Math.hypot(p.x - DOOR.x, p.z - DOOR.z), `bilbo is ${p.x.toFixed(2)}, ${p.z.toFixed(2)} at the door ${k + 1}`).toBeLessThan(0.8);
    });
  });

  it('is on his feet and in the hall, near the door, from the first bell to the last knock', () => {
    for (let t = bells[0] - 0.01; t <= doors[4]; t += 0.002) {
      const p = at('bilbo', t);
      expect(['sit', 'play'], `bilbo at t = ${t.toFixed(3)}`).not.toContain(p.action);
      expect(p.z, `bilbo at t = ${t.toFixed(3)}`).toBeGreaterThan(-2.1);
      expect(p.z).toBeLessThan(-0.3);
    }
  });

  it('is seen going to the door: he walks, and each time he is back in his place by the next bell', () => {
    bells.slice(0, 4).forEach((bell, k) => {
      const moves = [];
      for (let t = bell; t < bells[k + 1]; t += 0.001) if (at('bilbo', t).moving) moves.push(t);
      expect(moves.length, `bilbo walks between summons ${k + 1} and ${k + 2}`).toBeGreaterThan(5);
    });
  });

  it('takes his armchair only after the last of the company has come in, and before the song', () => {
    const song = party.narration.find((n) => n.id === 'song')!.t;
    expect(firstSit('bilbo')).toBeGreaterThan(Math.max(...DWARVES.map(firstSit)) - 0.02);
    expect(firstSit('bilbo')).toBeGreaterThan(doors[4]);
    expect(firstSit('bilbo')).toBeLessThan(song - 0.03);
  });

  it('wonders why they are eating his cakes only once the supper is on its way: after the first clatter', () => {
    const clatter = Math.min(...(party.sound ?? []).filter((s) => s.cue === 'clatter').map((s) => s.t));
    const first = (re: RegExp) => { for (let t = 0; t <= 1; t += 0.001) if (re.test(at('bilbo', t).thought?.en ?? '')) return t; return NaN; };
    const cakes = first(/cakes/);
    expect(cakes, 'the thought is there').not.toBeNaN();
    expect(cakes).toBeGreaterThan(clatter);
    expect(cakes).toBeLessThan(doors[4]);
    expect(first(/nothing unexpected/), 'it follows the one before it').toBeLessThan(clatter);
  });

  it('carries the supper in: the clatter and the pour are heard only while someone is on their feet', () => {
    const cues = (party.sound ?? []).filter((s) => s.cue === 'clatter' || s.cue === 'pour');
    expect(cues.length).toBeGreaterThan(0);
    for (const c of cues) {
      const moving = party.tracks!.filter((tr) => samplePose(tr, c.t).moving && onTheTile(samplePose(tr, c.t))).map((tr) => tr.characterId);
      expect(moving.length, `somebody is moving at t = ${c.t} (${c.cue})`).toBeGreaterThan(0);
    }
  });
});

const onTheTile = (p: { x: number; z: number }) => Math.abs(p.x) < 7 && Math.abs(p.z) < 7;

describe('the song', () => {
  const song = party.narration.find((n) => n.id === 'song')!.t;
  const during = Array.from({ length: 29 }, (_, i) => song + (i * (1 - song)) / 28);

  it('has all fifteen in frame the whole way through, with room to spare', () => {
    expect(party.tracks).toHaveLength(15);
    for (const t of during) {
      for (const tr of party.tracks!) {
        const p = samplePose(tr, t);
        expect(inFrame(frame(t), p.x, p.z, MARGIN), `${tr.characterId} at t = ${t.toFixed(3)} (${p.x}, ${p.z})`).toBe(true);
      }
    }
  });

  it('has the company round the hearth in the parlour, all of them in the light of the fire', () => {
    for (const t of during) {
      for (const tr of party.tracks!) {
        const p = samplePose(tr, t);
        // the parlour: the west wall at -3.7, the cut at 0, the dresser at -6.5, and not the strip along
        // the hall's wall (z > -3.5) that the camera sees behind the wall's top
        expect(p.x, `${tr.characterId} at ${t.toFixed(3)}`).toBeGreaterThan(-3.7);
        expect(p.x).toBeLessThan(-0.1);
        expect(p.z, `${tr.characterId} at ${t.toFixed(3)} is at z = ${p.z}`).toBeGreaterThan(-6.5);
        expect(p.z).toBeLessThan(-3.5);
      }
    }
  });

  it('seats every dwarf and Bilbo; they play or sing, and Gandalf stands', () => {
    for (const t of during) {
      for (const id of [...DWARVES, 'bilbo']) expect(['sit', 'play'], `${id} at ${t.toFixed(3)}`).toContain(at(id, t).action);
      expect(['idle', 'talk'], `gandalf at ${t.toFixed(3)}`).toContain(at('gandalf', t).action);
      expect(at('gandalf', t).moving).toBe(false);
    }
    // The instruments are all out well before the passage is half read, and stay out.
    for (const id of DWARVES) expect(at(id, song + 0.5 * (1 - song)).action, id).toBe('play');
    expect(at('bilbo', 1).action).toBe('sit');
  });

  it('is firelight: the sun gone, the lamps nearly out, the hearth the light of the room', () => {
    for (const t of during) {
      expect(lightAt(party.light, t), `t = ${t.toFixed(3)}`).toEqual(LIGHTS.firelight);
    }
    expect(LIGHTS.firelight.hearth).toBeGreaterThan(LIGHTS.firelight.lamps);
  });

  it('comes to it by stages: morning, evening while they arrive, dusk as the last comes in', () => {
    expect(lightAt(party.light, 0.1)).toEqual(LIGHTS.morning);
    expect(lightAt(party.light, 0.37)).toEqual(LIGHTS.evening);
        expect(lightAt(party.light, 0.55)).toEqual(LIGHTS.dusk);
    expect(lightAt(party.light, bells[3]).lamps).toBeGreaterThan(LIGHTS.evening.lamps - 1e-9);
    expect(lightAt(party.light, 0.6).hearth).toBeGreaterThan(0.99);
  });

  it('holds the whole company in one shot, which is the last the camera takes', () => {
    const last = party.camera![party.camera!.length - 1];
    const reached = party.camera!.find((k) => k.x === last.x && k.z === last.z && k.width === last.width)!;
    expect(reached.t, 'the wide shot is reached before the song begins').toBeLessThan(song - 0.02);
    expect(frame(song)).toEqual({ x: last.x, z: last.z, width: last.width, portrait: last.portrait });
    expect(frame(1)).toEqual(frame(song));
  });
});

/**
 * On a phone held upright (390×844) the shot is written separately (`portrait`, #160): the same
 * company, drawn large enough that each can be told from the next by hood and colour. A figure
 * counts when it is whole on the screen and clear of the title bar above and the narration card
 * below (PHONE_CHROME), which is what `onScreen` asks.
 */
describe('on a phone', () => {
  const phone = (t: number, p: { x: number; z: number }) => onScreen(frame(t), p.x, p.z, PHONE_ASPECT, MARGIN, PHONE_CHROME);
  /** How many screen pixels a unit of ground draws on 390×844: the figures' size is proportional. */
  const pixelsPerUnit = (t: number) => zoomForShot(frame(t)!, PHONE_ASPECT) * (844 / (2 * HALF_HEIGHT));
  // At the shot the review of #109 measured, a unit drew 51 px and a dwarf was 25 px tall.
  const REVIEWED = 51;

  it('draws every knot at the door at least 1.6 times as large as the shot written for a monitor did', () => {
    for (const t of [0.4, 0.467, 0.5, 0.55]) expect(pixelsPerUnit(t), `t = ${t}`).toBeGreaterThanOrEqual(1.6 * REVIEWED);
  });

  it('draws the company round the fire at least 1.8 times as large', () => {
    for (const t of [0.72, 0.8, 0.86, 1]) expect(pixelsPerUnit(t), `t = ${t}`).toBeGreaterThanOrEqual(1.8 * REVIEWED);
  });

  it('has each knot on the screen, on the step and again as it goes into the hall', () => {
    KNOTS.forEach((knot, k) => {
      const w = waiting(k);
      for (const id of knot) {
        const t = w.get(id)!;
        const p = at(id, t);
        expect(phone(t, p), `${id} on the step at t = ${t.toFixed(3)} (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`).toBe(true);
        let inside = t;
        while (at(id, inside).z > -1.2 && inside < 1) inside += 0.001;
        const q = at(id, inside);
        expect(phone(inside, q), `${id} inside at t = ${inside.toFixed(3)} (${q.x.toFixed(2)}, ${q.z.toFixed(2)})`).toBe(true);
      }
    });
  });

  it('has all fifteen on the screen the whole way through the song', () => {
    const song = party.narration.find((n) => n.id === 'song')!.t;
    for (let i = 0; i <= 28; i++) {
      const t = song + (i * (1 - song)) / 28;
      for (const tr of party.tracks!) {
        const p = samplePose(tr, t);
        expect(phone(t, p), `${tr.characterId} at t = ${t.toFixed(3)} (${p.x}, ${p.z})`).toBe(true);
      }
    }
  });

  it('is the same shot on a monitor: the phone\'s width changes the zoom and never the look-at point', () => {
    for (const k of party.camera!) expect(k.portrait === undefined || k.portrait <= k.width).toBe(true);
    for (const t of [0.2, 0.467, 0.72, 1]) expect(frame(t)).toMatchObject({ x: expect.any(Number), z: expect.any(Number) });
  });
});

describe('the seats', () => {
  const seated = (id: string) => track(id).keyframes.filter((k) => k.action === 'sit' || k.action === 'play');

  it('put every dwarf on the seat the kit gives, with feet on the floor', () => {
    for (const id of DWARVES) {
      expect(seated(id).length, `${id} sits`).toBeGreaterThan(0);
      for (const k of seated(id)) {
        // 0.21 for a stool or a chair, 0.23 for the hall's bench: y is within a hair of zero for dwarves
        expect(k.y ?? 0, `${id} at ${k.t}`).toBeGreaterThan(sitY(0.21, 'dwarf', scale.get(id)!) - 0.005);
        expect(k.y ?? 0, `${id} at ${k.t}`).toBeLessThan(sitY(0.23, 'dwarf', scale.get(id)!) + 0.005);
      }
    }
  });

  it('put Bilbo in an armchair low enough for him: his feet are on the floor, not 0.056 above it', () => {
    expect(seated('bilbo').length).toBeGreaterThan(0);
    for (const k of seated('bilbo')) expect(k.y ?? 0).toBeCloseTo(sitY(0.164, 'hobbit', 1), 2);
    expect(sitY(0.164, 'hobbit', 1)).toBeCloseTo(0, 2);
  });

  it('turn every seated figure to face where its keyframe says, not the way it last walked', () => {
    for (const id of [...DWARVES, 'bilbo']) {
      const ks = seated(id);
      expect(ks.length, id).toBeGreaterThan(0);
      for (const k of ks) expect(k.look, `${id} at ${k.t}`).toBeDefined();
      const sit = ks[0];
      const t = Math.min(1, sit.t + 0.1);
      const h = headingAt(track(id), t, party.durationSeconds);
      const want = Math.atan2(sit.look!.x - sit.x, sit.look!.z - sit.z);
      expect(Math.cos(h - want), `${id} faces ${JSON.stringify(sit.look)} at t = ${t.toFixed(3)}`).toBeGreaterThan(0.99);
    }
  });

  it('never stand two figures in one spot', () => {
    const crowded = crowding(party.tracks!, (id) => scale.get(id) ?? 1).filter((c) => c.still || c.gap < c.needs * 0.5);
    expect(crowded).toEqual([]);
  });

  // The build samples the staging 200 times (about 0.4 s apart), and a pair that runs through each
  // other in less than that gets past it: the knock of #161 had three figures running through two
  // on the step and the build said nothing. 4000 steps catch an overlap of 0.02 s.
  it('never run one figure through another, sampled finely (the build samples 200 times)', () => {
    const crowded = crowding(party.tracks!, (id) => scale.get(id) ?? 1, 4000).filter((c) => c.still || c.gap < c.needs * 0.5);
    expect(crowded.map((c) => `${c.a} and ${c.b} at t = ${c.t}: ${c.gap} apart, needs ${c.needs}`)).toEqual([]);
  });

  it('keeps the knock\'s knot in file on the step: at least the 0.63 the rest of the staging keeps apart', () => {
    // Everyone of the knock is on the step, still, at the moment of the knock, and none overlaps another
    const step = KNOTS[4].filter((id) => onTheStep(at(id, bells[4])));
    expect(step.sort(), 'on the step at the knock').toEqual([...KNOTS[4]].sort());
    for (let i = 0; i < step.length; i++) for (let j = i + 1; j < step.length; j++) {
      const p = at(step[i], bells[4]), q = at(step[j], bells[4]);
      expect(Math.hypot(p.x - q.x, p.z - q.z), `${step[i]} and ${step[j]} at the knock`).toBeGreaterThan(0.63);
    }
  });
});

describe('the beats', () => {
  const t = (id: string) => party.narration.find((n) => n.id === id)!.t;

  it('fall where the story does: the mark ≈ 0.2, the dwarves ≈ 0.36, the quest ≈ 0.56, the song ≈ 0.72', () => {
    expect(t('morning')).toBe(0);
    expect(t('mark')).toBeCloseTo(0.2, 1);
    expect(t('dwarves')).toBeCloseTo(0.36, 1);
    expect(t('quest')).toBeCloseTo(0.56, 1);
    expect(t('song')).toBeCloseTo(0.72, 1);
  });

  it('put Gandalf at the door for the mark', () => {
    const g = at('gandalf', t('mark') + 0.02);
    expect(Math.hypot(g.x + 0.78, g.z - 0.48)).toBeLessThan(0.2);
  });

  it('give each passage time to be read muted: no faster than a calm reader, in either language', () => {
    const order = party.narration.map((n) => n);
    order.forEach((n, i) => {
      const end = order[i + 1]?.t ?? 1;
      const seconds = (end - n.t) * party.durationSeconds;
      for (const lang of ['en', 'es'] as const) {
        const words = (n.text[lang] ?? n.text.en).split(/\s+/).length;
        const wpm = (words * 60) / seconds;
        expect(wpm, `${n.id} (${lang}) is ${Math.round(wpm)} words a minute`).toBeLessThan(lang === 'en' ? 160 : 165);
      }
    });
    expect(party.durationSeconds).toBeGreaterThanOrEqual(75);
    expect(party.durationSeconds).toBeLessThanOrEqual(80);
  });
});

describe('the fire', () => {
  it('stays in its room: the kit says where the room ends, and the light stops there', async () => {
    const file = fs.readFileSync(path.join(root, 'assets/kits/shire/bag-end.glb'));
    const model = await parseModel(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
    const find = (name: string) => { let o: THREE.Object3D | undefined; model.scene.traverse((x) => { if (x.name === name) o = x; }); return o; };
    const fire = find('fx-fire'), edge = find('fx-fire-reach');
    expect(fire && edge, 'the kit has fx-fire and fx-fire-reach').toBeTruthy();
    model.scene.updateMatrixWorld(true);
    const where = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
    const room = where(fire!).distanceTo(where(edge!));
    const open = fireAt(LIGHTS.firelight).reach, kept = fireAt(LIGHTS.firelight, room).reach;
    expect(open).toBeGreaterThan(6);
    expect(kept).toBeCloseTo(room);
    expect(kept).toBeLessThan(0.6 * open);
    // ...and still reaches the farthest of the seats in its own room
    const far = Math.max(...[[-0.27, -6.2], [-0.5, -3.95], [-0.5, -4.75]].map(([x, z]) => Math.hypot(x - where(fire!).x, z - where(fire!).z)));
    expect(kept).toBeGreaterThan(far - 0.05);
    // ...and every figure at the song is inside it
    const song = party.narration.find((n) => n.id === 'song')!.t;
    for (const tr of party.tracks!) {
      const p = samplePose(tr, song + 0.1);
      expect(Math.hypot(p.x - where(fire!).x, p.z - where(fire!).z), `${tr.characterId} is in the fire's room`).toBeLessThan(room);
    }
  });
});

/**
 * The next evening's company is not seen in the morning (#227): ch. 1 has the mark bring them the
 * day after. So nothing of an arriving dwarf is on any screen before the card that says "The next
 * evening", and Gandalf, who marked the door, has left the screen by then.
 */
describe('the morning and the next evening', () => {
  const card = party.narration.find((n) => n.id === 'dwarves')!.t;
  // The stage's own shape: a phone; 1280×800 with the sidebar open and shut; 1920×1080 with it shut.
  const SCREENS = { phone: PHONE_ASPECT, '1280×800': 900 / 800, '1280×800, no sidebar': 1204 / 800, '1920×1080, no sidebar': 1844 / 1080 };
  /** Is any part of this figure on the screen at t? The camera is isometric: see framing.ts. */
  const seen = (id: string, t: number, aspect: number) => {
    const p = at(id, t);
    if (!onTile(p)) return false;
    const shot = frame(t)!;
    const halfUp = HALF_HEIGHT / zoomForShot(shot, aspect);
    const dx = p.x - shot.x, dz = p.z - shot.z;
    const across = (dx - dz) / Math.SQRT2, up = -(dx + dz) / Math.sqrt(6);
    const tall = 0.82 * scale.get(id)! * Math.sqrt(2 / 3);
    return Math.abs(across) < halfUp * aspect + 0.25 && up + tall > -halfUp && up < halfUp;
  };

  it.each(Object.entries(SCREENS))('%s: no arriving dwarf is seen before the card', (_, aspect) => {
    const early: string[] = [];
    for (const id of DWARVES) {
      for (let t = 0; t < card; t += 0.001) if (seen(id, t, aspect)) { early.push(`${id} at t = ${t.toFixed(3)}`); break; }
    }
    expect(early).toEqual([]);
  });

  it.each(Object.entries(SCREENS))('%s: Gandalf is out of the frame when the card comes', (_, aspect) => {
    expect(seen('gandalf', card - 0.001, aspect)).toBe(false);
    expect(seen('gandalf', card + 0.02, aspect)).toBe(false);
    expect(seen('gandalf', 0.3, aspect), 'and he is seen making the mark').toBe(true);
  });

  it('keeps the door shut but for the moment of the mark', async () => {
    const file = fs.readFileSync(path.join(root, 'assets/kits/shire/bag-end.glb'));
    const model = await parseModel(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
    model.scene.updateMatrixWorld(true);
    let door: THREE.Object3D | undefined;
    model.scene.traverse((o) => { if (!door && o.name.startsWith('door')) door = o; });
    const centre = new THREE.Box3().setFromObject(door!).getCenter(new THREE.Vector3());
    const open = (t: number) => doorOpen(Math.min(...party.tracks!.map((k) => samplePose(k, t)).map((p) => Math.hypot(p.x - centre.x, p.z - centre.z))));
    // from when Bilbo has shut himself in until the card
    const seconds: number[] = [];
    for (let t = 0.24; t < card; t += 0.0005) if (open(t) > 0.05) seconds.push(t * party.durationSeconds);
    expect(seconds.length * 0.0005 * party.durationSeconds, 'seconds ajar').toBeLessThan(1.7);
    const mark = track('gandalf').keyframes.find((k) => k.thought?.en.startsWith('A little mark'))!.t;
    expect(open(mark), 'he is at the door for it').toBeGreaterThan(0.5);
  });
});
