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
import { framingAt, inFrame } from '../src/scene/framing.ts';
import { LIGHTS, fireAt, lightAt } from '../src/scene/lighting.ts';
import { parseModel } from '../src/scene/models.ts';
import { liftOf, revealAt } from '../src/scene/reveal.ts';
import { sitY } from '../src/scene/seats.ts';
import { crowding, headingAt, samplePose } from '../src/timeline.ts';

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const party = built.details.find((d) => d.id === 'unexpected-party') as EventDetail;
const scale = new Map(built.index.characters.map((c) => [c.id, c.scale ?? 1]));
const track = (id: string) => party.tracks!.find((t) => t.characterId === id)!;
const at = (id: string, t: number) => samplePose(track(id), t);

/** The knots the book brings them in (ch. 1): who rings together, in order. Thorin comes last, Gandalf with him. */
const KNOTS = [
  ['dwalin'], ['balin'], ['fili', 'kili'], ['dori', 'nori', 'ori'], ['oin', 'gloin'], ['bifur', 'bofur', 'bombur'], ['thorin', 'gandalf'],
];
const DWARVES = KNOTS.flat().filter((id) => id !== 'gandalf');
/** Half a figure's width on the ground: a figure at the edge of the shot is whole, not cut. */
const MARGIN = 0.3;

/** The step in front of the round door, where the bell is. */
const onTheStep = (p: { x: number; z: number; moving: boolean }) => !p.moving && Math.abs(p.x + 1.1) <= 1.2 && Math.abs(p.z - 0.05) <= 0.4;
/** The moments the bell rings: a chime for each knot, and Thorin's knock. */
const bells = (party.sound ?? []).filter((s) => s.cue === 'chime' || s.cue === 'knock').map((s) => s.t).sort((a, b) => a - b);
const frame = (t: number) => framingAt(party.camera, t);

describe('the arrivals', () => {
  it('ring seven times, once for each knot of the book', () => {
    expect(bells).toHaveLength(KNOTS.length);
    expect((party.sound ?? []).filter((s) => s.cue === 'knock').map((s) => s.t)).toEqual([bells[6]]);
  });

  it('bring each knot to the step together, in the order of the book, and no one else', () => {
    bells.forEach((t, k) => {
      const there = party.tracks!.map((tr) => tr.characterId).filter((id) => onTheStep(at(id, t))).sort();
      expect(there, `the bell at t = ${t}`).toEqual([...KNOTS[k]].sort());
    });
  });

  it('have each knot in frame at its bell, with room to spare', () => {
    bells.forEach((t, k) => {
      for (const id of KNOTS[k]) {
        const p = at(id, t);
        expect(inFrame(frame(t), p.x, p.z, MARGIN), `${id} at its bell (t = ${t}) is at ${p.x}, ${p.z}`).toBe(true);
      }
    });
  });

  it('and in frame as the door opens to it, and again as it goes into the hall', () => {
    const doors = (party.sound ?? []).filter((s) => s.cue === 'door' && s.t > bells[0]).map((s) => s.t);
    expect(doors).toHaveLength(KNOTS.length);
    bells.forEach((bell, k) => {
      const door = doors[k];
      expect(door - bell, 'the door opens just after the bell').toBeGreaterThan(0);
      expect(door - bell).toBeLessThan(0.03);
      for (const id of KNOTS[k]) {
        // the first moment this figure is past the door, inside the hall
        let inside = bell;
        while (at(id, inside).z > -1.2 && inside < 1) inside += 0.001;
        for (const t of [door, inside]) {
          const p = at(id, t);
          expect(inFrame(frame(t), p.x, p.z, MARGIN), `${id} at t = ${t.toFixed(3)} is at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`).toBe(true);
        }
      }
    });
  });

  it('keep the Hill open before the first bell, so the rooms they go into can be seen', () => {
    const open = revealAt(party.reveal, bells[0]);
    expect(liftOf(open, 'hill')).toBe(1);
    expect(liftOf(open, 'vaults')).toBe(1);
  });

  it('bring Bombur inside, not as far as the step', () => {
    expect(at('bombur', 0.6).z).toBeLessThan(-1.2);
  });

  it('have everyone in by the time the quest is put, Thorin and Gandalf last', () => {
    const quest = party.narration.find((n) => n.id === 'quest')!.t;
    const last = Math.max(...DWARVES.map((id) => track(id).keyframes.find((k) => k.action === 'sit')!.t));
    expect(last).toBeGreaterThan(bells[5]);
    expect(last).toBeLessThan(quest + 0.06);
    expect(track('thorin').keyframes.find((k) => k.action === 'sit')!.t).toBe(last);
  });
});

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
    expect(lightAt(party.light, bells[6])).toEqual(expect.objectContaining({ lamps: expect.any(Number) }));
    expect(lightAt(party.light, 0.55)).toEqual(LIGHTS.dusk);
    expect(lightAt(party.light, 0.45).lamps).toBeGreaterThan(LIGHTS.evening.lamps - 1e-9);
    expect(lightAt(party.light, 0.6).hearth).toBeGreaterThan(0.99);
  });

  it('holds the whole company in one shot, which is the last the camera takes', () => {
    const last = party.camera![party.camera!.length - 1];
    const reached = party.camera!.find((k) => k.x === last.x && k.z === last.z && k.width === last.width)!;
    expect(reached.t, 'the wide shot is reached before the song begins').toBeLessThan(song - 0.02);
    expect(frame(song)).toEqual({ x: last.x, z: last.z, width: last.width });
    expect(frame(1)).toEqual(frame(song));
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

  it('put Gandalf at the door for the mark, and Thorin knocking for "Last came Thorin"', () => {
    const g = at('gandalf', t('mark') + 0.02);
    expect(Math.hypot(g.x + 0.78, g.z - 0.48)).toBeLessThan(0.2);
    expect(Math.abs(bells[6] - t('quest'))).toBeLessThan(0.02);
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
    const far = Math.max(...[[-0.4, -4.35], [-0.4, -2.95]].map(([x, z]) => Math.hypot(x - where(fire!).x, z - where(fire!).z)));
    expect(kept).toBeGreaterThan(far - 0.05);
  });
});
