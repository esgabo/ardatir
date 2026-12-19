// The golden armour of the company (#304; The Hobbit ch. 17, "Thorin ... came out with his
// companions, shining"): a variant of each dwarf for the battle, which replaces the full model for
// the whole event, so it has to cost less than that model, keep the dwarf's own hood and beard, and
// carry only the clips the battle plays.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { loadCharacter, posedBy, type Vertex } from './helpers/model.ts';

const COMPANY = ['thorin', 'balin', 'dwalin', 'fili', 'kili', 'dori', 'nori', 'ori', 'oin', 'gloin', 'bifur', 'bofur', 'bombur'];
const CLIPS = ['fight', 'idle', 'lie', 'run', 'walk'];
/** Balin also kneels by Thorin when it is over. */
const clipsOf = (id: string) => (id === 'balin' ? [...CLIPS, 'hide'].sort() : CLIPS);
const size = (file: string) => fs.statSync(path.join(import.meta.dirname, '../assets/characters', file)).size;

/** Gold: warm, more red than blue by far, and metal. */
const gold = (v: Vertex) => v.metalness > 0.4 && v.color.r > 0.35 && v.color.g > 0.2 && v.color.b < v.color.g * 0.55;
/** The same colour, whatever it is lit by. */
const near = (a: THREE.Color, b: THREE.Color) => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b) < 0.02;

describe.each(COMPANY)('%s in golden armour', (id) => {
  it('is a smaller download than his own model, with only the clips the battle plays', async () => {
    const model = await loadCharacter(id, `${id}-armour`);
    expect(model.clips.map((c) => c.name).sort()).toEqual(clipsOf(id));
    expect(size(`${id}/${id}-armour.glb`)).toBeLessThan(size(`${id}/${id}.glb`) * 0.8);
  });

  it('gleams on the breast and at the shoulders, and keeps his own hood', async () => {
    const [armed, plain] = [await loadCharacter(id, `${id}-armour`), await loadCharacter(id)];
    const all = posedBy(armed, 'idle', 0).all;
    const breast = all.filter((v) => /^(chest|spine)$/.test(v.bone) && gold(v));
    expect(breast.length, 'gold on the breast').toBeGreaterThan(20);
    expect(all.filter((v) => /^upper_?arm[LR]$/.test(v.bone) && gold(v)).length, 'gold at the shoulders').toBeGreaterThan(8);
    // the hood is the commonest colour on his head that is not metal and not gold
    const hoodOf = (vs: Vertex[]) => vs.filter((v) => v.bone === 'head' && v.p.y > 0.93 && v.metalness < 0.1);
    const hood = hoodOf(posedBy(plain, 'idle', 0).all);
    expect(hood.length).toBeGreaterThan(20);
    const kept = hoodOf(all).filter((v) => near(v.color, hood[0]!.color));
    expect(kept.length, 'his own hood colour').toBeGreaterThan(20);
  });

  it('holds an axe clear of the ground, and swings it in a fight', async () => {
    const model = await loadCharacter(id, `${id}-armour`);
    for (const clip of ['idle', 'walk', 'run', 'fight']) {
      for (const f of [0, 0.25, 0.5, 0.75]) {
        const prop = posedBy(model, clip, f).of(/^prop$/);
        expect(prop.isEmpty(), 'he has an axe').toBe(false);
        expect(prop.min.y, `${clip} ${f}: off the ground`).toBeGreaterThan(-0.01);
      }
    }
    const [up, down] = [0.25, 0.75].map((f) => posedBy(model, 'fight', f).of(/^prop$/).max.y);
    expect(Math.abs(up - down), 'the blow moves it').toBeGreaterThan(0.25);
  });
});

it('puts Thorin\'s axe away when he is laid out, so nothing stands up out of him', async () => {
  const model = await loadCharacter('thorin', 'thorin-armour');
  const prop = posedBy(model, 'lie').of(/^prop$/).getSize(new THREE.Vector3());
  expect(Math.max(prop.x, prop.y, prop.z)).toBeLessThan(0.05);
});

it('puts Balin\'s axe down when he kneels', async () => {
  const model = await loadCharacter('balin', 'balin-armour');
  const prop = posedBy(model, 'hide').of(/^prop$/).getSize(new THREE.Vector3());
  expect(Math.max(prop.x, prop.y, prop.z)).toBeLessThan(0.05);
});

it('gives Thorin a golden circlet round his hood', async () => {
  const [thorin, balin] = await Promise.all(['thorin', 'balin'].map((id) => loadCharacter(id, `${id}-armour`)));
  const crown = (m: typeof thorin) => posedBy(m, 'idle', 0).all.filter((v) => v.bone === 'head' && v.p.y > 0.9 && gold(v)).length;
  expect(crown(thorin)).toBeGreaterThan(12);
  expect(crown(balin)).toBe(0);
});
