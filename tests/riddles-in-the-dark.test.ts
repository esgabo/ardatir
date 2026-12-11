// "Riddles in the Dark" (#289), read as the site reads it: who is where at each passage (the scene's
// order, docs/ART.md "Lessons from the Unexpected Party"), that Gollum crosses the lake in his boat
// and nobody ever stands on the water (the review of PR 380), that Bilbo goes unseen with the Ring
// and leaps over Gollum, and that Gollum's face is close enough on a phone. Pure samplers on the
// real staging and on the packed kit.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { EventDetail } from '../src/data/types.ts';
import { framingAt, framingWidth, PHONE_ASPECT } from '../src/scene/framing.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { parseModel } from '../src/scene/models.ts';
import { headingAt, modelAt, onTile, samplePose, unseenAt } from '../src/timeline.ts';
import { expectInFrame, expectNoCrowding, expectOnPhone } from './helpers/scene.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'riddles-in-the-dark') as EventDetail;

const track = (id: string) => scene.tracks.find((t) => t.characterId === id)!;
const at = (id: string, t: number) => samplePose(track(id), t);
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const endOf = (id: string) => scene.narration[scene.narration.findIndex((n) => n.id === id) + 1]?.t ?? 1;
const SAMPLES = Array.from({ length: 2001 }, (_, i) => i / 2000);
const between = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t <= to);
const first = (is: (t: number) => boolean) => SAMPLES.find(is) ?? NaN;
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const BOAT = 'data/models/characters/gollum/gollum-boat.glb';
const inBoat = (t: number) => modelAt(track('gollum'), t) === BOAT;
const thoughtAt = (id: string, re: RegExp) => first((t) => re.test(at(id, t).thought?.en ?? ''));

/** The kit as packed: where the ground of the lake bed is (`terrain`), and the footprint of each moored boat. */
let terrainAt: (x: number, z: number) => number;
let moorings: Record<string, { centre: { x: number; z: number }; triangles: THREE.Triangle[] }>;

beforeAll(async () => {
  const bytes = fs.readFileSync(path.join(root, 'assets/kits/gollums-lake/gollums-lake.glb'));
  const tile = (await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene;
  tile.updateMatrixWorld(true);
  const terrain: THREE.Object3D[] = [];
  moorings = {};
  tile.traverse((o) => {
    if (o.name === 'terrain') terrain.push(o);
    if (!o.name.startsWith('sink-boat')) return;
    const triangles: THREE.Triangle[] = [];
    o.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (!mesh.isMesh) return;
      const position = mesh.geometry.getAttribute('position');
      const index = mesh.geometry.index!;
      for (let i = 0; i < index.count; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, index.getX(i + k)).applyMatrix4(mesh.matrixWorld));
        triangles.push(new THREE.Triangle(a, b, c));
      }
    });
    const box = new THREE.Box3().setFromObject(o);
    moorings[o.name] = { centre: { x: (box.min.x + box.max.x) / 2, z: (box.min.z + box.max.z) / 2 }, triangles };
  });
  const ray = new THREE.Raycaster();
  terrainAt = (x, z) => {
    ray.set(new THREE.Vector3(x, 10, z), new THREE.Vector3(0, -1, 0));
    return ray.intersectObjects(terrain, true)[0]?.point.y ?? NaN;
  };
});

/** Is (x, z) under a moored boat, seen from above? */
const underBoat = (part: string, x: number, z: number) => moorings[part].triangles.some((tr) => {
  const [a, b, c] = [tr.a, tr.b, tr.c];
  const d = (p: THREE.Vector3, q: THREE.Vector3) => (x - q.x) * (p.z - q.z) - (p.x - q.x) * (z - q.z);
  const [d1, d2, d3] = [d(a, b), d(b, c), d(c, a)];
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
});
/** The bow comes to a point: a foot on the stem of the hull is within a hand of it. */
const nearBoat = (part: string, x: number, z: number) => [[0, 0], ...Array.from({ length: 8 }, (_, k) => [Math.cos(k * Math.PI / 4) * 0.1, Math.sin(k * Math.PI / 4) * 0.1])]
  .some(([dx, dz]) => underBoat(part, x + dx, z + dz));
const WET = -0.1;   // the bed below this is under the water sheet
/** The boats the kit shows at t. */
const shown = (t: number) => Object.keys(moorings).filter((p) => (kitAt(scene.kit, t).get(p) ?? 0) < 0.5);

describe('the order of the scene', () => {
  it('alone: Bilbo crawls to the ring where the kit lays it, and thinks of it only once he has it', () => {
    expect(onTile(at('bilbo', 0))).toBe(true);
    expect(at('bilbo', 0.02).action).toBe('hide');
    expect(at('bilbo', 0.02).moving).toBe(true);
    const found = thoughtAt('bilbo', /ring is cold/);
    expect(found).toBeGreaterThanOrEqual(0.045);
    expect(apart(at('bilbo', found), { x: 5.15, z: -4.7 })).toBeLessThan(0.1);
    expect(found).toBeLessThan(passage('lake'));
    expect(at('bilbo', passage('lake')).moving).toBe(true);
  });

  it('lake: he stops on the way down, then walks down until his feet are in the water; no sword is claimed', () => {
    const glow = thoughtAt('bilbo', /Down and down/);
    expect(glow).toBeGreaterThan(passage('lake'));
    expect(at('bilbo', glow + 0.01).moving).toBe(false);
    // Sting is not on bilbo-travel.glb (review of PR 385): nothing in the staging puts a sword in his hand
    expect(JSON.stringify(track('bilbo').keyframes.map((k) => k.thought))).not.toMatch(/sword|Sting/i);
    const edge = first((t) => t > glow && !!at('bilbo', t).thought?.en.startsWith('Water'));
    expect(edge).toBeLessThan(passage('gollum'));
    const p = at('bilbo', edge);
    expect(terrainAt(p.x, p.z)).toBeGreaterThan(WET);                    // he is on the shore
    // and the water is a step away
    const wet = Array.from({ length: 36 }, (_, k) => [Math.cos(k / 36 * 2 * Math.PI), Math.sin(k / 36 * 2 * Math.PI)])
      .some(([dx, dz]) => terrainAt(p.x + dx * 1.3, p.z + dz * 1.3) < WET);
    expect(wet, 'water within 1.3 of his feet').toBe(true);
  });

  it('gollum: he starts on his islet, steps into the boat at its bow and paddles to the shore', () => {
    const start = at('gollum', 0);
    expect(terrainAt(start.x, start.z)).toBeGreaterThan(0.2);
    for (const t of between(0, passage('gollum') + 0.01)) expect(inBoat(t), `${t}`).toBe(false);
    const boarded = first((t) => inBoat(t));
    expect(boarded).toBeGreaterThan(passage('gollum') + 0.02);
    expect(boarded).toBeLessThan(passage('game'));
    const landed = first((t) => t > boarded && !inBoat(t));
    expect(landed).toBeGreaterThan(boarded + 0.04);       // a crossing, not a hop
    expect(landed).toBeLessThan(passage('game'));
    expect(at('gollum', landed + 0.05).thought?.en).toMatch(/tasty visitor/);
    // the boat is moored where he leaves it, and he is on the shore of the lake, not on the islet
    const there = at('gollum', passage('game'));
    expect(terrainAt(there.x, there.z)).toBeGreaterThan(WET);
    expect(apart(there, at('bilbo', passage('game')))).toBeGreaterThan(0.6);
    expect(apart(there, at('bilbo', passage('game')))).toBeLessThan(1.4);
  });

  it('gollum: he speaks only from the shore: the boat has no talk', () => {
    const talking = SAMPLES.filter((t) => at('gollum', t).action === 'talk');
    expect(talking.length).toBeGreaterThan(0);
    expect(talking.filter(inBoat)).toEqual([]);
  });

  // He is dark and reads by his eyes, so at the game he must face the camera (the review of PR 385):
  // it looks from the south-east, so facing it is facing +x and +z, atan2(1, 1) = 45 degrees.
  it('game, pocket: Gollum faces the camera while they talk, and Bilbo is the one with his back to it', () => {
    const TOWARD_CAMERA = Math.atan2(1, 1);
    const off = (heading: number) => Math.abs(Math.atan2(Math.sin(heading - TOWARD_CAMERA), Math.cos(heading - TOWARD_CAMERA)));
    const shown = between(passage('game') - 0.03, passage('ring'));
    expect(shown.length).toBeGreaterThan(500);
    for (const t of shown) {
      expect(off(headingAt(track('gollum'), t, scene.durationSeconds)) * 180 / Math.PI, `t = ${t}`).toBeLessThanOrEqual(60);
    }
    // they are close, and Gollum is the further from us: north-west of Bilbo
    const g = at('gollum', passage('game'));
    const b = at('bilbo', passage('game'));
    expect(apart(g, b)).toBeGreaterThan(0.8);
    expect(apart(g, b)).toBeLessThan(1.4);
    expect(g.x + g.z).toBeLessThan(b.x + b.z);
  });

  it('game, pocket: he guesses and loses on the shore, and does not go for his precious until `ring` begins', () => {
    const t = passage('pocket') + 0.03;
    expect(at('bilbo', t).action).toBe('talk');
    expect(at('gollum', t).action).toBe('talk');
    expect(at('bilbo', t).moving || at('gollum', t).moving).toBe(false);
    for (const u of between(passage('game'), passage('ring') - 0.001)) {
      expect(at('gollum', u).moving, `${u}`).toBe(false);
      expect(inBoat(u), `${u}`).toBe(false);
    }
    expect(at('gollum', 0.655).thought?.en).toMatch(/precious/);
    const leaves = first((u) => u > passage('ring') && at('gollum', u).moving);
    expect(inBoat(leaves + 0.012)).toBe(true);
    // and he finds it gone only while `ring` is on screen, on the islet
    const gone = thoughtAt('gollum', /Where is my precious/);
    expect(gone).toBeGreaterThan(leaves + 0.03);
    expect(gone).toBeLessThan(passage('pity'));
    const home = at('gollum', gone);
    expect(terrainAt(home.x, home.z)).toBeGreaterThan(0.2);
    expect(home.x).toBeLessThan(-4);
  });

  it('ring: Gollum crosses back and lands, and only then Bilbo runs, the ring slips on and Gollum runs past him', () => {
    const b = track('bilbo');
    const gone = first((t) => unseenAt(b, t, scene.durationSeconds) > 0.99);
    expect(gone, 'Bilbo is unseen').toBeGreaterThan(passage('ring'));
    expect(at('bilbo', gone - 0.02).action).toBe('run');
    expect(unseenAt(b, gone - 0.03, scene.durationSeconds)).toBeLessThan(0.5);
    for (const t of between(gone, 1)) expect(unseenAt(b, t, scene.durationSeconds), `${t}`).toBeGreaterThan(0.99);
    // the Ring is `unseen`, never `hide`, after the crawl
    expect(b.keyframes.filter((k) => k.t > 0.1 && k.action === 'hide')).toEqual([]);
    // Bilbo waits on the shore while Gollum fetches; he runs once Gollum, back from the islet, lands (ch. 5)
    const afloat = first((t) => t > passage('ring') && inBoat(t));
    const back = first((t) => t > afloat + 0.02 && inBoat(t) && at('gollum', t).x > -3.5 && at('gollum', t).x < 0);
    const lands = first((t) => t > back && !inBoat(t));
    expect(lands).toBeLessThan(gone);
    const flees = first((t) => t > passage('ring') && at('bilbo', t).moving);
    expect(flees).toBeGreaterThanOrEqual(lands - 0.001);
    for (const t of between(passage('ring'), flees - 0.001)) expect(at('bilbo', t).moving, `${t}`).toBe(false);
    expect(at('gollum', lands + 0.02).action).toBe('run');
    // running up the passage he is nearest Bilbo (who stands aside) well apart, and then ahead of him
    const nearest = Math.min(...between(lands, passage('pity')).map((t) => apart(at('gollum', t), at('bilbo', t))));
    expect(nearest).toBeGreaterThan(0.9);
    expect(at('gollum', passage('pity')).x).toBeGreaterThan(at('bilbo', passage('pity')).x);
    expect(at('bilbo', gone + 0.002).moving).toBe(false);
    expect(at('bilbo', gone + 0.002).thought?.en).toMatch(/vanish/);
  });

  it('pity: Gollum crouches near the back door; Bilbo stops short, spares him, leaps over him and goes out at the edge', () => {
    for (const t of between(passage('pity'), 1)) expect(at('gollum', t).action, `${t}`).toBe('hide');
    const crouch = at('gollum', 1);
    expect(crouch.x).toBeGreaterThan(4);
    const spared = thoughtAt('bilbo', /Poor wretch/);
    expect(spared).toBeGreaterThan(passage('pity'));
    const p = at('bilbo', spared);
    expect(p.moving).toBe(false);
    expect(apart(p, crouch)).toBeGreaterThan(0.7);
    expect(apart(p, crouch)).toBeLessThan(1.6);
    // he is over him at some moment, a bodyheight up and on the same spot
    const over = between(spared, 1).filter((t) => at('bilbo', t).y > 0.55 && apart(at('bilbo', t), crouch) < 0.3);
    expect(over.length).toBeGreaterThan(0);
    expect(over[0]).toBeGreaterThan(spared + 0.03);
    expect(at('bilbo', over[0] - 0.012).x).toBeLessThan(crouch.x);       // from the side he came
    expect(at('bilbo', over[0] + 0.012).x).toBeGreaterThan(crouch.x);    // and out the other
    const out = first((t) => t > over[0] && !onTile(at('bilbo', t)));
    expect(out).toBeLessThan(1);
    // Gollum's wail comes once he has gone
    expect(thoughtAt('gollum', /never forget/)).toBeGreaterThan(out - 0.005);
  });

  it('the light stays dark, and the daylight is the kit\'s patch for the last passage', () => {
    expect(scene.light?.map((k) => k.preset)).toEqual(['night']);
    expect((kitAt(scene.kit, passage('pity') + 0.01).get('sink-daylight') ?? 1)).toBeLessThan(0.5);
    expect((kitAt(scene.kit, passage('pity') - 0.01).get('sink-daylight') ?? 0)).toBeGreaterThan(0.5);
  });
});

// The review of PR 380: Gollum ran across the lake on foot while his boat stayed at the islet, and
// stepped into a boat half a unit off the shore.
describe('nobody stands on the water', () => {
  it('on foot, everybody is on the bed above the water or, getting into or out of a boat, under its hull', () => {
    const wrong: string[] = [];
    let looked = 0;
    for (const tr of scene.tracks) {
      for (const t of SAMPLES) {
        const p = samplePose(tr, t);
        if (!onTile(p) || (tr.characterId === 'gollum' && inBoat(t))) continue;
        looked++;
        if (!(terrainAt(p.x, p.z) < WET)) continue;     // (off the tile's edge there is no bed)
        if (shown(t).some((part) => nearBoat(part, p.x, p.z))) continue;
        wrong.push(`${tr.characterId} at t = ${t} (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) is on the water`);
      }
    }
    expect(looked).toBeGreaterThan(1000);
    expect(wrong.slice(0, 5)).toEqual([]);
  });

  it('in the boat, Gollum is over the water, and never aground', () => {
    const afloat = SAMPLES.filter(inBoat);
    expect(afloat.length).toBeGreaterThan(100);
    const wrong = afloat.filter((t) => terrainAt(at('gollum', t).x, at('gollum', t).z) > WET);
    expect(wrong).toEqual([]);
  });

  it('he gets into and out of the boat exactly where it is moored: its hull is under his feet', () => {
    const switches = track('gollum').becomes!.map((b) => b.t);
    expect(switches.length).toBe(6);
    for (const t of switches) {
      const p = at('gollum', t);
      // the one that is moored at that end: shown a hair before he steps in, or a hair after he steps out
      const parts = Object.keys(moorings);
      const d = Math.min(...parts.map((part) => apart(p, moorings[part].centre)));
      expect(d, `Gollum at the boat's step, t = ${t}`).toBeLessThan(0.12);
    }
  });

  it('and the rim he steps from is dry: no more than a boat\'s length from the hull', () => {
    const s = track('gollum').becomes![0].t;
    const rim = at('gollum', s - 0.01);
    expect(terrainAt(rim.x, rim.z)).toBeGreaterThan(WET);
    expect(apart(rim, moorings['sink-boat-islet'].centre)).toBeLessThan(1);
    // and the shore he steps onto is a few strides from the hull
    const ashore = at('gollum', passage('game'));
    expect(apart(ashore, moorings['sink-boat-landing'].centre)).toBeLessThan(1.2);
  });
});

describe('what is seen', () => {
  const NAMED: Record<string, string[]> = {
    alone: ['bilbo'], lake: ['bilbo'], gollum: ['gollum'], game: ['bilbo', 'gollum'], pocket: ['bilbo', 'gollum'],
    ring: ['bilbo', 'gollum'], pity: ['bilbo', 'gollum'],
  };

  it('names every passage', () => expect(Object.keys(NAMED)).toEqual(scene.narration.map((n) => n.id)));

  it.each(Object.entries(NAMED))('%s: whoever it names is in frame, and whole on a phone', (id, ids) => {
    let looked = 0;
    for (const t of [passage(id), (passage(id) + endOf(id)) / 2, endOf(id) - 0.005]) {
      const here = ids.filter((who) => onTile(at(who, t)));
      if (!here.length) continue;      // Bilbo has gone out at the edge by the last words
      looked++;
      expectInFrame(scene, t, here);
      expectOnPhone(scene, t, here);
    }
    expect(looked).toBeGreaterThan(1);
  });

  it('keeps Gollum and the boat in sight for the whole crossing, on a monitor', () => {
    for (const t of between(passage('gollum') + 0.03, passage('game'))) expectInFrame(scene, t, ['gollum'], 0.1);
  });

  // He is dark, and shows by his eyes (the review of PR 358): at the game and after, the phone's
  // shot is close enough that he stands more than a fifth of the screen's width tall.
  it('frames Gollum close enough for his eyes on a phone while he talks', () => {
    const talking = [...between(passage('game'), 0.688), ...between(0.738, 0.748)];     // on the shore, and on his islet finding it gone
    expect(talking.length).toBeGreaterThan(300);
    for (const t of talking) {
      const g = at('gollum', t);
      if (g.moving || !onTile(g)) continue;
      const width = framingWidth(framingAt(scene.camera, t)!, PHONE_ASPECT);
      expect(width, `t = ${t}`).toBeLessThanOrEqual(3.6);
    }
  });

  it('has Bilbo and Gollum clear of the caption while they talk, and nobody in anybody', () => {
    expectNoCrowding(scene);
  });
});
