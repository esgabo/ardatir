// The Quest of Erebor told over the map (#136): the second arc in the real content to tell its own
// story, read by the Third Age's narrator. The build already validates the shape of every arc
// (tests/build.test.ts); these say what *this* telling promises.

import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import { HOSTS_APART } from '../scripts/content/arcs.ts';
import { hostLook } from '../src/scene/hostMarks.ts';
import { framingAt } from '../src/scene/framing.ts';
import type { PlaceXZ } from '../src/scene/hosts.ts';

const real = buildContent(path.resolve(import.meta.dirname, '..', 'content'));
const arc = real.arcDetails.find((a) => a.id === 'the-quest-of-erebor')!;

describe('the Quest of Erebor, told over the map', () => {
  it('is a staged arc on the map of Middle-earth, read by the Third Age narrator', () => {
    expect(arc.status).toBe('staged');
    expect(arc.map).toBe('middle-earth');
    expect(arc.voiceOf).toBe('third-age');
    expect(arc.sources!.length).toBeGreaterThan(0);
    expect(arc.beats!.length).toBeGreaterThan(0);
  });

  it('has eight to ten passages, each in English and Spanish, rising in t', () => {
    expect(arc.narration.length).toBeGreaterThanOrEqual(8);
    expect(arc.narration.length).toBeLessThanOrEqual(10);
    for (const p of arc.narration) {
      expect(p.text.en.length, p.id).toBeGreaterThan(0);
      expect(p.text.es?.length, `${p.id} (es)`).toBeGreaterThan(0);
    }
    const ts = arc.narration.map((p) => p.t);
    expect(ts).toEqual([...ts].sort((a, b) => a - b));
  });

  it('gives every passage time to be read: under three and a half words a second in the longer language, muted (the Spanish ran hurried at 180 s)', () => {
    arc.narration.forEach((p, i) => {
      const seconds = ((arc.narration[i + 1]?.t ?? 1) - p.t) * arc.durationSeconds;
      const words = Math.max(...Object.values(p.text).map((t) => t!.split(/\s+/).length));
      expect(words / seconds, `${p.id}: ${words} words in ${seconds.toFixed(1)} s`).toBeLessThan(3.4);
    });
  });

  it('paints the three roads of 2941', () => {
    expect(arc.roads.map((r) => r.journey).sort()).toEqual(['gandalfs-road-2941', 'the-road-to-erebor', 'there-and-back-again']);
  });

  it('brings the Five Armies as hosts, every side named by its faction', () => {
    const battle = real.index.events.find((e) => e.id === 'battle-of-five-armies')!;
    const named = new Set(arc.hosts.flatMap((h) => ('faction' in h && h.faction ? [h.faction] : [])));
    for (const faction of battle.sides!.flat()) expect(named.has(faction), faction).toBe(true);
  });

  it('stops at the scenes the words are about, and leaves the rest hollow', () => {
    const stops = arc.scenes.map((s) => s.event);
    const all = real.index.arcs.find((a) => a.id === 'the-quest-of-erebor')!.events;
    expect(stops.length).toBeGreaterThan(0);
    expect(stops.length).toBeLessThan(all.length);
    for (const id of stops) expect(all).toContain(id);
  });

  // The battle on the map (#141): eight hosts at once, every one a mark of its own.
  describe('at the Battle of the Five Armies', () => {
    const placeXZ: PlaceXZ = (id) => { const m = real.index.places.find((p) => p.id === id)?.map?.find((q) => q.on === 'middle-earth'); return m && { x: m.x, z: m.z }; };
    const at = (t: number) => arc.hosts.map((h) => hostLook(h, t, placeXZ));

    const index = (word: string) => arc.hosts.findIndex((h) => h.faction === word || h.label?.en === word);
    const one = (word: string, t: number) => hostLook(arc.hosts[index(word)], t, placeXZ);
    const GOBLINS = 'goblins-of-the-misty-mountains', EAGLES = 'eagles-of-the-misty-mountains', THORIN = 'thorins-company';
    const gate = placeXZ('erebor')!, dale = placeXZ('dale')!;

    it('has all eight hosts on the field, none thinning, once Beorn has come', () => {
      const looks = at(0.862);
      expect(looks.filter((l) => l.on)).toHaveLength(8);
      for (const l of looks) {
        expect(l.fade).toBe(1);
        expect(Math.hypot(l.x - dale.x, l.z - dale.z)).toBeLessThan(2.5);
      }
    });

    // The Hobbit ch. 17: the goblins and wolves are let into the valley between the Mountain's spurs, the elves
    // hold the southern spur, and the men stand with Dáin's dwarves on the eastern one (review of #178). Later the
    // wolves leave their place to close round behind Thorin's company (#219, tests/fiveArmies.test.ts), so they are
    // looked for in the valley when the armies meet.
    it('lets the goblins and the wolves into the valley between the Gate and Dale, with the elves south of them and the men and dwarves together to the east', () => {
      const MET = 0.834;
      for (const t of [MET, 0.85, 0.858]) {
        const goblins = one(GOBLINS, t), wargs = one('wargs', MET);
        for (const l of [goblins, wargs]) {
          expect(l.z, `south of the Gate at ${t}`).toBeGreaterThan(gate.z);
          expect(l.z, `north of Dale's southern side at ${t}`).toBeLessThanOrEqual(dale.z);
          expect(l.x).toBeGreaterThan(dale.x - 0.5);
          expect(l.x).toBeLessThan(gate.x);
        }
        const elves = one('elves-of-mirkwood', t), men = one('men-of-lake-town', t), dain = one('dwarves-of-the-iron-hills', t);
        expect(elves.z, `elves on the southern spur at ${t}`).toBeGreaterThan(Math.max(goblins.z, wargs.z) + 0.8);
        for (const l of [men, dain]) expect(l.x, `the eastern spur at ${t}`).toBeGreaterThan(Math.max(goblins.x, wargs.x) + 0.8);
        expect(Math.hypot(men.x - dain.x, men.z - dain.z), 'men and dwarves together').toBeLessThan(1);
      }
    });

    it('brings Thorin out of the gate after the battle is joined, then the eagles, and Beorn last, all before the goblins thin', () => {
      const first = (word: string, when: (l: ReturnType<typeof hostLook>) => boolean) => {
        for (let t = 0.8; t <= 1; t += 0.0005) if (when(one(word, t))) return t;
        return Infinity;
      };
      const near = (l: ReturnType<typeof hostLook>) => l.on && Math.hypot(l.x - dale.x, l.z - dale.z) < 1.5;
      const sally = first(THORIN, (l) => Math.hypot(l.x - gate.x, l.z - gate.z) > 0.05);
      const eagles = first(EAGLES, near), beorn = first('Beorn', near), thinning = first(GOBLINS, (l) => l.fade < 1);
      // Joined as the telling marks it: its `battle` beat. The sally set off earlier than the armies' last steps so
      // that the company is surrounded before the Eagles come, who keep their time (#219).
      const joined = arc.beats.find((b) => b.id === 'battle')!.t;
      expect(sally).toBeGreaterThan(joined);
      expect(eagles).toBeGreaterThan(sally);
      expect(beorn).toBeGreaterThan(eagles);
      expect(thinning).toBeGreaterThan(beorn);
    });

    it('holds the view on the field from before the battle is joined until Beorn has been seen to arrive', () => {
      const held = (t: number) => framingAt(arc.camera, t)!;
      for (const t of [0.834, 0.85, 0.862, 0.87]) expect(held(t), `t = ${t}`).toEqual(held(0.824));
      // A phone gets its own, closer width, so the marks and their names have room there too (#160).
      const key = arc.camera!.find((k) => k.t === 0.824)!;
      expect(key.portrait).toBeLessThan(key.width);
    });

    it('stands each host on ground of its own, so no mark is drawn on another (a test finer than the build\'s, over the whole of the battle)', () => {
      for (let t = 0.6; t <= 0.9; t += 0.0002) {
        const on = at(t).filter((l) => l.on);
        for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) {
          expect(Math.hypot(on[i].x - on[j].x, on[i].z - on[j].z), `t = ${t.toFixed(4)}`).toBeGreaterThanOrEqual(HOSTS_APART);
        }
      }
    });

    it('draws the goblins as a column that becomes a mass as it arrives, the wolves as a swarm, the eagles as a flight', () => {
      const by = (faction: string) => arc.hosts.find((h) => h.faction === faction)!;
      expect(hostLook(by('goblins-of-the-misty-mountains'), 0.78, placeXZ).marks.map((m) => m.mark)).toEqual(['column']);
      expect(hostLook(by('goblins-of-the-misty-mountains'), 0.84, placeXZ).marks.map((m) => m.mark)).toEqual(['mass']);
      expect(hostLook(by('wargs'), 0.8, placeXZ).marks.map((m) => m.mark)).toEqual(['swarm']);
      expect(hostLook(by('eagles-of-the-misty-mountains'), 0.84, placeXZ).marks.map((m) => m.mark)).toEqual(['flight']);
    });

    it('lets the goblins and the wolves thin out when the battle turns, and the eagles and Beorn after them', () => {
      for (const word of [GOBLINS, 'wargs']) expect(one(word, 0.872).fade).toBeLessThan(1);
      for (const word of [GOBLINS, 'wargs', EAGLES, 'Beorn']) expect(one(word, 0.9).on, word).toBe(false);
    });
  });
});
