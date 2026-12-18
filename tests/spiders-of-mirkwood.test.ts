// "The Spiders of Mirkwood" (#292), read as the site reads it: the order of the scene passage by
// passage (docs/ART.md "Lessons from the Unexpected Party"), twelve cocoons hung from the kit's own
// points and cut free one at a time, the Ring's veil from the rescue to the cuts, and a file of
// walkers that never meets a trunk. Pure samplers on the real staging and the real kit.

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { EventDetail } from '../src/data/types.ts';
import { groundHeight } from '../src/scene/diorama.ts';
import { FIGURE_HEIGHT } from '../src/scene/figure.ts';
import { parseModel } from '../src/scene/models.ts';
import { createArmies, sampleArmy } from '../src/scene/armies.ts';
import { framingAt, HALF_HEIGHT, onScreen, PHONE_ASPECT, PHONE_CHROME, zoomForShot } from '../src/scene/framing.ts';
import { kitAt } from '../src/scene/kitState.ts';
import { lightAt, LIGHTS } from '../src/scene/lighting.ts';
import { revealAt } from '../src/scene/reveal.ts';
import { modelAt, onTile, poseHeight, samplePose, unseenAt } from '../src/timeline.ts';
import { expectInFrame, expectOnPhone, expectReadable } from './helpers/scene.ts';

vi.mock('../src/scene/bake', () => ({ bakeColours: () => {} }));

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'spiders-of-mirkwood') as EventDetail;
const scaleOf = (id: string) => built.index.characters.find((c) => c.id === id)?.scale ?? 1;

const track = (id: string) => scene.tracks.find((t) => t.characterId === id)!;
const at = (id: string, t: number) => samplePose(track(id), t);
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const SAMPLES = Array.from({ length: 4001 }, (_, i) => i / 4000);
const between = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t <= to);
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

// Thorin is not here: the spiders have him (the thorin passage ends the scene without him).
const DWARVES = ['balin', 'dwalin', 'fili', 'kili', 'dori', 'nori', 'ori', 'oin', 'gloin', 'bifur', 'bofur', 'bombur'];
const COMPANY = [...DWARVES, 'bilbo'];
const COCOON = 'data/models/props/cocoon/cocoon.glb';
// The cocoon is `becomes` from the hoist, and the dwarf's own model returns at the cut.
const hoist = (id: string) => track(id).becomes!.find((b) => b.model)!.t;
const cut = (id: string) => track(id).becomes!.find((b, i) => !b.model && i > 0)!.t;

describe('the order of the scene', () => {
  it('hunger: twelve dwarves and Bilbo file in along the path, Bilbo last, and nobody is Thorin', () => {
    expect(scene.tracks.map((t) => t.characterId).sort()).toEqual([...COMPANY].sort());
    for (const id of COMPANY) expect(between(0, 0.3).some((t) => onTile(at(id, t))), `${id} comes in`).toBe(true);
    const last = COMPANY.map((id) => ({ id, s: between(0, 0.3).find((t) => onTile(at(id, t))) ?? 1 })).sort((a, b) => b.s - a.s)[0];
    expect(last.id).toBe('bilbo');
  });

  it('lights: the dwarves run to the feast while the lights show, and the fires are out when the dark falls', () => {
    // `sink-feast` is the feast going under: 0 while it stands, 1 when the dark has taken it
    const feast = (t: number) => kitAt(scene.kit, t).get('sink-feast') ?? 0;
    expect(feast(passage('lights') + 0.01)).toBe(0);
    expect(feast(0.3)).toBe(1);
    for (const id of DWARVES) expect(between(passage('lights'), 0.2).some((t) => at(id, t).action === 'run'), `${id} runs to the lights`).toBe(true);
  });

  it('web: Bilbo sleeps apart, wakes and fights the spider alone, and the dwarves are not on his side of the glade', () => {
    expect(between(0.26, 0.31).some((t) => at('bilbo', t).action === 'sleep')).toBe(true);
    expect(at('bilbo', passage('web') + 0.05).action).toBe('fight');
    for (const id of DWARVES) expect(apart(at(id, passage('web') + 0.05), at('bilbo', passage('web') + 0.05)), id).toBeGreaterThan(2);
  });

  it('sting: he names it after the fight, not at the same instant', () => {
    const thought = track('bilbo').keyframes.find((k) => /Sting/.test(k.thought?.en ?? ''))!;
    const end = between(passage('web'), 1).find((t) => at('bilbo', t).action !== 'fight' && t > passage('web') + 0.05)!;
    expect(thought.t).toBeGreaterThanOrEqual(end);
    expect(thought.t).toBeGreaterThanOrEqual(passage('sting'));
  });

  it('bundles: twelve cocoons hang by the time he finds them, each from its own point, 0.7 or more apart', () => {
    const t = passage('bundles') + 0.02;
    const hung = DWARVES.map((id) => ({ id, p: at(id, t), model: modelAt(track(id), t) }));
    for (const h of hung) {
      expect(h.model, `${h.id} is a cocoon`).toBe(COCOON);
      expect(h.p.y ?? 0, `${h.id} hangs above the ground`).toBeGreaterThan(0.5);
    }
    for (let i = 0; i < hung.length; i++) for (let j = i + 1; j < hung.length; j++) {
      expect(apart(hung[i].p, hung[j].p), `${hung[i].id} and ${hung[j].id}`).toBeGreaterThanOrEqual(0.7);
    }
  });

  it('bundles: the dwarves are bound in the dark, with spiders at them', () => {
    const gathered = scene.armies!.find((a) => a.size === 'small')!;
    for (const id of DWARVES) {
      expect(hoist(id), `${id} is hoisted once the last fire is out`).toBeGreaterThan(0.26);
      const up = hoist(id) + 0.012;                     // the rise is over
      expect(lightAt(scene.light, up).background, `${id} is hung at night`).toBe(LIGHTS.night.background);
      const s = sampleArmy(gathered, up);
      expect(apart(at(id, up), s), `spiders at ${id} as the bundle goes up`).toBeLessThan(3.5);
    }
  });

  it('web: the spider he kills is the one creature, comes in, fights and then goes over and stays down', () => {
    const one = scene.armies!.filter((a) => a.size === 'one');
    expect(one).toHaveLength(1);
    const web = passage('web');
    expect(sampleArmy(one[0], web - 0.02).x, 'off the tile before it comes').toBeGreaterThan(8);
    const near = between(web, 0.45).find((t) => apart(sampleArmy(one[0], t), at('bilbo', t)) < 3)!;
    expect(near, 'it reaches him').toBeDefined();
    const thought = track('bilbo').keyframes.find((k) => /A spider/.test(k.thought?.en ?? ''))!;
    expect(thought.t, 'Bilbo says "a spider" once it is at him').toBeGreaterThanOrEqual(near - 0.01);
    for (const t of between(0.425, 1)) expect(sampleArmy(one[0], t).down, `dead at ${t}`).toBe(1);
    expect(sampleArmy(one[0], 0.38).down).toBe(0);
  });

  it('rescue: the Ring goes on after he has seen them, and comes off at the last cut, not before', () => {
    const on = SAMPLES.find((t) => unseenAt(track('bilbo'), t, scene.durationSeconds) > 0.5)!;
    const off = SAMPLES.find((t) => t > on && unseenAt(track('bilbo'), t, scene.durationSeconds) <= 0.5)!;
    expect(on).toBeGreaterThanOrEqual(passage('rescue') - 0.01);
    expect(on).toBeGreaterThan(passage('bundles'));
    expect(off).toBeGreaterThan(Math.max(...DWARVES.map(cut)) - 0.02);
    expect(off).toBeLessThanOrEqual(passage('thorin') + 0.01);
  });

  it('rescue: the cuts come in a row, one dwarf at a time, Fili first and then Kili (ch. 8), Bilbo beside each', () => {
    const order = DWARVES.map((id) => ({ id, t: cut(id) })).sort((a, b) => a.t - b.t);
    expect(order.slice(0, 2).map((o) => o.id)).toEqual(['fili', 'kili']);
    for (let i = 1; i < order.length; i++) expect(order[i].t - order[i - 1].t, `${order[i - 1].id} then ${order[i].id}`).toBeGreaterThan(0.002);
    for (const { id, t } of order) {
      const struck = t - 0.003;                       // the cocoon drops 0.003 after the blade
      expect(apart(at('bilbo', struck), at(id, struck - 0.0005)), `Bilbo is at ${id}'s bundle when it is cut`).toBeLessThan(1.6);
    }
  });

  it('rescue: nobody hangs in mid-air: a standing dwarf is back on the ground, and the cocoon alone is what falls', () => {
    for (const id of DWARVES) {
      const back = cut(id);
      expect(at(id, back).y ?? 0, `${id} stands on the ground the instant their own model returns`).toBeLessThan(0.05);
      expect(modelAt(track(id), back - 0.0005), `${id} is still the cocoon just before`).toBe(COCOON);
    }
  });

  it('thorin: the freed ring round Bilbo, and the thoughts follow what they answer (lesson 3)', () => {
    const when = (id: string, re: RegExp) => track(id).keyframes.find((k) => re.test(k.thought?.en ?? ''))!.t;
    expect(when('bilbo', /We are out/)).toBeGreaterThanOrEqual(passage('thorin'));
    expect(when('balin', /Wrapped tight/)).toBeGreaterThan(hoist('balin'));
    expect(when('bilbo', /There they hang/)).toBeGreaterThanOrEqual(passage('bundles'));
    for (const id of DWARVES) expect(onTile(at(id, 1)), `${id} is on the tile at the end`).toBe(true);
    expect(DWARVES.filter((id) => apart(at(id, 1), at('bilbo', 1)) < 4).length).toBeGreaterThan(6);
  });
});

describe('the last darkness on a phone', () => {
  it('holds every dwarf while they run for the trees', () => {
    for (let t = 0.262; t <= 0.285; t += 0.001) {
      expectOnPhone(scene, t, DWARVES);
      expectInFrame(scene, t, DWARVES);
    }
  });
});

describe('who is in sight, on a monitor and a phone', () => {
  it.each([
    ['hunger', 0.05, ['balin']],
    ['lights', passage('lights') + 0.01, DWARVES],
    ['web', passage('web') + 0.02, ['bilbo']],
    ['sting', passage('sting') + 0.02, ['bilbo']],
    ['bundles', passage('bundles') + 0.02, ['bilbo', 'balin', 'bombur']],
    ['rescue', passage('rescue') + 0.02, ['bilbo']],
    ['thorin', passage('thorin') + 0.02, ['bilbo', ...DWARVES]],
  ] as const)('%s (t = %s): who the passage names is in the shot', (_id, t, ids) => {
    expectInFrame(scene, t, ids);
    expectOnPhone(scene, t, ids);
  });

  it('can be read muted', () => expectReadable(scene));
});

// The trunks, ivy and rocks of the glade: what a walker may not pass through.
describe('the file walks clear of the glade’s trees', () => {
  const OBSTACLE = /^(mirk_bark|mirk_bark_pale|ivy|ivy_dark|lichen|rock_dark)$/;
  const faces: { triangle: THREE.Triangle; box: THREE.Box3; of: string }[] = [];
  let tile: THREE.Group;

  beforeAll(async () => {
    const bytes = fs.readFileSync(path.join(root, 'assets/kits/mirkwood/mirkwood.glb'));
    tile = new THREE.Group();
    tile.add((await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene);
    tile.updateMatrixWorld(true);
    tile.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !OBSTACLE.test((mesh.material as THREE.Material).name)) return;
      const position = mesh.geometry.getAttribute('position');
      const index = mesh.geometry.index!;
      for (let i = 0; i < index.count; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, index.getX(i + k)).applyMatrix4(mesh.matrixWorld));
        faces.push({ triangle: new THREE.Triangle(a, b, c), box: new THREE.Box3().setFromPoints([a, b, c]), of: (mesh.material as THREE.Material).name });
      }
    });
  });

  it('the kit has trunks to keep clear of', () => expect(faces.length).toBeGreaterThan(500));

  it.each(COMPANY)('%s never has a trunk, a bough or a rock in their width while on the ground', (id) => {
    const half = 0.246 * scaleOf(id);
    const tall = FIGURE_HEIGHT * scaleOf(id);
    const hits: string[] = [];
    for (const t of SAMPLES) {
      const p = at(id, t);
      if (!onTile(p) || (p.y ?? 0) > 0.5) continue;
      const feet = poseHeight(p, (x, z) => groundHeight(tile, x, z));
      const column = new THREE.Box3(new THREE.Vector3(p.x - half, feet + 0.15, p.z - half), new THREE.Vector3(p.x + half, feet + 0.9 * tall, p.z + half));
      const hit = faces.find((f) => column.intersectsBox(f.box) && column.intersectsTriangle(f.triangle));
      if (hit) hits.push(`${t.toFixed(3)} (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) ${hit.of}`);
    }
    expect(hits.slice(0, 5).join('; '), `${id} through the trees`).toBe('');
  });
});

// The three fire pits are ground to the kit (their stones and logs are never a `sit` or a wall), so
// nothing else holds a runner to go round them (#311: Dori ran through one, out and back). A pit is
// its ring of stones, 0.47 from its middle (scripts/models/blender/mirkwood.py, FIRES): the stones
// reach about 0.53 and a dwarf's walking foot about 0.16 to a side, so clear is about 0.69 (#461).
describe('nobody runs through a fire pit', () => {
  const PITS = [[-4.5, -2.4], [-0.1, -2.4], [-0.3, -3.6]] as const;
  it.each(COMPANY)('%s keeps clear of the three rings of stones', (id) => {
    const hits: string[] = [];
    for (const t of SAMPLES) {
      const p = at(id, t);
      if (!p.moving || !onTile(p) || (p.y ?? 0) > 0.5) continue;
      for (const [x, z] of PITS) {
        const d = Math.hypot(p.x - x, p.z - z);
        if (d < 0.69) hits.push(`${t.toFixed(3)} (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) ${d.toFixed(2)} from (${x}, ${z})`);
      }
    }
    expect(hits.slice(0, 3).join('; '), `${id} through a fire pit`).toBe('');
  });
});

// The gathering spiders are drawn in code, so `crowding` never asks about them (#461: Dori ran through
// one as they came in). Read where the site draws each one and hold the running company off them.
describe('nobody runs through a gathering spider', () => {
  it('keeps every running figure half a unit from every spider’s middle', () => {
    const factions = new Map(built.index.factions.map((f) => [f.id, f]));
    const gathered = scene.armies!.find((a) => a.size === 'small')!;
    const made = createArmies([gathered], factions, new THREE.Group(), 1, { banners: false });
    const bodies = made.group.children[0] as THREE.InstancedMesh;
    const m = new THREE.Matrix4(), middle = new THREE.Vector3(), size = new THREE.Vector3(), turn = new THREE.Quaternion();
    const hits: string[] = [];
    for (let i = 0; i <= 8000; i++) {                  // the runs are fast: every 0.000125 of t, from end to end
      const t = i / 8000;
      made.update(t, 0);
      const running = COMPANY.map((id) => ({ id, p: at(id, t) })).filter((f) => f.p.moving && onTile(f.p) && (f.p.y ?? 0) <= 0.5);
      for (let k = 0; k < bodies.count; k++) {
        bodies.getMatrixAt(k, m);
        m.decompose(middle, turn, size);
        if (size.x === 0) continue;                    // (offstage)
        for (const f of running) {
          const d = Math.hypot(f.p.x - middle.x, f.p.z - middle.z);
          if (d < 0.5) hits.push(`${f.id} at ${t.toFixed(4)} is ${d.toFixed(2)} from a spider`);
        }
      }
    }
    expect(hits.slice(0, 3).join('; ')).toBe('');
  });
});

// The one stroke of the fight that is timed: the spider starts to go over as his blade lands (#461).
describe('the killing blow', () => {
  const fall = () => {
    const ks = scene.armies!.find((a) => a.size === 'one')!.keyframes;
    return ks[ks.findIndex((k) => k.action === 'fall') - 1].t;      // the spider goes over from here
  };
  it('is a stroke of its own, done once, its jab landing as the spider goes over', () => {
    const ks = track('bilbo').keyframes;
    const i = ks.findIndex((k, n) => k.once && k.action === 'fight' && ks[n + 1].t > fall());
    expect(i, 'a `once` fight keyframe that reaches past the fall').toBeGreaterThan(-1);
    const jab = ks[i].t + 0.25 * (ks[i + 1].t - ks[i].t);          // hobbit_rig.py `pose_fight`: the jab is at a quarter of the clip
    expect(Math.abs(jab - fall()), `the jab at ${jab.toFixed(4)}, the fall at ${fall()}`).toBeLessThanOrEqual(0.003);
  });
  it('leaves no looping fight reaching into the fall', () => {
    const loops = between(fall() - 0.002, fall() + 0.015).filter((t) => {
      const ks = track('bilbo').keyframes;
      const k = [...ks].reverse().find((key) => key.t <= t)!;
      return at('bilbo', t).action === 'fight' && !k.once;
    });
    expect(loops).toEqual([]);
  });
});

// #461: Gabriel asked for a closer camera on a phone, so Bilbo naming Sting is plainly seen.
describe('the phone', () => {
  const HELD = { sting: [passage('sting') + 0.001, 0.56], bundles: [0.61, passage('rescue') - 0.001] } as const;
  const bundle = 0.3;                                  // a cocoon's half width, tile units
  /** The cocoons the left edge of a phone's screen cuts in two at t. */
  const cut = (t: number) => {
    const shot = framingAt(scene.camera, t)!;
    const half = (HALF_HEIGHT * PHONE_ASPECT) / zoomForShot(shot, PHONE_ASPECT);
    return DWARVES.filter((id) => {
      if (modelAt(track(id), t) !== COCOON) return false;
      const p = at(id, t), u = (p.x - shot.x - (p.z - shot.z)) / Math.SQRT2;
      return u - bundle < -half && u + bundle > -half;
    });
  };

  it('is half as close again while Sting is named, with Bilbo whole and toward the middle', () => {
    for (let t = HELD.sting[0]; t <= HELD.sting[1]; t += 0.001) {
      const shot = framingAt(scene.camera, t)!;
      expect(shot.portrait, `t ${t.toFixed(3)}`).toBeLessThanOrEqual(3.7);       // (it was 5.5)
      const p = at('bilbo', t);
      expect(onScreen(shot, p.x, p.z, PHONE_ASPECT, 0.3, PHONE_CHROME), `t ${t.toFixed(3)}`).toBe(true);
      const half = (HALF_HEIGHT * PHONE_ASPECT) / zoomForShot(shot, PHONE_ASPECT);
      const u = (p.x - shot.x - (p.z - shot.z)) / Math.SQRT2;
      expect(Math.abs(u) / half, `t ${t.toFixed(3)}: how far from the middle`).toBeLessThan(0.4);
    }
  });

  it.each(Object.entries(HELD))('%s: no bundled dwarf is cut by the left edge', (_name, [from, to]) => {
    for (let t = from; t <= to; t += 0.001) expect(cut(t), `t ${t.toFixed(3)}`).toEqual([]);
  });
});

// ART.md lesson 4: a figure in frame is not a figure seen. The camera looks down the diagonal
// (1, 1, 1), so a ray from each figure's head and middle towards the camera must meet no crown,
// whether a crown that stays (`crowns`) or the lid (`cover-canopy`, lifted by the staging's `reveal`).
describe('nobody the story is about is hidden by a crown', () => {
  const toCamera = new THREE.Vector3(1, 1, 1).normalize();
  const crowns: THREE.Mesh[] = [];
  const canopy: THREE.Mesh[] = [];
  let tile: THREE.Group;
  const at_ = (id: string, t: number) => {
    const p = at(id, t);
    return { x: p.x, z: p.z, h: poseHeight(p, (x, z) => groundHeight(tile, x, z)), tall: FIGURE_HEIGHT * scaleOf(id) };
  };

  beforeAll(async () => {
    const bytes = fs.readFileSync(path.join(root, 'assets/kits/mirkwood/mirkwood.glb'));
    tile = new THREE.Group();
    tile.add((await parseModel(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).scene);
    tile.updateMatrixWorld(true);
    tile.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (let n: THREE.Object3D | null = mesh; n; n = n.parent) {
        if (n.name === 'crowns') crowns.push(mesh);
        if (n.name === 'cover-canopy') canopy.push(mesh);
      }
    });
  });

  /** Is the point seen from the camera at `t`? The lid counts while it is less than half lifted. */
  const hiddenBy = (point: THREE.Vector3, t: number) => {
    const lifted = (revealAt(scene.reveal, t)['canopy'] ?? 0) >= 0.5;
    const ray = new THREE.Raycaster(point, toCamera, 0, 40);
    return ray.intersectObjects(lifted ? crowns : [...crowns, ...canopy], false).length > 0;
  };
  const unseen = (who: { id: string; at: (t: number) => { x: number; z: number; h: number; tall: number } }[], from: number, to: number) => {
    const bad: string[] = [];
    for (let t = from; t <= to + 1e-9; t += 0.004) {
      for (const f of who) {
        const p = f.at(t);
        for (const k of [0.45, 0.9]) {
          if (hiddenBy(new THREE.Vector3(p.x, p.h + k * p.tall, p.z), t)) { bad.push(`${f.id} at ${t.toFixed(3)} (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`); break; }
        }
      }
    }
    return bad;
  };
  const fig = (id: string) => ({ id, at: (t: number) => at_(id, t) });
  // where the one spider fights and dies, from its own keyframes; about 1.1 tall, hunched
  const spider = { id: 'the spider', at: () => { const p = sampleArmy(scene.armies!.find((a) => a.size === 'one')!, 0.38); return { x: p.x, z: p.z, h: groundHeight(tile, p.x, p.z), tall: 1.1 }; } };

  it('has crowns to look through', () => { expect(crowns.length).toBeGreaterThan(0); expect(canopy.length).toBeGreaterThan(0); });
  it('the fight: Bilbo and the spider are seen from the moment the lights give way to it', () => {
    expect(unseen([fig('bilbo'), spider], 0.336, 0.42)).toEqual([]);
  });
  it('the naming: Bilbo is seen as he names his sword', () => {
    expect(unseen([fig('bilbo')], passage('sting'), 0.56)).toEqual([]);
  });
  it('the lights: the dwarves are seen as they run at the feast and scatter', () => {
    expect(unseen(DWARVES.map(fig), passage('lights'), 0.262)).toEqual([]);
  });
  it('the binding: the dwarves are seen from the clearing as they are hoisted', () => {
    expect(unseen(DWARVES.map(fig), 0.276, 0.3)).toEqual([]);
  });
  it('the bundles: every cocoon is seen while he finds them and lures the spiders', () => {
    expect(unseen(DWARVES.map(fig), 0.58, 0.8)).toEqual([]);
  });
  it('the cuts and the ring: every dwarf and Bilbo are seen from the first cut to the end', () => {
    expect(unseen(COMPANY.map(fig), 0.81, 1)).toEqual([]);
  });
});
