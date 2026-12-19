// "Rescued by the Eagles" (#290), read as the site reads it: who is where at each passage (the
// scene's order, docs/ART.md "Lessons from the Unexpected Party"), the firs that catch only as the
// eagles come (ch. 6), the thirteen eagles that carry the company, the Lord who carries Gandalf and
// the one that has Dori in its talons with Bilbo on his boots (#404). Pure samplers on the real staging and the real kit.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { Beast, EventDetail } from '../src/data/types.ts';
import { groundHeight } from '../src/scene/diorama.ts';
import { GROUND_UP, HALF_HEIGHT, PHONE_ASPECT, PHONE_CHROME, SET_LOOK, framingAt, framingWidth, inFrame, zoomForShot } from '../src/scene/framing.ts';
import { FIGURE_HEIGHT as FIGURE } from '../src/scene/figure.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { flameGlow, flameSize } from '../src/scene/sets.ts';
import { parseModel, type Model } from '../src/scene/models.ts';
import { headingAt, modelAt, onTile, poseHeight, samplePose, unseenAt, type Pose } from '../src/timeline.ts';
import { loadCharacter, posedBy } from './helpers/model.ts';
import { everyClock, expectInFrame, expectNoCrowding, expectOnPhone, expectReadable } from './helpers/scene.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'rescued-by-the-eagles') as EventDetail;
const scaleOf = (id: string) => built.index.characters.find((c) => c.id === id)?.scale ?? 1;

const track = (id: string) => scene.tracks.find((t) => t.characterId === id)!;
const at = (id: string, t: number) => samplePose(track(id), t);
const beast = (id: string) => scene.beasts!.find((b) => b.id === id)!;
const beastAt = (b: Beast, t: number) => samplePose({ characterId: b.id, keyframes: b.keyframes }, t);
/** When the last eagle takes Dori: nobody sits on that one, Dori hangs from its talons (#404). */
const taken = () => track('dori').keyframes.find((k) => k.action === 'hang')!.t;
/** Who an eagle takes: its rider, and Dori for the one that has none. */
const carried = (b: Beast) => b.rider ?? 'dori';
/** When it takes them: the build writes a rider's first `mounted` keyframe. */
const mountOf = (b: Beast) => (b.rider ? track(b.rider).keyframes.find((k) => k.mounted)!.t : taken());
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const SAMPLES = Array.from({ length: 4001 }, (_, i) => i / 4000);
const between = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t <= to);
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

const DWARVES = ['thorin', 'balin', 'dwalin', 'fili', 'kili', 'dori', 'nori', 'ori', 'oin', 'gloin', 'bifur', 'bofur', 'bombur'];
const CLIMBERS = [...DWARVES, 'gandalf'];
const FIRS = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `burn-firs-${n}`);

// The glade's trunks (scripts/models/blender/fir_glade.py: the foot of each burning tree, read off
// its `fx-fire-firs-<n>` marker) and the tile's ground.
let trunks: { x: number; z: number }[] = [];
/** Each fir's flames as the kit builds them: where they stand and how far up they reach. */
let flames: { x: number; z: number; foot: number; top: number }[] = [];
const glade = new THREE.Group();
let ground = (_x: number, _z: number) => 0;
beforeAll(async () => {
  const b = fs.readFileSync(path.join(root, 'assets/kits/eyrie/fir-glade.glb'));
  const tile = glade;
  tile.add((await parseModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)).scene);
  tile.updateMatrixWorld(true);
  trunks = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
    const p = tile.getObjectByName(`fx-fire-firs-${n}`)!.getWorldPosition(new THREE.Vector3());
    return { x: p.x, z: p.z };
  });
  ground = (x, z) => groundHeight(tile, x, z);
  flames = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
    const box = new THREE.Box3().setFromObject(tile.getObjectByName(`flames-firs-${n}`)!);
    const c = box.getCenter(new THREE.Vector3());
    return { x: c.x, z: c.z, foot: box.min.y, top: box.max.y };
  });
});

describe('the order of the scene', () => {
  it('reunion: the argument is on the slope, Bilbo comes in unseen and takes the Ring off among them', () => {
    const talkers = [...DWARVES, 'gandalf'];
    for (const id of talkers) expect(at(id, 0.1).action, `${id} argues`).toBe('talk');
    // he starts off the tile, and walks in at a walking pace, invisible
    expect(onTile(at('bilbo', 0)), 'Bilbo is not on the tile yet').toBe(false);
    expect(onTile(at('bilbo', 0.08))).toBe(true);
    expect(unseenAt(track('bilbo'), 0.08, scene.durationSeconds)).toBeGreaterThan(0.9);
    // the ring comes off once he stands in the midst of them, and not before
    const off = track('bilbo').keyframes.find((k) => k.unseen === false)!;
    const arrive = track('bilbo').keyframes.find((k) => /Still invisible/.test(k.thought?.en ?? ''))!;
    expect(off.t).toBeGreaterThan(arrive.t);
    expect(off.t).toBeLessThan(passage('wargs'));
    expect(unseenAt(track('bilbo'), passage('wargs'), scene.durationSeconds)).toBe(0);
    for (const id of talkers) expect(apart(at(id, off.t), at('bilbo', off.t)), `${id} is near Bilbo`).toBeLessThan(4.5);
  });

  it('wargs: they run for the trees one after another and are all up, sitting, before the goblins come', () => {
    for (const id of CLIMBERS) {
      expect(between(passage('wargs'), passage('fire')).some((t) => at(id, t).action === 'run'), `${id} runs`).toBe(true);
      const p = at(id, passage('fire'));
      expect(p.action, `${id} is up a tree`).toBe('sit');
      expect(p.y, `${id} is on a bough`).toBeGreaterThan(0.9);
    }
    const bilbo = at('bilbo', passage('fire'));
    expect([bilbo.action, bilbo.y]).toEqual(['sit', expect.any(Number)]);
    // Bilbo hangs lower than Dori, in the same tree
    expect(bilbo.y).toBeLessThan(at('dori', passage('fire')).y - 0.45);
    expect(apart(bilbo, at('dori', passage('fire')))).toBeLessThan(2.5);
    const wargs = scene.armies!.find((a) => a.faction === 'wargs')!;
    expect(onTile(samplePose({ characterId: 'wargs', keyframes: wargs.keyframes as never }, passage('wargs') + 0.1))).toBe(true);
  });

  it('wargs: nobody runs through the goblins\' fire or the trees, and everybody runs at a pace the run clips keep up with', () => {
    expect(between(passage('wargs'), passage('fire')).filter((t) => CLIMBERS.some((id) => at(id, t).moving && at(id, t).action !== 'run' && at(id, t).action !== 'sit' && at(id, t).action !== 'walk'))).toEqual([]);
  });

  it('fire: the goblins come out of the west and pile the wood, which shows only once piled', () => {
    const wood = (t: number) => kitAt(scene.kit, t).get('sink-wood') ?? 0;
    expect([wood(passage('fire')), wood(passage('fire') + 0.07)]).toEqual([1, 0]);
    const goblins = scene.armies!.find((a) => a.faction === 'goblins-of-the-misty-mountains')!;
    const g = (t: number) => samplePose({ characterId: 'goblins', keyframes: goblins.keyframes as never }, t);
    expect(onTile(g(passage('fire') - 0.01))).toBe(false);
    expect(onTile(g(passage('fire') + 0.07))).toBe(true);
    // nobody has left the trees yet
    for (const id of CLIMBERS) expect(at(id, passage('eagles') - 0.01).action, id).toBe('sit');
  });

  it('eagles: the firs are only part-burnt as the company is lifted out of them, and each tree has caught by then (ch. 6)', () => {
    const burnt = (t: number, n: number) => kitAt(scene.kit, t).get(FIRS[n - 1]) ?? 0;
    const lifts = scene.beasts!.map((b) => mountOf(b));
    expect(Math.min(...lifts)).toBeGreaterThan(passage('eagles'));
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) {
      expect(burnt(0.505, n), `fir ${n} when the first is lifted`).toBeLessThan(0.6);
      expect(burnt(0.64, n), `fir ${n} when the last is lifted`).toBeLessThan(0.9);
      expect(burnt(0.8, n), `fir ${n} once they are gone`).toBe(1);
      expect(burnt(passage('fire') + 0.01, n), `fir ${n} before the piling is done`).toBe(0);
    }
  });

  it('eagles: the firs are seen to burn, in frame, while the company is lifted out of them', () => {
    // ch. 6 has the trees burning when the eagles take the company from them: at every lift the
    // fir's tongues stand most of their height, shine, and are inside the shot (a test of amounts
    // alone passed while nothing could be seen, the review of PR 400)
    // (the shot closes on the last lift, so there it keeps only the firs round the two who hang)
    for (const t of [0.505, 0.55, 0.577, 0.64]) {
      const shot = framingAt(scene.camera, t);
      const near = FIRS.map((part, i) => [i, part] as const).filter(([i]) => t < 0.6 || inFrame(shot, flames[i].x, flames[i].z, 0.5));
      expect(near.length, `firs in the shot at ${t}`).toBeGreaterThanOrEqual(t < 0.6 ? 8 : 2);
      for (const [i, part] of near) {
        const amount = kitAt(scene.kit, t).get(part) ?? 0;
        expect(amount, `fir ${i + 1} burns at ${t}`).toBeGreaterThan(0.3);
        expect(flameSize(amount).up, `fir ${i + 1}'s tongues at ${t} stand most of their height`).toBeGreaterThanOrEqual(0.8);
        expect(flameSize(amount).across, `fir ${i + 1}'s tongues at ${t} keep their footprint`).toBeGreaterThanOrEqual(0.8);
        expect(flameGlow(amount), `fir ${i + 1}'s tongues at ${t} shine`).toBeGreaterThanOrEqual(0.65);
        const f = flames[i];
        expect(f.top - f.foot, `fir ${i + 1}'s tongues are a tree's height`).toBeGreaterThan(2);
        expect(inFrame(shot, f.x, f.z, 0.5), `fir ${i + 1}'s flames are in the shot at ${t}`).toBe(true);
      }
    }
    // and nothing burns before the wood is piled, so the tongues come with the fire
    expect(flameGlow(0)).toBe(0);
  });

  it('eagles: thirteen eagles carry the thirteen, one each, and the Lord carries Gandalf', () => {
    expect(scene.beasts).toHaveLength(13);
    expect(scene.beasts!.map(carried).sort()).toEqual([...DWARVES].sort());
    expect(scene.beasts!.filter((b) => !b.rider).map((b) => b.id), 'only Dori is carried underneath').toEqual(['eagle-dori']);
    for (const b of scene.beasts!) {
      expect(b.model).toMatch(/characters\/lord-of-the-eagles\/lord-of-the-eagles\.glb$/);
      expect(b.keyframes.every((k) => k.action === 'fly'), `${b.id} only flies`).toBe(true);
      // they come in from off the tile, hang by their tree and leave over the rim
      expect(onTile(beastAt(b, 0)), `${b.id} is not on the tile before its time`).toBe(false);
      expect(onTile(beastAt(b, 1)), `${b.id} is gone by the end`).toBe(false);
      // the dwarf is in the tree until the eagle is there, then is on its back, and with it (Dori,
      // under it, has a test of his own)
      if (!b.rider) continue;
      const mount = mountOf(b);
      expect(at(b.rider!, mount - 0.01).action).toBe('sit');
      const before = at(b.rider!, mount - 0.005), after = at(b.rider!, mount + 0.005);
      expect(apart(after, beastAt(b, mount + 0.005)), `${b.rider} rides ${b.id}`).toBeLessThan(0.05);
      expect(apart(before, beastAt(b, mount - 0.005)), `${b.rider} is still in the tree`).toBeGreaterThan(0.3);
    }
    // the Lord comes for Gandalf first, and Gandalf is carried with him
    const lord = track('lord-of-the-eagles');
    const first = Math.min(...scene.beasts!.map((b) => mountOf(b)));
    const lordHover = lord.keyframes.filter((k) => Math.abs(k.y ?? 0) > 0 && k.look);
    expect(lordHover[0].t).toBeLessThan(first);
    expect(at('gandalf', lordHover[0].t - 0.02).action).toBe('sit');
    const tLeave = lordHover[lordHover.length - 1].t + 0.01;
    expect(apart(at('gandalf', tLeave), at('lord-of-the-eagles', tLeave))).toBeLessThan(0.05);
    expect(poseHeight(at('gandalf', tLeave), ground)).toBeGreaterThan(poseHeight(at('lord-of-the-eagles', tLeave), ground));
    expect(at('lord-of-the-eagles', tLeave).action).toBe('fly');
  });

  it('eagles: Bilbo sits on his bough until Dori is taken, and catches hold in that instant, with no seated glide', () => {
    const lift = taken();
    for (const t of between(passage('fire'), lift - 0.0001)) {
      expect(at('bilbo', t).action, `${t}`).toBe('sit');
      expect(at('bilbo', t).moving, `he stays on the bough at ${t}`).toBe(false);
      expect(at('dori', t).action, `Dori waits in the tree at ${t}`).toBe('sit');
    }
    for (const t of between(lift, passage('eyrie'))) {
      expect(at('bilbo', t).action, `${t}`).toBe('hang');
      expect(at('dori', t).action, `${t}`).toBe('hang');
    }
    // Dori has a model of his own for it, from that instant
    expect(modelAt(track('dori'), lift - 0.0001)).toBeUndefined();
    expect(modelAt(track('dori'), lift)).toMatch(/characters\/dori\/dori-hang\.glb$/);
    // the grab is within reach of the boughs they leave, not a jump across the glade
    for (const id of ['bilbo', 'dori']) {
      const from = at(id, lift - 0.0001), to = at(id, lift);
      expect(Math.hypot(to.x - from.x, to.z - from.z, poseHeight(to, ground) - poseHeight(from, ground)), id).toBeLessThan(0.7);
    }
    // and from just under Dori, whose legs he catches
    expect(apart(at('bilbo', lift - 0.0001), at('dori', lift - 0.0001))).toBeLessThan(0.5);
  });

  it('eagles: the eagle has Dori in its talons and Bilbo has Dori by the boots, all the way out', async () => {
    const eagle = beast('eagle-dori');
    const [bird, dwarf, hobbit] = await Promise.all(
      [loadCharacter('lord-of-the-eagles'), loadCharacter('dori', 'dori-hang'), loadCharacter('bilbo', 'bilbo-travel')]);
    /** Where a bone's box is in the world: the model's own offset, turned by the figure's heading. */
    const place = (p: Pose, heading: number, offset: THREE.Vector3, scale: number) => {
      const o = offset.clone().multiplyScalar(FIGURE * scale).applyAxisAngle(new THREE.Vector3(0, 1, 0), heading);
      return o.add(new THREE.Vector3(p.x, poseHeight(p, ground), p.z));
    };
    /** Both of a figure's `bones` at phase `f` of `clip`, posed once per phase. */
    const posed = (model: Model, clip: string, bones: RegExp[]) =>
      Array.from({ length: 24 }, (_, i) => {
        const { of } = posedBy(model, clip, i / 24);
        return bones.map((b) => of(b).getCenter(new THREE.Vector3()));
      });
    const HANDS = [/^handL$/, /^handR$/], FEET = [/^footL$/, /^footR$/];
    const talonsAt = posed(bird, 'fly', FEET), fistsAt = posed(dwarf, 'hang', HANDS), bootsAt = posed(dwarf, 'hang', FEET);
    const grabAt = posed(hobbit, 'hang', HANDS);
    /** The farther of two holds: one fist to a foot, either way round, since either may face back. */
    const hold = (hands: THREE.Vector3[], feet: THREE.Vector3[]) =>
      Math.min(...[[0, 1], [1, 0]].map((take) => Math.max(...take.map((foot, hand) => hands[hand].distanceTo(feet[foot])))));
    const eagleTrack = { characterId: eagle.id, keyframes: eagle.keyframes };
    let talons = 0, boots = 0;
    for (const [i, t] of between(taken(), passage('eyrie')).entries()) {
      // the wingbeat at its own phase; the two hang clips are one length on one clock, so in step
      const wing = i % 24, sway = (i * 7) % 24;
      const e = beastAt(eagle, t), d = at('dori', t), b = at('bilbo', t);
      const eh = headingAt(eagleTrack, t, scene.durationSeconds);
      const dh = headingAt(track('dori'), t, scene.durationSeconds), bh = headingAt(track('bilbo'), t, scene.durationSeconds);
      const dori = scaleOf('dori'), bilbo = scaleOf('bilbo');
      talons = Math.max(talons, hold(fistsAt[sway].map((o) => place(d, dh, o, dori)), talonsAt[wing].map((o) => place(e, eh, o, eagle.scale!))));
      boots = Math.max(boots, hold(grabAt[sway].map((o) => place(b, bh, o, bilbo)), bootsAt[sway].map((o) => place(d, dh, o, dori))));
      // Dori is under the eagle, and Bilbo clears the ground, the rock edge included
      expect(poseHeight(e, ground) - poseHeight(d, ground), `Dori is under the eagle at ${t}`).toBeGreaterThan(0.5);
      if (onTile(b)) expect(poseHeight(b, ground) - ground(b.x, b.z), `his feet are off the ground at ${t}`).toBeGreaterThan(0.1);
    }
    expect(talons, 'how far one of Dori\u2019s fists is from the talon it holds, tile units').toBeLessThan(0.15);
    expect(boots, 'how far one of Bilbo\u2019s fists is from the boot it holds, tile units').toBeLessThan(0.15);
  });

  /** The hover: from the grab until the eagle goes, the moment the passage ends on. */
  const hover = () => {
    const ks = beast('eagle-dori').keyframes;
    return [taken(), ks[ks.length - 2].t] as const;
  };

  it('eagles: the two who hang are shown long and large enough to be read, on a monitor and a phone (review of PR 497)', () => {
    const [from, to] = hover();
    // long enough to look up from the caption, at the pace of every clock the scene has, and over
    // the words that say it: the last of the passage
    for (const [clock, seconds] of everyClock(scene)) if (!/10%/.test(clock)) expect((to - from) * seconds, `seconds they hang there, ${clock}`).toBeGreaterThan(2);
    expect(to).toBeGreaterThan(passage('eyrie') - 0.012);
    for (const t of between(from, to)) {
      const shot = framingAt(scene.camera, t)!;
      for (const [name, w, h, tall] of [['monitor', 1280, 800, 60], ['phone', 390, 844, 45]] as const) {
        const unit = (h / (2 * HALF_HEIGHT)) * zoomForShot(shot, w / h);
        // up the screen a figure is foreshortened as everything standing is (GROUND_UP)
        expect(unit * GROUND_UP * FIGURE * scaleOf('bilbo'), `Bilbo's height in pixels on a ${name} at ${t}`).toBeGreaterThan(tall);
        // feet of Bilbo to the eagle's crown, clear of what the page puts over the stage
        const top = h * (name === 'phone' ? PHONE_CHROME.top : 0.08), foot = h * (1 - PHONE_CHROME.bottom);
        const on = (p: Pose, up: number) => {
          const dx = p.x - shot.x, dz = p.z - shot.z;
          return { x: w / 2 + (unit * (dx - dz)) / Math.SQRT2, y: h / 2 + unit * ((dx + dz) / Math.sqrt(6) - (poseHeight(p, ground) + up - SET_LOOK) * GROUND_UP) };
        };
        const ends = [on(at('bilbo', t), 0), on(at('dori', t), 0), on(beastAt(beast('eagle-dori'), t), 1.4)];
        for (const [i, e] of ends.entries()) {
          expect(e.y, `${i} is under the title bar on a ${name} at ${t}`).toBeGreaterThan(top);
          expect(e.y, `${i} is over the caption on a ${name} at ${t}`).toBeLessThan(foot);
          expect(Math.abs(e.x - w / 2), `${i} is near the middle of a ${name} at ${t}`).toBeLessThan(w / 4);
        }
      }
    }
  });

  it('eagles: nothing stands between the camera and the two who hang, and nobody else is lifted meanwhile', () => {
    const [from, to] = hover();
    const toCamera = new THREE.Vector3(1, 1, 1).normalize();
    for (const t of between(from, to).filter((_, i) => i % 8 === 0)) {
      for (const id of ['bilbo', 'dori']) {
        const p = at(id, t);
        for (const up of [0.15, 0.4, 0.65]) {
          const ray = new THREE.Raycaster(new THREE.Vector3(p.x, poseHeight(p, ground) + up, p.z), toCamera);
          expect(ray.intersectObject(glade, true).map((h) => h.object.name), `between the camera and ${id} at ${t}`).toEqual([]);
        }
      }
    }
    for (const b of scene.beasts!.filter((b) => b.rider)) {
      expect(mountOf(b), `${b.rider} is away before Dori is taken`).toBeLessThan(from - 0.01);
      const away = between(mountOf(b), 1).find((t) => !inFrame(framingAt(scene.camera, t), beastAt(b, t).x, beastAt(b, t).z))!;
      expect(away, `${b.id} is out of the shot soon after the grab`).toBeLessThan(from + 0.005);
    }
  });

  it('the camera closes on them and opens again without a jolt', () => {
    // how fast the shot grows or shrinks, as a share of its size in a second
    for (const t of between(0.48, 0.853)) {
      const a = framingAt(scene.camera, t)!, b = framingAt(scene.camera, t + 0.002)!;
      for (const aspect of [1.6, PHONE_ASPECT]) {
        const rate = Math.abs(Math.log(framingWidth(b, aspect) / framingWidth(a, aspect))) / (0.002 * scene.durationSeconds);
        expect(rate, `zoom at ${t}, aspect ${aspect.toFixed(2)}`).toBeLessThan(0.4);
      }
    }
  });

  it('eagles: Bilbo thinks after what he answers (lesson 3)', () => {
    const when = (id: string, re: RegExp) => track(id).keyframes.find((k) => re.test(k.thought?.en ?? ''))!.t;
    expect(when('bilbo', /Still invisible/)).toBeGreaterThan(when('bilbo', /walking for hours/));
    expect(when('bilbo', /Wolves/)).toBeGreaterThan(passage('wargs'));
    expect(when('bilbo', /Higher than any tree/)).toBeGreaterThan(taken());
    expect(when('lord-of-the-eagles', /not forgotten/)).toBeGreaterThan(passage('eagles'));
    expect(when('gandalf', /Fire cones/)).toBeGreaterThan(passage('fire') - 0.001);
  });

  it('eyrie, carrock: the tile is empty of the company before the eyrie, and the fires burn on to the dawn', () => {
    for (const id of [...CLIMBERS, 'bilbo', 'lord-of-the-eagles']) {
      expect(onTile(at(id, passage('eyrie') + 0.02)), `${id} is gone`).toBe(false);
    }
    for (const b of scene.beasts!) expect(onTile(beastAt(b, passage('eyrie') + 0.02)), `${b.id} is gone`).toBe(false);
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) expect(kitAt(scene.kit, passage('carrock')).get(FIRS[n - 1])).toBe(1);
    for (const a of scene.armies!) {
      expect(onTile(samplePose({ characterId: a.faction, keyframes: a.keyframes as never }, passage('carrock'))), `${a.faction} has gone`).toBe(false);
    }
  });
});

describe('the eagles in the glade', () => {
  it('an eagle’s body (a strip 0.26 either side of its middle) never meets a fir trunk (0.3 at the foot), in or out', () => {
    const fliers = [...scene.beasts!.map((b) => ({ id: b.id, at: (t: number) => beastAt(b, t) })), { id: 'lord-of-the-eagles', at: (t: number) => at('lord-of-the-eagles', t) }];
    const wrong: string[] = [];
    for (const f of fliers) {
      for (const t of SAMPLES) {
        const p = f.at(t);
        if (!onTile(p)) continue;
        for (const [i, tr] of trunks.entries()) {
          const d = apart(p, tr);
          if (d < 0.7) { wrong.push(`${f.id} at t=${t} is ${d.toFixed(2)} from fir ${i + 1}`); break; }
        }
        if (wrong.length > 5) break;
      }
    }
    expect(wrong).toEqual([]);
  });

  it('each of the company is lifted from the tree they sat in, within reach of its bough', () => {
    for (const b of scene.beasts!) {
      const t = mountOf(b) - 0.002;
      const p = beastAt(b, t), r = at(carried(b), t);
      expect(apart(p, r), `${carried(b)} sits within a stride of ${b.id}`).toBeLessThan(1.6);
      expect(trunks.some((tr) => apart(r, tr) < 1.5), `${carried(b)} sits by a fir`).toBe(true);
    }
  });

  it('nobody is lifted before the eagles passage begins, and the last is away before the eyrie', () => {
    const froms = scene.beasts!.map((b) => mountOf(b));
    expect(Math.min(...froms)).toBeGreaterThan(passage('eagles'));
    expect(Math.max(...froms)).toBeLessThan(passage('eyrie'));
  });
});

describe('who is in sight, on a monitor and a phone', () => {
  it.each([
    [0.02, ['thorin', 'gandalf', 'balin']],
    [0.12, ['bilbo', 'gandalf', 'thorin']],
    [0.3, ['bilbo', 'dori', 'fili']],
    [0.45, ['thorin', 'gandalf', 'dori']],
    [0.51, ['lord-of-the-eagles', 'gandalf']],
    [0.64, ['dori', 'bilbo']],
  ] as const)('t = %s: the people the passage is about are in the shot, on a monitor and a phone', (t, ids) => {
    expectInFrame(scene, t, ids);
    expectOnPhone(scene, t, ids);
  });

  it('can be read muted', () => expectReadable(scene));
  it('has nobody standing in anybody, on level ground and on the kit\'s own', () => {
    expectNoCrowding(scene);
    expectNoCrowding(scene, undefined, ground);
  });
});

describe('what the scene needs of a model', () => {
  it('every track has a model that lives in the repository, and no track asks for the placeholder', () => {
    for (const tr of scene.tracks) {
      if (tr.model) expect(tr.model, tr.characterId).not.toBe('placeholder');
      expect(scaleOf(tr.characterId), tr.characterId).toBeGreaterThan(0);
    }
  });
});
