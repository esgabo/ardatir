// The two figures Thorin's Farewell (#305) is played by, measured on the packed models the site
// loads: Gandalf with his arm in a sling, and Bilbo on his knees by the pallet and then alone under
// a grey blanket. (Where the seated one meets the stone is tests/seats.test.ts.)

import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Model } from '../src/scene/models.ts';
import { loadCharacter, posedBy } from './helpers/model.ts';

const F = [0, 0.2, 0.4, 0.6, 0.8];
const clipsOf = (m: Model) => m.clips.map((c) => c.name).sort();
const centre = (b: THREE.Box3) => b.getCenter(new THREE.Vector3());

describe('Gandalf with his arm in a sling', () => {
  let sling: Model, whole: Model;
  beforeAll(async () => {
    sling = await loadCharacter('gandalf', 'gandalf-sling');
    whole = await loadCharacter('gandalf');
  });

  it('has only what the camp asks of him: standing, walking and talking', () => {
    expect(clipsOf(sling)).toEqual(['idle', 'talk', 'walk']);
  });

  it.each(['idle', 'walk', 'talk'])('holds the left arm across the body in %s, where it hangs free on the whole man', (clip) => {
    // (in `talk` the whole man's free hand gestures, so it is measured where it hangs)
    const free = centre(posedBy(whole, 'idle', 0).of(/^handL$/));
    for (const f of F) {
      const hand = centre(posedBy(sling, clip, f).of(/^handL$/));
      expect(hand.y, `${clip} ${f}: raised to his middle`).toBeGreaterThan(free.y + 0.08);
      expect(hand.x, `${clip} ${f}: drawn across`).toBeLessThan(0.05);
      expect(hand.z, `${clip} ${f}: in front of him`).toBeGreaterThan(0.07);
    }
  });

  it('wraps the arm in white cloth and hangs it from his shoulders', () => {
    // nothing else on him below the beard and to his left is this pale
    const pale = (m: Model, bone: RegExp) => posedBy(m, 'idle', 0).all.filter((v) => bone.test(v.bone) && v.metalness < 0.1
      && v.color.r > 0.55 && v.color.g > 0.55 && v.color.b > 0.45);
    expect(pale(sling, /^forearmL$/).length, 'round the forearm').toBeGreaterThan(20);
    expect(pale(whole, /^forearmL$/)).toHaveLength(0);
    const strap = pale(sling, /^chest$/);
    expect(strap.length, 'the strap over his chest').toBeGreaterThan(8);
    expect(Math.max(...strap.map((v) => v.p.y)), 'up to the shoulder').toBeGreaterThan(0.68);
  });
});

describe('Bilbo grieving', () => {
  let m: Model, stands: Model;
  beforeAll(async () => {
    m = await loadCharacter('bilbo', 'bilbo-grieving');
    stands = await loadCharacter('bilbo', 'bilbo-travel');
  });

  it('kneels, speaks on his knees, bows his head, walks away weeping and sits', () => {
    expect(clipsOf(m)).toEqual(['hide', 'idle', 'sit', 'talk', 'walk']);
  });

  it.each(['idle', 'talk', 'hide'])('is on his knees in %s: shins along the ground, well under his standing height', (clip) => {
    for (const f of F) {
      const at = posedBy(m, clip, f);
      const shins = at.of(/^shin/);
      expect(shins.min.y, `${clip} ${f}: a knee on the ground`).toBeLessThan(0.035);
      expect(shins.min.y, `${clip} ${f}: not through it`).toBeGreaterThan(-0.035);
      expect(shins.max.y, `${clip} ${f}: the shins lie along it`).toBeLessThan(0.2);
      expect(Math.min(...at.all.filter((v) => !/^(blanket)/.test(v.bone)).map((v) => v.p.y)), `${clip} ${f}: nothing sunk`).toBeGreaterThan(-0.04);
      expect(at.of(/^head$/).max.y, `${clip} ${f}: kneeling`).toBeLessThan(posedBy(stands, 'idle').of(/^head$/).max.y - 0.15);
      expect(Math.abs(centre(at.of(/^hips$|^spine$/)).z), `${clip} ${f}: over where he is put`).toBeLessThan(0.12);
    }
  });

  it('bows lower at the moment of the death, his face down', () => {
    for (const f of F) {
      const up = centre(posedBy(m, 'idle', f).of(/^head$/)), down = centre(posedBy(m, 'hide', f).of(/^head$/));
      expect(down.y, `${f}`).toBeLessThan(up.y - 0.05);
      expect(down.z, `${f}: forward, over the pallet`).toBeGreaterThan(up.z + 0.05);
    }
  });

  it('sits with a grey blanket round him, which he has in no other pose', () => {
    const blanket = (clip: string, f: number) => posedBy(m, clip, f).of(/^blanket$/).getSize(new THREE.Vector3()).length();
    for (const clip of ['idle', 'talk', 'hide']) expect(blanket(clip, 0.3), clip).toBeLessThan(0.01);
    const sat = posedBy(m, 'sit', 0.3);
    expect(blanket('sit', 0.3)).toBeGreaterThan(0.4);
    const cloth = sat.of(/^blanket$/);
    expect(cloth.max.y, 'up over his shoulders').toBeGreaterThan(sat.of(/^upper_arm/).max.y - 0.05);
    expect(cloth.max.x - cloth.min.x, 'round him, past his arms').toBeGreaterThan(0.3);
  });

  it('weeps: head down, a hand to his face, his shoulders moving', () => {
    const head = centre(posedBy(m, 'sit', 0).of(/^head$/));
    const hands = [posedBy(m, 'sit', 0).of(/^handL$/), posedBy(m, 'sit', 0).of(/^handR$/)].map(centre);
    expect(Math.min(...hands.map((h) => h.distanceTo(head))), 'a hand by his eyes').toBeLessThan(0.2);
    const turns = F.map((f) => posedBy(m, 'sit', f).turns.get('chest')!);
    expect(Math.max(...turns.map((q) => THREE.MathUtils.radToDeg(q.angleTo(turns[0]!)))), 'sobbing').toBeGreaterThan(2);
  });
});
